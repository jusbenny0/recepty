/**
 * Jednoduché limity požadavků v paměti procesu (docs/PRODUKCE.md kap. 5.2): klouzavé okno, klíč = co se počítá
 * (např. `pozvanka:<id účtu>`). Jedna instance aplikace, po restartu se počítadla nulují (kap. 12, přijatelné).
 * Zobecněný `allowRequestFromIp` ze src/lib/password-reset.ts (ten zůstává beze změny).
 *
 * D5 limity proti zneužití pozvánek (kap. 5.2):
 * - vytvořit pozvánku: 20 / den / účet, z toho s e-mailem 10 / den,
 * - přijmout pozvánku: 10 pokusů / h / účet (počítá se i neúspěšný, proti zkoušení odkazů).
 * D6: export dat 1 / 10 min / účet, smazání účtu (zkoušení hesla) 5 / 15 min / účet.
 * D7 (kap. 5.2): nový recept a kopie 60 / h / účet, nahrání fotky 30 / h / účet, změna e-mailu 5 / den / účet.
 */

const DEN = 24 * 60 * 60 * 1000;
const HODINA = 60 * 60 * 1000;

export interface Limit {
  max: number;
  oknoMs: number;
}

export const LIMITY = {
  pozvanka: { max: 20, oknoMs: DEN },
  pozvankaEmailem: { max: 10, oknoMs: DEN },
  prijetiPozvanky: { max: 10, oknoMs: HODINA },
  // D6 (kap. 6.2): export dat 1× za 10 minut na účet; pokusy o smazání účtu (ověření hesla) 5 za 15 minut.
  exportDat: { max: 1, oknoMs: 10 * 60 * 1000 },
  smazaniUctu: { max: 5, oknoMs: 15 * 60 * 1000 },
  // D7 (kap. 5.2)
  novyRecept: { max: 60, oknoMs: HODINA },
  fotka: { max: 30, oknoMs: HODINA },
  zmenaEmailu: { max: 5, oknoMs: DEN },
} satisfies Record<string, Limit>;

const zasahy = new Map<string, number[]>();
/** Pevná mez paměti: po překročení se zahodí prošlé a pak nejdéle nezapsané klíče. */
export const MAX_KLICU = 50_000;

function cerstve(klic: string, oknoMs: number, now: number): number[] {
  return (zasahy.get(klic) ?? []).filter((t) => now - t < oknoMs);
}

/** Smí se ještě (bez započtení)? */
export function zbyva(klic: string, limit: Limit, now = Date.now()): boolean {
  return cerstve(klic, limit.oknoMs, now).length < limit.max;
}

/** Započte pokus, když se ještě vejde do limitu. true = povoleno. */
export function povolit(klic: string, limit: Limit, now = Date.now()): boolean {
  const recent = cerstve(klic, limit.oknoMs, now);
  if (recent.length >= limit.max) {
    zasahy.set(klic, recent);
    return false;
  }
  recent.push(now);
  zasahy.delete(klic); // zapsaný klíč na konec pořadí
  zasahy.set(klic, recent);
  if (zasahy.size > MAX_KLICU) uklid(now);
  return true;
}

/** Smaže počítadlo klíče (např. po úspěšném přihlášení). */
export function vynuluj(klic: string): void {
  zasahy.delete(klic);
}

/** Úklid prázdných klíčů, ať mapa neroste donekonečna (nejdelší okno je den). */
function uklid(now: number) {
  for (const [klic, casy] of zasahy) {
    if (casy.every((t) => now - t >= DEN)) zasahy.delete(klic);
  }
  // Uvolnit desetinu najednou, ať se celá mapa neprochází při každém dalším zápisu.
  for (const klic of zasahy.keys()) {
    if (zasahy.size <= MAX_KLICU * 0.9) break;
    zasahy.delete(klic);
  }
}

export const pocetKlicu = () => zasahy.size;

/** Jen pro testy ve stejném procesu. */
export function vynulujLimityProTesty(): void {
  zasahy.clear();
}
