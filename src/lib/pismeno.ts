/**
 * Abecední rejstřík (sestra 21. 12., Adam: „diakritiku nech jako to písmenu, c = č, a ch = c, ne samostatně“).
 * Písmeno názvu = první znak bez diakritiky velkým písmenem (Č → C, Ř → R, Ch → C). Názvy, které nezačínají
 * písmenem (číslo, uvozovky), patří pod „#“. Stejná funkce je v appce (`app/src/lib/pismeno.ts`).
 */
export const ABECEDA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
/** Písmena, která se v mřížce ukážou, jen když na ně nějaký recept začíná. */
const VZACNA = new Set(["Q", "W", "X", "Y"]);

export function pismenoNazvu(nazev: string): string {
  const prvni = nazev.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").charAt(0).toUpperCase();
  return prvni >= "A" && prvni <= "Z" ? prvni : "#";
}

/** Písmena pro mřížku: A–Z bez vzácných, která nemají recept; „#“ na konec, jen když je potřeba. */
export function pismenaMrizky(pocty: Map<string, number>): string[] {
  const out = ABECEDA.filter((p) => !VZACNA.has(p) || (pocty.get(p) ?? 0) > 0);
  if ((pocty.get("#") ?? 0) > 0) out.push("#");
  return out;
}
