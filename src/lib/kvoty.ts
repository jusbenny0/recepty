import { chybaPostupu } from "./meze";
import { validTag } from "@/lib/tag-labels";
/**
 * Kvóty a délky vstupů (D7, docs/PRODUKCE.md kap. 5.3) a limity požadavků na účet (kap. 5.2, src/lib/limit.ts).
 * Platí pro všechny účty včetně rodinných; hodnoty jsou nad dnešními maximy na produkci
 * (20. 12.: Lenka 164 receptů a 29 MB fotek, nejdelší postup 984 znaků, nejvíc 18 surovin, 5 štítků, 3 variace, 3 lístečky).
 * Překročení kvóty = 413 `{ code: "quota" }`, limit požadavků = 429 `{ code: "limit" }`, délka textu = 400.
 */
import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { LIMITY, povolit } from "@/lib/limit";

export const KVOTY = {
  receptu: 500,
  fotekBajtu: 200 * 1024 * 1024,
  variaci: 10,
  listecku: 20,
  nazev: 200,
  popis: 2000,
  postup: 20_000,
  surovin: 100,
  stitku: 20,
} as const;

const NO_STORE = { "Cache-Control": "no-store" };

export const odpovedKvota = (error: string) =>
  NextResponse.json({ error, code: "quota" }, { status: 413, headers: NO_STORE });

export const odpovedLimit = (error: string) =>
  NextResponse.json({ error, code: "limit" }, { status: 429, headers: NO_STORE });

async function pocet(dotaz: ReturnType<typeof sql>): Promise<number> {
  const res = await db.execute(dotaz);
  const row = (res.rows?.[0] ?? {}) as { n?: string | number | null };
  return Number(row.n ?? 0);
}

/** Smí účet založit další recept (kvóta receptů včetně Koše)? */
export async function smiDalsiRecept(userId: string): Promise<boolean> {
  return (await pocet(sql`SELECT count(*) AS n FROM recipes WHERE user_id = ${userId}`)) < KVOTY.receptu;
}

/** Součet nahraných bajtů účtu bez zástupných a bez klíčů `uvolni` (ty tahle změna smaže). */
async function obsazeno(d: Pick<typeof db, "execute">, userId: string, uvolni: string[], novaProfilova?: number): Promise<number> {
  const bez = uvolni.length ? sql`AND key NOT IN (${sql.join(uvolni.map((k) => sql`${k}`), sql`, `)})` : sql``;
  const profil = novaProfilova ?? sql`coalesce((SELECT octet_length(profile_photo) FROM user_settings WHERE user_id = ${userId}), 0)`;
  const res = await d.execute(
    sql`SELECT coalesce(sum(bytes), 0) + ${profil}::bigint AS n FROM uploads WHERE user_id = ${userId} AND NOT coalesce(placeholder, false) ${bez}`
  );
  return Number((res.rows?.[0] as { n?: string } | undefined)?.n ?? 0);
}

/** Smí účet nahrát další fotku? Při výměně se nahrazovaná (`uvolni`) nepočítá. */
export async function smiDalsiFotku(userId: string, uvolni: string[] = [], novaProfilova?: number): Promise<boolean> {
  return (await obsazeno(db, userId, uvolni, novaProfilova)) < KVOTY.fotekBajtu;
}

/**
 * Po uložení souborů: vejde se součet i s právě přidaným?
 * Volat v transakci se zamčeným účtem, ať se dvě nahrání nesečtou mimo sebe.
 */
export async function vejdeSeDoKvoty(d: Pick<typeof db, "execute">, userId: string, uvolni: string[] = [], novaProfilova?: number): Promise<boolean> {
  return (await obsazeno(d, userId, uvolni, novaProfilova)) <= KVOTY.fotekBajtu;
}

export const CHYBA_MISTO = "Místo pro fotky je plné (200 MB). Smažte prosím nějaké recepty s fotkou.";

/**
 * Nový recept nebo kopie: limit 60 / h a kvóta receptů. Vrací odpověď s chybou, nebo null (smí).
 * Limit se započte jen když projde kvóta (zamítnutý pokus ho nespotřebuje).
 */
export async function kontrolaNovehoReceptu(userId: string): Promise<NextResponse | null> {
  if (!(await smiDalsiRecept(userId))) {
    return odpovedKvota(`Účet může mít nejvýš ${KVOTY.receptu} receptů. Smažte prosím nějaký starý (i z Koše).`);
  }
  if (!povolit(`novyRecept:${userId}`, LIMITY.novyRecept)) {
    return odpovedLimit("Příliš mnoho nových receptů za hodinu. Zkuste to prosím později.");
  }
  return null;
}

/** Nahrání fotky: kvóta místa a limit 30 / h. Vrací odpověď s chybou, nebo null (smí). */
export async function kontrolaFotky(userId: string, uvolni: string[] = [], novaProfilova?: number): Promise<NextResponse | null> {
  if (!(await smiDalsiFotku(userId, uvolni, novaProfilova))) {
    return odpovedKvota(CHYBA_MISTO);
  }
  if (!povolit(`fotka:${userId}`, LIMITY.fotka)) {
    return odpovedLimit("Příliš mnoho nahraných fotek za hodinu. Zkuste to prosím později.");
  }
  return null;
}

/** Délky textů receptu; kontroluje jen pole, která jsou vyplněná (PATCH posílá jen změněná). Vrací chybovou větu, nebo null. */
export function kontrolaTextuReceptu(r: {
  title?: string | null;
  description?: string | null;
  instructions?: string | null;
  ingredients?: unknown[] | null;
  tags?: string[] | null;
}): string | null {
  if (r.title && r.title.length > KVOTY.nazev) return `Název receptu může mít maximálně ${KVOTY.nazev} znaků`;
  if (r.description && r.description.length > KVOTY.popis) return `Popis může mít nejvýš ${KVOTY.popis} znaků`;
  const chyba = chybaPostupu(r.instructions);
  if (chyba) return chyba;
  if (r.ingredients && r.ingredients.length > KVOTY.surovin) return `Recept může mít nejvýš ${KVOTY.surovin} surovin`;
  if (r.tags?.some(tag => !validTag(tag))) return "Štítek musí mít 1 až 80 znaků";
  if (r.tags && r.tags.length > KVOTY.stitku) return `Recept může mít nejvýš ${KVOTY.stitku} štítků`;
  return null;
}
