/**
 * Kontrola vstupů receptu společná pro POST a PATCH /api/recipes (plán 6.11).
 */
import { normalizeText } from "@/lib/utils";

/** Štítky: malá písmena, bez diakritiky, bez mezer na okrajích, bez duplicit. */
export function normalizeTags(tags: unknown[]): string[] {
  const out: string[] = [];
  for (const t of tags) {
    const n = normalizeText(String(t ?? "")).replace(/\s+/g, " ");
    if (n && !out.includes(n)) out.push(n);
  }
  return out;
}

/** prep_minutes: celé číslo 1–1440; prázdné nebo neplatné → null (neplatné se ignoruje). */
export function parsePrepMinutes(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!/^\d{1,4}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= 1440 ? n : null;
}

/** Začátky chybových vět z processAndSavePhoto, které se vrací jako 400 (ne 500). */
export const PHOTO_ERRORS = [
  "Soubor přesahuje maximální povolenou velikost",
  "Nahraný soubor není platný obrázek",
  "Nepodporovaný formát obrázku",
];
