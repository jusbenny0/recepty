import type { Ingredient, IngredientChange, VariationChanges } from "@/db/schema";

const cleanIngredient = (value: unknown): Ingredient | null => {
  if (!value || typeof value !== "object") return null;
  const input = value as Record<string, unknown>;
  const name = String(input.name ?? "").trim();
  if (!name || name.length > 300) return null;
  return {
    name,
    amount: String(input.amount ?? "").trim().slice(0, 100),
    unit: String(input.unit ?? "").trim().slice(0, 100),
  };
};

export function parseVariationChanges(value: unknown): VariationChanges | null {
  if (!value || typeof value !== "object") return null;
  const input = value as Record<string, unknown>;
  if (input.version !== 1 || !Array.isArray(input.ingredients) || input.ingredients.length > 100) {
    return null;
  }
  const ingredients: IngredientChange[] = [];
  for (const raw of input.ingredients) {
    if (!raw || typeof raw !== "object") return null;
    const change = raw as Record<string, unknown>;
    if (change.type === "add") {
      const ingredient = cleanIngredient(change.ingredient);
      if (!ingredient) return null;
      ingredients.push({ type: "add", ingredient });
    } else if (change.type === "remove") {
      const name = String(change.name ?? "").trim();
      if (!name) return null;
      ingredients.push({ type: "remove", name });
    } else if (change.type === "replace") {
      const name = String(change.name ?? "").trim();
      const ingredient = cleanIngredient(change.ingredient);
      if (!name || !ingredient) return null;
      ingredients.push({ type: "replace", name, ingredient });
    } else {
      return null;
    }
  }
  return { version: 1, ingredients };
}

/** Složené suroviny a u každé, ze kterého řádku základu vznikla (náhrada si ho drží, přidaná nemá). */
export function composeWithOrigin(base: Ingredient[], changes?: VariationChanges["ingredients"] | null) {
  const result: { item: Ingredient; origin?: number }[] = base.map((item, origin) => ({ item: { ...item }, origin }));
  const normalized = (name: string) => name.trim().toLocaleLowerCase("cs");
  for (const change of changes ?? []) {
    if (change.type === "add") {
      result.push({ item: { ...change.ingredient } });
      continue;
    }
    const index = result.findIndex(({ item }) => normalized(item.name) === normalized(change.name));
    if (index < 0) continue;
    if (change.type === "remove") result.splice(index, 1);
    else result[index] = { item: { ...change.ingredient }, origin: result[index].origin };
  }
  return result;
}

export function composeIngredients(base: Ingredient[], changes?: VariationChanges | null): Ingredient[] {
  return composeWithOrigin(base, changes?.ingredients).map((r) => r.item);
}

export const EMPTY_VARIATION_CHANGES: VariationChanges = { version: 1, ingredients: [] };
