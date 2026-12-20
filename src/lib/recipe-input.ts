/**
 * Kontrola vstupů receptu společná pro POST a PATCH /api/recipes (plán 6.11).
 */
import { tagKeys } from "@/lib/tag-labels";

/**
 * Štítky pro uložení: známé štítky a aliasy na klíč bez diakritiky („Bez-masa“, „Bezmasé“ → „bezmasa“,
 * „polivka“ → „polevka“), vlastní štítky jen trim + malá písmena; bez prázdných a bez duplicit.
 * Jediné místo normalizace: POST/PATCH /api/recipes a kopie receptu.
 */
export function normalizeTags(tags: unknown[]): string[] {
  return tagKeys(tags.map((t) => String(t ?? "")));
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
