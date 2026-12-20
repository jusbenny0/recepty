/**
 * Jednoduché limity požadavků v paměti procesu (docs/PRODUKCE.md kap. 5.2): klouzavé okno, klíč = co se počítá
 * (např. `pozvanka:<id účtu>`). Jedna instance aplikace, po restartu se počítadla nulují (kap. 12, přijatelné).
 * Zobecněný `allowRequestFromIp` ze src/lib/password-reset.ts (ten zůstává beze změny).
 *
 * D5 limity proti zneužití pozvánek (kap. 5.2):
 * - vytvořit pozvánku: 20 / den / účet, z toho s e-mailem 10 / den,
 * - přijmout pozvánku: 10 pokusů / h / účet (počítá se i neúspěšný, proti zkoušení odkazů).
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
} satisfies Record<string, Limit>;

const zasahy = new Map<string, number[]>();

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
  zasahy.set(klic, recent);
  if (zasahy.size > 10_000) uklid(now);
  return true;
}

/** Úklid prázdných klíčů, ať mapa neroste donekonečna (nejdelší okno je den). */
function uklid(now: number) {
  for (const [klic, casy] of zasahy) {
    if (casy.every((t) => now - t >= DEN)) zasahy.delete(klic);
  }
}

/** Jen pro testy ve stejném procesu. */
export function vynulujLimityProTesty(): void {
  zasahy.clear();
}
