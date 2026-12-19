/**
 * Texty o vaření a době přípravy pro web a tisk (plán 5.5, 3.8).
 * Bez importu DB: jde použít v klientských komponentách.
 */
import type { CookingInfo } from "@/lib/cooking";

const TZ = "Europe/Prague";

/** "2026-12-12T10:00Z" nebo "2026-12-12" → "12. 12." (pražský čas). */
export function shortCzDate(value: string): string {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00Z`) : new Date(value);
  const parts = new Intl.DateTimeFormat("cs-CZ", { timeZone: TZ, day: "numeric", month: "numeric" }).formatToParts(d);
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  return `${day}. ${month}.`;
}

/**
 * Věta pod meta řádkem detailu:
 * „Naposledy vařeno 12. 12. (máma). V losování znovu od 26. 12.“ (v lhůtě)
 * „Naposledy vařeno 21. 11. (máma), celkem 3×.“ (mimo lhůtu)
 * null, když se recept nikdy nevařil.
 */
export function cookingSentence(info: CookingInfo | null | undefined): string | null {
  if (!info || !info.last_cooked_at) return null;
  const who = info.last_cooked_by_me ? "vy" : (info.last_cooked_by ?? "");
  const base = `Naposledy vařeno ${shortCzDate(info.last_cooked_at)}${who ? ` (${who})` : ""}`;
  if (info.in_cooldown && info.cooldown_until) {
    // datum končí tečkou („2. 1.“), druhá tečka by byla navíc
    return `${base}. V losování znovu od ${shortCzDate(info.cooldown_until)}`;
  }
  return `${base}, celkem ${info.cook_count}×.`;
}

function plural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  if (n >= 2 && n <= 4) return few;
  return many;
}

/**
 * Doba přípravy slovy: „asi 45 minut“, „asi hodinu“, „asi hodinu a půl“,
 * „asi 2 hodiny“, „asi 2 a půl hodiny“, „asi 5 hodin“. Nad hodinu se zaokrouhluje na půl hodiny.
 */
export function formatPrepMinutes(minutes: number | null | undefined): string | null {
  if (!minutes || minutes < 1) return null;
  if (minutes < 60) return `asi ${minutes} ${plural(minutes, "minutu", "minuty", "minut")}`;
  const halves = Math.max(2, Math.round(minutes / 30));
  const hours = Math.floor(halves / 2);
  const half = halves % 2 === 1;
  if (hours === 1) return half ? "asi hodinu a půl" : "asi hodinu";
  if (half) return `asi ${hours} a půl ${plural(hours, "hodiny", "hodiny", "hodiny")}`;
  return `asi ${hours} ${plural(hours, "hodinu", "hodiny", "hodin")}`;
}

export function servingsText(n: number): string {
  return `${n} ${plural(n, "porce", "porce", "porcí")}`;
}

/**
 * Hodnota faktu „Vařeno“ pod názvem detailu: „12. 12. (vy)“, „12. 12. (máma)“, nebo „ještě ne“.
 */
export function cookedFact(info: CookingInfo | null | undefined): string {
  if (!info || !info.last_cooked_at) return "ještě ne";
  const who = info.last_cooked_by_me ? "vy" : (info.last_cooked_by ?? "");
  return `${shortCzDate(info.last_cooked_at)}${who ? ` (${who})` : ""}`;
}

/**
 * Doplněk k faktu „Vařeno“ do tichého řádku: „V losování znovu od 26. 12.“ (v lhůtě)
 * nebo „Vařeno celkem 3×“; null, když se recept nevařil.
 */
export function cookingNote(info: CookingInfo | null | undefined): string | null {
  if (!info || !info.last_cooked_at) return null;
  if (info.in_cooldown && info.cooldown_until) return `V losování znovu od ${shortCzDate(info.cooldown_until)}`;
  return info.cook_count > 0 ? `Vařeno celkem ${info.cook_count}×` : null;
}
