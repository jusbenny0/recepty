import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Normalizace textu pro hledání a abecední řazení nezávislé na diakritice
 * (ěščřžýáíé → escrzyaie), aby „vanocka" našlo „Vánočka".
 */
export function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Porovnání názvů receptů v českém abecedním pořadí (ch po h), bez diakritiky.
 */
export function compareRecipeTitles(a: string, b: string): number {
  return normalizeText(a).localeCompare(normalizeText(b), "cs", {
    sensitivity: "base",
    numeric: true,
  });
}
