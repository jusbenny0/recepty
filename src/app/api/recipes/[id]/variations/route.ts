import { writeRecipePart } from "@/lib/recipe-photos";
import { zeSnimku } from "@/lib/recipe-editors";
import { NextResponse } from "next/server";
import { asc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { recipeVariations } from "@/db/schema";
import { getSessionAccess, requireAuthorizedSession } from "@/lib/auth-access";
import { loadRecipeAccess, viewerFromUserId } from "@/lib/recipe-access";
import { deletePhotoFile, processAndSavePhoto } from "@/lib/photos";
import { EMPTY_VARIATION_CHANGES, parseVariationChanges } from "@/lib/variations";
import { chybaPostupu } from "@/lib/meze";
import { CHYBA_MISTO, vejdeSeDoKvoty, KVOTY, kontrolaFotky, odpovedKvota } from "@/lib/kvoty";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const recipeId = Number.parseInt((await params).id, 10);
  if (!Number.isInteger(recipeId)) return NextResponse.json({ error: "Neplatné ID receptu" }, { status: 400 });
  try {
    const { session } = await getSessionAccess();
    if (!session?.user) return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    return await zeSnimku(async client => {
      const db = drizzle(client);
      const loaded = await loadRecipeAccess(recipeId, await viewerFromUserId(session.user.id, client), client);
      if (!loaded?.access.canView) return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
      const variations = await db.select().from(recipeVariations)
        .where(eq(recipeVariations.recipe_id, recipeId))
        .orderBy(asc(recipeVariations.sort_order), asc(recipeVariations.created_at), asc(recipeVariations.id));
      return NextResponse.json(variations);
    });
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
    const loaded = await loadRecipeAccess(recipeId, user);
    if (!loaded || !loaded.access.canView) return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    if (!loaded.access.canEdit) return NextResponse.json({ error: "Nemáte oprávnění přidat variaci" }, { status: 403 });

    const form = await request.formData();
    const name = String(form.get("name") ?? "").trim();
    const description = String(form.get("description") ?? "").trim();
    const instructions = String(form.get("instructions_override") ?? "").trim() || null;
    if (!name || !description) return NextResponse.json({ error: "Název a popis změn jsou povinné" }, { status: 400 });
    const chybaTextu = description.length > KVOTY.popis ? "Popis může mít nejvýš 2000 znaků" : chybaPostupu(instructions);
    if (chybaTextu) return NextResponse.json({ error: chybaTextu }, { status: 400 });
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
    // D7 (kap. 5.3): nejvýš 10 variací na recept; fotka variace = místo a limit 30 / h.
    const photo = form.get("photo");
    if (photo instanceof File && photo.size > 0) {
      const zamitnuto = await kontrolaFotky(user.id);
      if (zamitnuto) return zamitnuto;
    }
    if (photo instanceof File && photo.size > 0) photoKey = await processAndSavePhoto(Buffer.from(await photo.arrayBuffer()), { userId: user.id });
    const response = await writeRecipePart(recipeId, user, async db => {
      if (photoKey && !(await vejdeSeDoKvoty(db, user.id))) return odpovedKvota(CHYBA_MISTO);
      const [order] = await db.select({ n: sql<number>`count(*)::int`, value: sql<number>`coalesce(max(${recipeVariations.sort_order}), -1)::int` })
        .from(recipeVariations).where(eq(recipeVariations.recipe_id, recipeId));
      if (order.n >= KVOTY.variaci) return odpovedKvota(`Recept může mít nejvýš ${KVOTY.variaci} variací.`);
      const [created] = await db.insert(recipeVariations).values({
        recipe_id: recipeId, name, description, changes, instructions_override: instructions,
        photo_key: photoKey, sort_order: (order?.value ?? -1) + 1, created_by: user.id,
      }).returning();
      return NextResponse.json(created, { status: 201 });
    });
    if (!response.ok && photoKey) await deletePhotoFile(photoKey);
    return response;
  } catch (error) {
    if (photoKey) await deletePhotoFile(photoKey);
    const message = error instanceof Error ? error.message : "";
    if (message === "Unauthorized" || message.includes("Nejprve")) return NextResponse.json({ error: message }, { status: 401 });
    console.error("POST variations error", error);
    return NextResponse.json({ error: "Variaci se nepodařilo vytvořit" }, { status: 500 });
  }
}
