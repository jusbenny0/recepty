import type { Ingredient } from "../db/schema";
import { delkaSuroviny } from "./meze";

// Starší data a klienti mají množství i jednotku jako číslo nebo null.
const text = (v: unknown) => (v === null || v === undefined ? "" : Number.isFinite(v) ? String(v) : v);

function radek(raw: unknown): Ingredient | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const name = r.name, amount = text(r.amount), unit = text(r.unit);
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
