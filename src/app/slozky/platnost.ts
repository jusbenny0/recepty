import type { Slozka } from "@/lib/slozky";

export function datum(date: Date) {
  return date.toLocaleString("cs-CZ", { timeZone: "Europe/Prague", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function platnost(f: Slozka) {
  if (f.ended) return "Přístup do této složky skončil.";
  if (!f.active && f.available_from) return `Dostupná od ${datum(f.available_from)}`;
  return f.until ? `Přístup do ${datum(f.until)}` : "Přístup bez časového omezení";
}
