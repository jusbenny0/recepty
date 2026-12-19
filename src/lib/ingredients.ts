import { Ingredient } from "@/db/schema";

export const UNITS = [
  // Weight & Volume
  "kg", "g", "dkg", "dag", "mg",
  "l", "dl", "cl", "ml",
  // Spoons
  "lžíce", "lžic", "lžíci", "pl",
  "lžička", "lžičky", "lžiček", "lžičku", "čl",
  // Pieces & Counting
  "ks", "kus", "kusy", "kusů",
  "stroužek", "stroužky", "stroužků",
  "plátek", "plátky", "plátků",
  "kostka", "kostky", "kostek",
  "špetka", "špetky", "špetek", "špetku",
  "hrnek", "hrnky", "hrnků", "hrneček", "hrníček", "hrníčky", "hrníčků",
  "balení", "balíček", "balíčky",
  "kelímek", "kelímky", "kelímků",
  "plechovka", "plechovky", "plechovek",
  "svazek", "svazky", "svazků", "svazeček",
  "snítka", "snítky", "snítek",
  "kapka", "kapky", "kapek",
];

const UNIT_REGEX = new RegExp(`^(${UNITS.join("|")})\\.?$`, "i");

export function parseIngredientLine(rawLine: string): Ingredient {
  const line = rawLine.trim();
  if (!line) {
    return { name: "", amount: "", unit: "" };
  }

  // Check if starts with a number or fraction: e.g. "500", "1.5", "1,5", "1/2", "1-2"
  // Also handle connected number and unit like "500g" or "100ml"
  const amountMatch = line.match(/^(\d+(?:[.,/]\d+)?(?:\s*-\s*\d+)?)\s*(.*)$/);

  if (amountMatch) {
    const rawAmount = amountMatch[1].trim();
    const rest = amountMatch[2].trim();

    // Check if rest starts with a unit
    const words = rest.split(/\s+/);
    if (words.length > 0 && UNIT_REGEX.test(words[0])) {
      const unit = words[0];
      const name = words.slice(1).join(" ").trim();
      return {
        amount: rawAmount,
        unit,
        name: name || unit,
      };
    }

    // Maybe unit was attached directly or next word is not a unit
    return {
      amount: rawAmount,
      unit: "",
      name: rest,
    };
  }

  // Check if starts with a standalone unit without number, e.g. "špetka soli"
  const words = line.split(/\s+/);
  if (words.length > 1 && UNIT_REGEX.test(words[0])) {
    return {
      amount: "1",
      unit: words[0],
      name: words.slice(1).join(" ").trim(),
    };
  }

  // Plain ingredient without recognized amount/unit
  return {
    amount: "",
    unit: "",
    name: line,
  };
}

export function parseIngredientsText(text: string): Ingredient[] {
  if (!text) return [];
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map(parseIngredientLine)
    .filter((ing) => ing.name.length > 0);
}

export function formatIngredientsToText(ingredients: Ingredient[]): string {
  if (!Array.isArray(ingredients)) return "";
  return ingredients
    .map((ing) => {
      const parts = [];
      if (ing.amount) parts.push(ing.amount);
      if (ing.unit) parts.push(ing.unit);
      if (ing.name) parts.push(ing.name);
      return parts.join(" ");
    })
    .join("\n");
}

function parseSingleNumber(str: string): number | null {
  const trimmed = str.trim();
  if (!trimmed) return null;

  // Mixed fraction: "1 1/2"
  const mixedMatch = trimmed.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixedMatch) {
    const whole = parseInt(mixedMatch[1], 10);
    const num = parseInt(mixedMatch[2], 10);
    const den = parseInt(mixedMatch[3], 10);
    if (den !== 0) return whole + num / den;
  }

  // Simple fraction: "1/2", "3/4"
  const fracMatch = trimmed.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (fracMatch) {
    const num = parseInt(fracMatch[1], 10);
    const den = parseInt(fracMatch[2], 10);
    if (den !== 0) return num / den;
  }

  // Decimal or integer with . or ,
  const normalized = trimmed.replace(",", ".");
  if (/^\d+(?:\.\d+)?$/.test(normalized)) {
    const val = parseFloat(normalized);
    if (!isNaN(val)) return val;
  }

  return null;
}

function formatScaledNumber(val: number, useComma = false): string {
  if (val >= 10) {
    return Math.round(val).toString();
  }
  // val < 10: round to 1 decimal place
  const rounded = Math.round(val * 10) / 10;
  if (Number.isInteger(rounded)) {
    return rounded.toString();
  }
  const str = rounded.toFixed(1);
  return useComma ? str.replace(".", ",") : str;
}

/**
 * Scales an amount string by a factor according to F4 specification:
 * - parses decimals, fractions ("1/2"), ranges ("1-2")
 * - multiplies by factor
 * - rounds cleanly: to integer if >= 10, to 1 decimal place if < 10
 * - non-numeric ("dle chuti") remains unchanged
 */
export function scaleAmount(rawAmount: string, factor: number): string {
  if (!rawAmount || !rawAmount.trim() || factor <= 0 || !Number.isFinite(factor) || factor === 1) {
    return rawAmount;
  }

  const trimmed = rawAmount.trim();

  // Range support, e.g. "1-2" or "1.5 - 2" or "1/2 - 1"
  if (trimmed.includes("-")) {
    const parts = trimmed.split(/\s*-\s*/);
    if (parts.length === 2) {
      const p1 = parseSingleNumber(parts[0]);
      const p2 = parseSingleNumber(parts[1]);
      if (p1 !== null && p2 !== null) {
        const useComma = parts[0].includes(",") || parts[1].includes(",");
        return `${formatScaledNumber(p1 * factor, useComma)}-${formatScaledNumber(p2 * factor, useComma)}`;
      }
    }
  }

  const num = parseSingleNumber(trimmed);
  if (num === null) {
    // Non-numeric (e.g. "dle chuti") remains unchanged
    return rawAmount;
  }

  const useComma = trimmed.includes(",");
  return formatScaledNumber(num * factor, useComma);
}

export function scaleIngredients(
  ingredients: Ingredient[],
  currentServings: number,
  baseServings: number
): Ingredient[] {
  if (!ingredients || !Array.isArray(ingredients)) return [];
  if (baseServings <= 0 || currentServings <= 0 || currentServings === baseServings) {
    return ingredients;
  }
  const factor = currentServings / baseServings;
  return ingredients.map((ing) => ({
    ...ing,
    amount: scaleAmount(ing.amount, factor),
  }));
}

