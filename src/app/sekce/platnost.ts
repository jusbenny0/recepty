import type { Sekce } from "@/lib/sekce";

export function datum(date: Date) {
  return date.toLocaleString("cs-CZ", { timeZone: "Europe/Prague", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function platnost(f: Sekce) {
  if (f.ended) return "Přístup do této sekce skončil.";
  if (!f.active && f.available_from) return `Dostupná od ${datum(f.available_from)}`;
  return f.until ? `Přístup do ${datum(f.until)}` : "Přístup bez časového omezení";
}
