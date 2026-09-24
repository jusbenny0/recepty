import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { recipeVariations, recipes } from "@/db/schema";
import { requireAuthorizedSession } from "@/lib/auth-access";
import { deletePhotoFile, processAndSavePhoto } from "@/lib/photos";
import { parseVariationChanges } from "@/lib/variations";

async function context(rawRecipeId: string, rawVariationId: string) {
  const recipeId = Number.parseInt(rawRecipeId, 10);
  const variationId = Number.parseInt(rawVariationId, 10);
  if (!Number.isInteger(recipeId) || !Number.isInteger(variationId)) return null;
  return { recipeId, variationId };
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string; variationId: string }> }) {
  const raw = await params;
  const ids = await context(raw.id, raw.variationId);
  if (!ids) return NextResponse.json({ error: "Neplatné ID" }, { status: 400 });
  let newPhotoKey: string | null = null;
  try {
    const { user } = await requireAuthorizedSession();
    const [recipe] = await db.select({ user_id: recipes.user_id }).from(recipes).where(eq(recipes.id, ids.recipeId)).limit(1);
    if (!recipe) return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    if (recipe.user_id !== user.id && !user.isAdmin) return NextResponse.json({ error: "Nemáte oprávnění upravit variaci" }, { status: 403 });
    const [existing] = await db.select().from(recipeVariations).where(and(eq(recipeVariations.id, ids.variationId), eq(recipeVariations.recipe_id, ids.recipeId))).limit(1);
    if (!existing) return NextResponse.json({ error: "Variace nebyla nalezena" }, { status: 404 });

    const form = await request.formData();
    const name = String(form.get("name") ?? existing.name).trim();
    const description = String(form.get("description") ?? existing.description).trim();
    const instructions = form.has("instructions_override") ? String(form.get("instructions_override") ?? "").trim() || null : existing.instructions_override;
    if (!name || !description) return NextResponse.json({ error: "Název a popis změn jsou povinné" }, { status: 400 });
    if (name.length > 200) return NextResponse.json({ error: "Název může mít nejvýše 200 znaků" }, { status: 400 });
    let changes = existing.changes;
    const rawChanges = form.get("changes");
    if (typeof rawChanges === "string") {
      try {
        const parsed = parseVariationChanges(JSON.parse(rawChanges));
        if (!parsed) return NextResponse.json({ error: "Neplatné strukturované změny" }, { status: 400 });
        changes = parsed;
      } catch { return NextResponse.json({ error: "Neplatné strukturované změny" }, { status: 400 }); }
    }
    const removePhoto = form.get("remove_photo") === "true";
    const photo = form.get("photo");
    if (photo instanceof File && photo.size > 0) newPhotoKey = await processAndSavePhoto(Buffer.from(await photo.arrayBuffer()));
    const photoKey = newPhotoKey ?? (removePhoto ? null : existing.photo_key);
    const [updated] = await db.update(recipeVariations).set({
      name, description, changes, instructions_override: instructions, photo_key: photoKey, updated_at: new Date(),
    }).where(and(eq(recipeVariations.id, ids.variationId), eq(recipeVariations.recipe_id, ids.recipeId))).returning();
    if (existing.photo_key && existing.photo_key !== photoKey) await deletePhotoFile(existing.photo_key);
    return NextResponse.json(updated);
  } catch (error) {
    if (newPhotoKey) await deletePhotoFile(newPhotoKey);
    const message = error instanceof Error ? error.message : "";
    if (message === "Unauthorized" || message.includes("Nejprve")) return NextResponse.json({ error: message }, { status: 401 });
    console.error("PATCH variation error", error);
    return NextResponse.json({ error: "Variaci se nepodařilo upravit" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string; variationId: string }> }) {
  const raw = await params;
  const ids = await context(raw.id, raw.variationId);
  if (!ids) return NextResponse.json({ error: "Neplatné ID" }, { status: 400 });
  try {
    const { user } = await requireAuthorizedSession();
    const [recipe] = await db.select({ user_id: recipes.user_id }).from(recipes).where(eq(recipes.id, ids.recipeId)).limit(1);
    if (!recipe) return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    if (recipe.user_id !== user.id && !user.isAdmin) return NextResponse.json({ error: "Nemáte oprávnění smazat variaci" }, { status: 403 });
    const [deleted] = await db.delete(recipeVariations).where(and(eq(recipeVariations.id, ids.variationId), eq(recipeVariations.recipe_id, ids.recipeId))).returning({ photo_key: recipeVariations.photo_key });
    if (!deleted) return NextResponse.json({ error: "Variace nebyla nalezena" }, { status: 404 });
    if (deleted.photo_key) await deletePhotoFile(deleted.photo_key);
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "Unauthorized" || message.includes("Nejprve")) return NextResponse.json({ error: message }, { status: 401 });
    console.error("DELETE variation error", error);
    return NextResponse.json({ error: "Variaci se nepodařilo smazat" }, { status: 500 });
  }
}
