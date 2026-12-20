/**
 * Sjednocené „Zapomněla jste heslo?“ (D4, docs/PRODUKCE.md kap. 3.3). Jedno pole „uživatelské jméno nebo e-mail“:
 * - účet se skutečným ověřeným e-mailem (a zapnutými e-maily) → odkaz na nové heslo e-mailem (Better Auth),
 * - ostatní účty (e-mail `@recepty.local`, nebo e-maily v produkci ještě nejdou) → žádost správci jako dřív
 *   (recordPasswordResetRequest),
 * - neexistující účet → nic.
 * Volající odpovídá vždy stejně, výsledek se nevrací.
 *
 * Záměrně mimo soubor s "use server" (žádné kontroly přihlášení) a mimo password-reset.ts (ten nesmí táhnout auth).
 */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { user as userTable } from "@/db/schema";
import { auth } from "@/lib/auth";
import { emailyZapnute, maSkutecnyEmail } from "@/lib/email";
import { recordPasswordResetRequest } from "@/lib/password-reset";

/** Odkaz e-mailem nejvýš 3× za hodinu na účet (v paměti procesu). Při překročení se tiše nic nepošle. */
const EMAIL_WINDOW_MS = 60 * 60 * 1000;
const EMAIL_MAX = 3;
const emailHits = new Map<string, number[]>();

export function allowResetEmail(userId: string, now = Date.now()): boolean {
  const recent = (emailHits.get(userId) ?? []).filter((t) => now - t < EMAIL_WINDOW_MS);
  if (recent.length >= EMAIL_MAX) {
    emailHits.set(userId, recent);
    return false;
  }
  recent.push(now);
  emailHits.set(userId, recent);
  if (emailHits.size > 5000) {
    for (const [key, hits] of emailHits) {
      if (hits.every((t) => now - t >= EMAIL_WINDOW_MS)) emailHits.delete(key);
    }
  }
  return true;
}

export type CestaZadosti = "email" | "spravce" | "nic";

/** Zpracuje žádost; vrací, kudy šla (jen pro testy a log, nikdy do odpovědi). */
export async function zpracujZadostOHeslo(raw: unknown): Promise<CestaZadosti> {
  if (typeof raw !== "string") return "nic";
  const ident = raw.trim().toLowerCase();
  if (!ident || ident.length > 254) return "nic";

  const jeEmail = ident.includes("@");
  const [u] = await db
    .select({
      id: userTable.id,
      username: userTable.username,
      email: userTable.email,
      emailVerified: userTable.emailVerified,
    })
    .from(userTable)
    .where(jeEmail ? eq(userTable.email, ident) : eq(userTable.username, ident))
    .limit(1);

  if (!u) {
    // Stejná práce s DB jako dřív (podmíněná UPDATE bez zásahu), ať se neexistující jméno neliší časem.
    if (!jeEmail) await recordPasswordResetRequest(ident);
    return "nic";
  }

  if (u.emailVerified && maSkutecnyEmail(u.email) && emailyZapnute()) {
    if (allowResetEmail(u.id)) {
      await auth.api.requestPasswordReset({ body: { email: u.email, redirectTo: "/reset-hesla" } });
    }
    return "email";
  }

  if (u.username) {
    await recordPasswordResetRequest(u.username);
    return "spravce";
  }
  return "nic";
}
