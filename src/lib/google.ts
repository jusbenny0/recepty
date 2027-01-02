import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { userSettings } from "@/db/schema";
import { platneJmeno } from "@/lib/jmeno";
import { smiDalsiFotku, vejdeSeDoKvoty } from "@/lib/kvoty";
import { MAX_PHOTO_SIZE_BYTES, processPhoto } from "@/lib/photos";

const FOTKA_TIMEOUT_MS = 5_000;

/** Je přihlášení přes Google zapnuté (oba klíče v prostředí)? */
export function googleZapnuty(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim());
}

/**
 * Náhrada endpointů Googlu jen pro místní testy mimo produkci (`GOOGLE_OAUTH_BASE_URL`).
 * V produkci vždy vrací null, i kdyby byla proměnná nastavená.
 */
export function googleOAuthOverride(): string | null {
  if (process.env.NODE_ENV === "production") return null;
  const raw = (process.env.GOOGLE_OAUTH_BASE_URL ?? "").trim().replace(/\/+$/, "");
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" || (url.hostname !== "127.0.0.1" && url.hostname !== "localhost")) return null;
    return url.origin;
  } catch {
    return null;
  }
}

function vycistiTextJmena(raw: string): string {
  return raw
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]|(?!\u200D)\p{Cf}/gu, " ")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/www\.\S+/gi, " ")
    .replace(/@/g, " ")
    .replace(/\./g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60)
    .trim();
}

/** Upraví jméno z profilu Googlu tak, aby vždy prošlo kontrolou `platneJmeno`. */
export function cisteJmenoZGooglu(rawName: unknown, rawEmail?: unknown): string {
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (platneJmeno(name)) return name;
  const ocistene = vycistiTextJmena(name);
  if (platneJmeno(ocistene)) return ocistene;
  if (typeof rawEmail === "string") {
    const prefix = vycistiTextJmena(rawEmail.split("@")[0] ?? "");
    if (platneJmeno(prefix)) return prefix;
  }
  return "Uživatel";
}

/** Povolí jen HTTPS z `*.googleusercontent.com` (mimo produkci i aktivní místní testovací server). */
export function jePovolenaGoogleFotkaUrl(rawUrl: unknown): URL | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.username || url.password) return null;
  const override = googleOAuthOverride();
  if (override && url.origin === override) return url;
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase();
  if (!host.endsWith(".googleusercontent.com") || host.length <= ".googleusercontent.com".length) return null;
  return url;
}

/**
 * Stáhne profilovou fotku z Googlu při prvním přihlášení/připojení, pokud uživatel nemá vlastní
 * a ani ji dříve neodebral. Chyba stažení nebo plná kvóta nikdy neblokují přihlášení.
 */
export async function stahniProfilovkuZGooglu(userId: string, rawUrl: unknown): Promise<void> {
  const url = jePovolenaGoogleFotkaUrl(rawUrl);
  if (!url) return;
  try {
    const [existing] = await db
      .select({
        hasPhoto: sql<boolean>`${userSettings.profilePhoto} IS NOT NULL`,
        skip: userSettings.skipGooglePhoto,
      })
      .from(userSettings)
      .where(eq(userSettings.userId, userId))
      .limit(1);
    if (existing?.hasPhoto || existing?.skip) return;
    if (!(await smiDalsiFotku(userId, [], 0))) return;

    const res = await fetch(url.toString(), {
      redirect: "manual",
      signal: AbortSignal.timeout(FOTKA_TIMEOUT_MS),
    });
    if (res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400) || !res.ok) return;
    if (Number(res.headers.get("content-length")) > MAX_PHOTO_SIZE_BYTES) return;

    const reader = res.body?.getReader();
    if (!reader) return;
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_PHOTO_SIZE_BYTES) {
        await reader.cancel();
        return;
      }
      chunks.push(value);
    }
    const profilePhoto = await processPhoto(Buffer.concat(chunks));

    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE`);
      const [row] = await tx
        .select({
          hasPhoto: sql<boolean>`${userSettings.profilePhoto} IS NOT NULL`,
          skip: userSettings.skipGooglePhoto,
        })
        .from(userSettings)
        .where(eq(userSettings.userId, userId))
        .limit(1);
      if (row?.hasPhoto || row?.skip) return;
      if (!(await vejdeSeDoKvoty(tx, userId, [], profilePhoto.length))) return;
      const set = { profilePhoto, photoVersion: randomUUID(), skipGooglePhoto: true };
      await tx.insert(userSettings).values({ userId, ...set }).onConflictDoUpdate({ target: userSettings.userId, set });
    });
  } catch {
    console.warn("[google] Profilovou fotku se nepodařilo uložit.");
  }
}
