import { NextResponse } from "next/server";
import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { recipeVariations, recipes, user as userTable } from "@/db/schema";
import { getSessionAccess, requireAuthorizedSession } from "@/lib/auth-access";
import { deletePhotoFile, processAndSavePhoto } from "@/lib/photos";
import { EMPTY_VARIATION_CHANGES, parseVariationChanges } from "@/lib/variations";

async function visibleRecipe(recipeId: number) {
  const [recipe] = await db.select({ id: recipes.id, user_id: recipes.user_id, visibility: recipes.visibility })
    .from(recipes).where(eq(recipes.id, recipeId)).limit(1);
  if (!recipe) return null;
  const { session } = await getSessionAccess();
  if (recipe.visibility !== "private") return recipe;
  if (!session?.user) return null;
  const [viewer] = await db.select({ isAdmin: userTable.isAdmin }).from(userTable)
    .where(eq(userTable.id, session.user.id)).limit(1);
  return recipe.user_id === session.user.id || viewer?.isAdmin ? recipe : null;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const recipeId = Number.parseInt((await params).id, 10);
  if (!Number.isInteger(recipeId)) return NextResponse.json({ error: "Neplatné ID receptu" }, { status: 400 });
  try {
    if (!(await visibleRecipe(recipeId))) return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    const variations = await db.select().from(recipeVariations)
      .where(eq(recipeVariations.recipe_id, recipeId))
      .orderBy(asc(recipeVariations.sort_order), asc(recipeVariations.created_at), asc(recipeVariations.id));
    return NextResponse.json(variations);
  } catch (error) {
    console.error("GET variations error", error);
    return NextResponse.json({ error: "Variace se nepodařilo načíst" }, { status: 500 });
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const recipeId = Number.parseInt((await params).id, 10);
  if (!Number.isInteger(recipeId)) return NextResponse.json({ error: "Neplatné ID receptu" }, { status: 400 });
  let photoKey: string | null = null;
  try {
    const { user } = await requireAuthorizedSession();
    const [recipe] = await db.select({ id: recipes.id, user_id: recipes.user_id }).from(recipes)
      .where(eq(recipes.id, recipeId)).limit(1);
    if (!recipe) return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    if (recipe.user_id !== user.id && !user.isAdmin) return NextResponse.json({ error: "Nemáte oprávnění přidat variaci" }, { status: 403 });

    const form = await request.formData();
    const name = String(form.get("name") ?? "").trim();
    const description = String(form.get("description") ?? "").trim();
    const instructions = String(form.get("instructions_override") ?? "").trim() || null;
    if (!name || !description) return NextResponse.json({ error: "Název a popis změn jsou povinné" }, { status: 400 });
    if (name.length > 200) return NextResponse.json({ error: "Název může mít nejvýše 200 znaků" }, { status: 400 });
    let changes = EMPTY_VARIATION_CHANGES;
    const rawChanges = form.get("changes");
    if (typeof rawChanges === "string" && rawChanges.trim()) {
      try {
        const parsed = parseVariationChanges(JSON.parse(rawChanges));
        if (!parsed) return NextResponse.json({ error: "Neplatné strukturované změny" }, { status: 400 });
        changes = parsed;
      } catch { return NextResponse.json({ error: "Neplatné strukturované změny" }, { status: 400 }); }
    }
    const photo = form.get("photo");
    if (photo instanceof File && photo.size > 0) photoKey = await processAndSavePhoto(Buffer.from(await photo.arrayBuffer()));
    const [order] = await db.select({ value: sql<number>`coalesce(max(${recipeVariations.sort_order}), -1)::int` })
      .from(recipeVariations).where(eq(recipeVariations.recipe_id, recipeId));
    const [created] = await db.insert(recipeVariations).values({
      recipe_id: recipeId, name, description, changes, instructions_override: instructions,
      photo_key: photoKey, sort_order: (order?.value ?? -1) + 1, created_by: user.id,
    }).returning();
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (photoKey) await deletePhotoFile(photoKey);
    const message = error instanceof Error ? error.message : "";
    if (message === "Unauthorized" || message.includes("Nejprve")) return NextResponse.json({ error: message }, { status: 401 });
    console.error("POST variations error", error);
    return NextResponse.json({ error: "Variaci se nepodařilo vytvořit" }, { status: 500 });
  }
}
