"use server";

import { db } from "@/db";
import { recipes } from "@/db/schema";
import { requireAuthorizedSession } from "@/lib/auth-access";
import { visibleRecipeCondition } from "@/lib/recipe-access";

/** Má přihlášený aspoň jeden recept? Bez receptu nemá „Obsah“ co otevřít. */
export async function hasVisibleRecipes(): Promise<boolean> {
  const { user } = await requireAuthorizedSession();
  const rows = await db.select({ id: recipes.id }).from(recipes).where(visibleRecipeCondition(user.id)).limit(1);
  return rows.length > 0;
}
