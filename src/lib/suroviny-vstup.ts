import type { Ingredient } from "../db/schema";
import { delkaSuroviny } from "./meze";

function radek(raw: unknown): Ingredient | null {
  if (!raw || typeof raw !== "object") return null;
  const { name, amount = "", unit = "" } = raw as Partial<Ingredient>;
  if (typeof name !== "string" || !name.trim() || typeof amount !== "string" || typeof unit !== "string") return null;
  return { name, amount, unit };
}

export function cleanIngredient(raw: unknown) {
  const item = radek(raw);
  return item && delkaSuroviny(item) ? item : null;
}

export function ulozeneSuroviny(raw: unknown): Ingredient[] {
  return Array.isArray(raw) ? raw.map(radek).filter((i): i is Ingredient => !!i) : [];
}
