/**
 * Hledání časů (délek trvání) v českém textu postupu receptu.
 * Čistá funkce bez závislostí na DOM, ať se snadno testuje.
 *
 * Podporuje:
 *  - "20 minut", "5 min", "1 hodina", "30 sekund"
 *  - desetinná čísla s čárkou: "1,5 hod"
 *  - rozsahy s pomlčkou nebo en dash: "10-15 minut", "10–15 minut" → horní mez
 */

export interface DurationMatch {
  /** Index prvního znaku shody v původním textu. */
  start: number;
  /** Index za posledním znakem shody (exkluzivní), jako u String.slice. */
  end: number;
  /** Délka v sekundách (u rozsahu horní mez). */
  seconds: number;
  /** Popisek pro tlačítko/minutku, např. "20 minut" nebo "10-15 minut". */
  label: string;
}

// Jednotky a jejich varianty (čeština má spoustu tvarů: minuta/minuty/minut/min…).
const HOUR_UNITS = "hodin(?:a|y|u|ách)?|hod\\.?|h\\b";
const MINUTE_UNITS = "minut(?:a|y|u|ách)?|min\\.?";
const SECOND_UNITS = "sekund(?:a|y|u|ách)?|sek\\.?|s\\b";

// Číslo: celé, desetinné nebo zlomek (včetně smíšeného, např. 1 1/2).
const NUMBER = "(?:\\d+\\s+\\d+\\s*\\/\\s*\\d+|\\d+\\s*\\/\\s*\\d+|\\d+(?:[.,]\\d+)?)";
// Rozsah: "10-15" / "10 - 15" / "10–15" (pomlčka nebo en dash).
const RANGE_SEP = "\\s*(?:-|\\u2013)\\s*";

const DURATION_RE = new RegExp(
  `(?<![\\p{L}\\p{N}_/])(${NUMBER})(?:${RANGE_SEP}(${NUMBER}))?\\s*(${HOUR_UNITS}|${MINUTE_UNITS}|${SECOND_UNITS})(?![\\p{L}\\p{N}_])`,
  "giu"
);

function parseNumber(raw: string): number {
  const fraction = raw.trim().match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
  if (fraction) {
    const whole = fraction[1] ? Number(fraction[1]) : 0;
    const numerator = Number(fraction[2]);
    const denominator = Number(fraction[3]);
    return denominator === 0 ? Number.NaN : whole + numerator / denominator;
  }
  return parseFloat(raw.replace(",", "."));
}

function unitToSeconds(unitText: string): number {
  const unit = unitText.toLowerCase();
  if (/^hod|^h\b/.test(unit)) return 3600;
  if (/^min/.test(unit)) return 60;
  return 1; // sekundy
}

/**
 * Najde ve textu všechny české časové údaje a vrátí jejich pozice, délku
 * v sekundách (u rozsahu horní mez) a popisek vhodný pro zobrazení v UI.
 */
export function findDurations(text: string): DurationMatch[] {
  if (!text) return [];
  const results: DurationMatch[] = [];
  const re = new RegExp(DURATION_RE.source, DURATION_RE.flags);
  let match: RegExpExecArray | null;

  while ((match = re.exec(text)) !== null) {
    const [full, numA, numB, unitText] = match;
    const unitSeconds = unitToSeconds(unitText);
    const valueA = parseNumber(numA);
    const valueB = numB !== undefined ? parseNumber(numB) : null;
    const effectiveValue = valueB !== null ? Math.max(valueA, valueB) : valueA;
    const seconds = Math.round(effectiveValue * unitSeconds);

    if (!Number.isFinite(seconds) || seconds <= 0) continue;

    results.push({
      start: match.index,
      end: match.index + full.length,
      seconds,
      label: full.trim(),
    });
  }

  return results;
}
