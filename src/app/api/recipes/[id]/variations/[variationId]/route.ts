import { db as database } from "@/db";
import { chybaPostupu } from "@/lib/meze";
import { CHYBA_MISTO, vejdeSeDoKvoty, KVOTY, kontrolaFotky, odpovedKvota } from "@/lib/kvoty";
import { writeRecipePart } from "@/lib/recipe-photos";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { recipeVariations } from "@/db/schema";
import { requireAuthorizedSession } from "@/lib/auth-access";
import { loadRecipeAccess } from "@/lib/recipe-access";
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
    const loaded = await loadRecipeAccess(ids.recipeId, user);
    if (!loaded || !loaded.access.canView) return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    if (!loaded.access.canEdit) return NextResponse.json({ error: "Nemáte oprávnění upravit variaci" }, { status: 403 });
    const form = await request.formData();
    const photo = form.get("photo");
    if (photo instanceof File && photo.size > 0) {
      const [old] = await database.select({ key: recipeVariations.photo_key }).from(recipeVariations)
        .where(and(eq(recipeVariations.id, ids.variationId), eq(recipeVariations.recipe_id, ids.recipeId)));
      const chyba = await kontrolaFotky(user.id, old?.key ? [old.key] : []);
      if (chyba) return chyba;
      newPhotoKey = await processAndSavePhoto(Buffer.from(await photo.arrayBuffer()), { userId: user.id });
    }
    let oldPhoto: string | null = null;
    const response = await writeRecipePart(ids.recipeId, user, async db => {
      const [existing] = await db.select().from(recipeVariations).where(and(eq(recipeVariations.id, ids.variationId), eq(recipeVariations.recipe_id, ids.recipeId))).limit(1);
      if (!existing) return NextResponse.json({ error: "Variace nebyla nalezena" }, { status: 404 });

      const name = String(form.get("name") ?? existing.name).trim();
      const description = String(form.get("description") ?? existing.description).trim();
      const instructions = form.has("instructions_override") ? String(form.get("instructions_override") ?? "").trim() || null : existing.instructions_override;
      if (!name || !description) return NextResponse.json({ error: "Název a popis změn jsou povinné" }, { status: 400 });
      const chybaTextu = description.length > KVOTY.popis ? "Popis může mít nejvýš 2000 znaků" : chybaPostupu(instructions);
      if (chybaTextu) return NextResponse.json({ error: chybaTextu }, { status: 400 });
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
      if (newPhotoKey && !(await vejdeSeDoKvoty(db, user.id, existing.photo_key ? [existing.photo_key] : []))) return odpovedKvota(CHYBA_MISTO);
      const removePhoto = form.get("remove_photo") === "true";
      const photoKey = newPhotoKey ?? (removePhoto ? null : existing.photo_key);
      const [updated] = await db.update(recipeVariations).set({
        name, description, changes, instructions_override: instructions, photo_key: photoKey, updated_at: new Date(),
      }).where(and(eq(recipeVariations.id, ids.variationId), eq(recipeVariations.recipe_id, ids.recipeId))).returning();
      if (existing.photo_key !== photoKey) oldPhoto = existing.photo_key;
      return NextResponse.json(updated);
    });
    if (!response.ok && newPhotoKey) await deletePhotoFile(newPhotoKey);
    newPhotoKey = null;
    if (oldPhoto) await deletePhotoFile(oldPhoto);
    return response;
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
    const loaded = await loadRecipeAccess(ids.recipeId, user);
    if (!loaded || !loaded.access.canView) return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    if (!loaded.access.canEdit) return NextResponse.json({ error: "Nemáte oprávnění smazat variaci" }, { status: 403 });
    let oldPhoto: string | null = null;
    const response = await writeRecipePart(ids.recipeId, user, async db => {
      const [deleted] = await db.delete(recipeVariations).where(and(eq(recipeVariations.id, ids.variationId), eq(recipeVariations.recipe_id, ids.recipeId))).returning({ photo_key: recipeVariations.photo_key });
      if (!deleted) return NextResponse.json({ error: "Variace nebyla nalezena" }, { status: 404 });
      oldPhoto = deleted.photo_key;
      return NextResponse.json({ success: true });
    });
    if (oldPhoto) await deletePhotoFile(oldPhoto);
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "Unauthorized" || message.includes("Nejprve")) return NextResponse.json({ error: message }, { status: 401 });
    console.error("DELETE variation error", error);
    return NextResponse.json({ error: "Variaci se nepodařilo smazat" }, { status: 500 });
  }
}
