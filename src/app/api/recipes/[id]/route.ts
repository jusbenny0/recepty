import { canReadNotes } from "@/lib/recipe-access";
import { zeSnimku } from "@/lib/recipe-editors";
import { confirmedSharing, sharingConflict } from "@/lib/stitky";
import { NextResponse } from "next/server";
import { overVazby, prectiVazby, premapujVazby, srovnejSKroky } from "@/lib/vazby-kroku";
import { parseInstructionSteps } from "@/lib/steps";
import { db } from "@/db";
import { drizzle } from "drizzle-orm/node-postgres";
import { recipes, stickyNotes, userFavorites, user as userTable, Ingredient } from "@/db/schema";
import { eq, and, asc } from "drizzle-orm";
import { processAndSavePhoto, deletePhotoFile } from "@/lib/photos";
import { CHYBA_MISTO, kontrolaFotky, kontrolaTextuReceptu, odpovedKvota, vejdeSeDoKvoty } from "@/lib/kvoty";
import { uklidFotky, moveToTrash, purgeExpiredQuietly, TRASH_DAYS } from "@/lib/trash";
import { CHYBA_CIZI_FOTKA, listPhotos, parseUpravaFotek, seZamkem, usporadejFotky, zastupnyObrazek } from "@/lib/recipe-photos";
import { revokeShare } from "@/lib/shares";
import { cleanIngredient, ulozeneSuroviny } from "@/lib/suroviny-vstup";
import { parseIngredientsText, pocetSurovin } from "@/lib/ingredients";
import { getSessionAccess, requireAuthorizedSession } from "@/lib/auth-access";
import { getCookingInfo, getPreferences, EMPTY_COOKING } from "@/lib/cooking";
import { normalizeTags, parsePrepMinutes } from "@/lib/recipe-input";
import { getShareInfo } from "@/lib/shares";
import { canEditRecipeTags, getRecipeAccess } from "@/lib/recipe-access";
import { getCopiedFrom, getMyCopyId, listEditors } from "@/lib/recipe-editors";
import { groupIdForRecipe, isGroupMember, normalizeStoredVisibility, parseGroupIdInput, parseVisibilityInput, rememberLastGroup } from "@/lib/skupiny";

class Odmitnuto extends Error {
  constructor(readonly odpoved: NextResponse) {
    super("odmítnuto");
  }
}

/**
 * Změna viditelnosti v PATCH (D2, D5). 'public' od starých klientů = 'group', jiné hodnoty = 'private'.
 * Stejná hodnota (formulář ji posílá vždy, i editor) projde beze změny; jinou mění jen vlastník a admin.
 * 'group' bez group_id = skupina autora receptu (groupIdForRecipe); autor bez skupiny → 400.
 * D5: 'group' s group_id = konkrétní skupina; musí v ní být autor receptu (ne ten, kdo upravuje). Přesun do jiné skupiny
 * je změna viditelnosti (jen vlastník a admin). Vlastníkovi se skupina zapamatuje jako poslední použitá.
 */
async function visibilityChange(
  raw: unknown,
  rawGroupId: unknown,
  existing: { user_id: string | null; visibility: string; group_id: number | null },
  canChangeVisibility: boolean,
  actorId: string
): Promise<{ update: Partial<typeof recipes.$inferInsert> } | { response: NextResponse }> {
  const next = parseVisibilityInput(raw);
  const wantedGroupId = parseGroupIdInput(rawGroupId);
  if (wantedGroupId === undefined) {
    return { response: NextResponse.json({ error: "Neplatná skupina" }, { status: 400 }) };
  }
  const current = normalizeStoredVisibility(existing.visibility);
  const sameGroup = wantedGroupId === null || wantedGroupId === existing.group_id;
  if (next === null || (next === current && (next === "private" || sameGroup))) {
    // staré 'public' se při uložení srovná na 'group' (jen když recept skupinu má)
    if (next === "group" && existing.visibility === "public" && existing.group_id !== null) return { update: { visibility: "group" } };
    return { update: {} };
  }
  if (!canChangeVisibility) {
    return { response: NextResponse.json({ error: "Viditelnost receptu může měnit jen jeho vlastník" }, { status: 403 }) };
  }
  if (next === "private") return { update: { visibility: "private" } };
  if (wantedGroupId !== null) {
    if (!existing.user_id || !(await isGroupMember(wantedGroupId, existing.user_id))) {
      return { response: NextResponse.json({ error: "Autor receptu do vybrané skupiny nepatří" }, { status: 400 }) };
    }
    if (existing.user_id === actorId) await rememberLastGroup(actorId, wantedGroupId);
    return { update: { visibility: "group", group_id: wantedGroupId } };
  }
  const groupId = await groupIdForRecipe(existing.user_id, existing.group_id);
  if (groupId === null) {
    return { response: NextResponse.json({ error: "Autor receptu není v žádné skupině, recept může být jen soukromý" }, { status: 400 }) };
  }
  return { update: { visibility: "group", group_id: groupId } };
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: rawId } = await params;
  const id = parseInt(rawId, 10);

  if (isNaN(id)) {
    return NextResponse.json({ error: "Neplatné ID receptu" }, { status: 400 });
  }

  try {
    const { session } = await getSessionAccess();
    if (!session?.user) {
      return NextResponse.json(
        { error: "Vyžadováno přihlášení (Unauthorized)" },
        { status: 401 }
      );
    }
    return await zeSnimku(async client => {
      const db = drizzle(client);
      const [recipe] = await db
        .select()
        .from(recipes)
        .where(eq(recipes.id, id));

      if (!recipe) {
        return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
      }

      const [u] = await db
        .select({ id: userTable.id, isAdmin: userTable.isAdmin })
        .from(userTable)
        .where(eq(userTable.id, session.user.id))
        .limit(1);
      const viewer = { id: session.user.id, isAdmin: Boolean(u?.isAdmin) };
      const access = await getRecipeAccess(recipe, viewer, client);
      const { isOwner, isAdmin } = access;

      // Recept v Koši: 404 pro všechny (appka Koš nemá; vlastník a admin ho najdou na /kos).
      if (!access.canView) {
        return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
      }

      let notes: (typeof stickyNotes.$inferSelect)[] = [];
      if (canReadNotes(access)) {
        notes = await db
          .select()
          .from(stickyNotes)
          .where(eq(stickyNotes.recipe_id, id))
          .orderBy(asc(stickyNotes.sort_order), asc(stickyNotes.id));
      }

      let isFavorite = false;
      if (session?.user) {
        const [fav] = await db
          .select({ id: userFavorites.id })
          .from(userFavorites)
          .where(and(eq(userFavorites.userId, session.user.id), eq(userFavorites.recipeId, id)))
          .limit(1);
        isFavorite = Boolean(fav);
      }

      // mobilní appka (plán 6.10): údaje o vaření, moje volba Líbí se, sdílecí odkaz
      const now = new Date();
      const [cooking, prefs, shareInfo, editors, copiedFrom, myCopyId] = await Promise.all([
        getCookingInfo([id], session.user.id, now, undefined, client),
        getPreferences([id], session.user.id, client),
        access.viaCollectionOnly ? null : getShareInfo(id, { userId: session.user.id, isAdmin, isOwner }, client),
        access.canSeeEditors ? listEditors(id, client) : Promise.resolve([]),
        getCopiedFrom(recipe, viewer, client),
        getMyCopyId(id, session.user.id, client),
      ]);

      return NextResponse.json({
        ...recipe,
        /** všechny fotky, hlavní první; recept se zástupným obrázkem má prázdný seznam */
        photos: await listPhotos(id, client),
        is_favorite: isFavorite,
        sticky_notes: notes,
        cooking: cooking.get(id) ?? { ...EMPTY_COOKING },
        my_preference: prefs.get(id) ?? null,
        share: access.canShare ? shareInfo : null,
        can_revoke_share: !!shareInfo?.can_revoke,
        can_edit: access.canEdit,
        can_delete: access.canDelete,
        can_manage_editors: access.canManageEditors,
        editors,
        copied_from: copiedFrom,
        /** id mé kopie tohoto receptu (nejnovější), null = žádná */
        my_copy_id: myCopyId,
      });
    });
  } catch (err) {
    console.error("GET /api/recipes/[id] error:", err);
    return NextResponse.json(
      { error: "Chyba při načítání receptu" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: rawId } = await params;
  const id = parseInt(rawId, 10);

  if (isNaN(id)) {
    return NextResponse.json({ error: "Neplatné ID receptu" }, { status: 400 });
  }

  let currentUser;
  try {
    const authResult = await requireAuthorizedSession();
    currentUser = authResult.user;
  } catch (authErr) {
    const msg = authErr instanceof Error ? authErr.message : "Unauthorized";
    return NextResponse.json({ error: msg }, { status: 401 });
  }

  try {
    const [existing] = await db
      .select()
      .from(recipes)
      .where(eq(recipes.id, id));

    if (!existing) {
      return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    }

    // Owner, editor or admin may modify the recipe (private recipe the user cannot see: 404)
    const access = await getRecipeAccess(existing, currentUser);
    if (!access.canView) {
      return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    }
    if (!access.canEdit) {
      return NextResponse.json(
        { error: "Nemáte oprávnění upravovat tento recept" },
        { status: 403 }
      );
    }

    const contentType = request.headers.get("content-type") || "";
    const updateData: Partial<typeof recipes.$inferInsert> = {
      updated_at: new Date(),
    };

    let newPhotoKey: string | null = null;

    let favToUpdate: boolean | null = null;
    let rawVazby: unknown;
    let confirmedGuests: unknown;
    let rawPhotos: unknown;
    let rawRemovePhotos: unknown;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      confirmedGuests = formData.get("confirmedGuests");
      const title = formData.get("title");
      const description = formData.get("description");
      const instructions = formData.get("instructions");
      const rawIngredients = formData.get("ingredients");
      const photoFile = formData.get("photo") as File | null;
      const rawVisibility = formData.get("visibility");
      rawVazby = formData.get("step_ingredients") ?? undefined;
      rawPhotos = formData.get("photos");
      rawRemovePhotos = formData.get("remove_photos");

      if (title !== null) {
        const titleStr = (title as string).trim();
        if (!titleStr) {
          return NextResponse.json({ error: "Název receptu nemůže být prázdný" }, { status: 400 });
        }
        if (titleStr.length > 200) {
          return NextResponse.json({ error: "Název receptu může mít maximálně 200 znaků" }, { status: 400 });
        }
        updateData.title = titleStr;
      }

      if (description !== null) {
        updateData.description = (description as string).trim() || null;
      }

      if (instructions !== null) {
        const instStr = typeof instructions === "string" ? instructions.trim() : "";
        if (!instStr) {
          return NextResponse.json({ error: "Postup nemůže být prázdný" }, { status: 400 });
        }
        updateData.instructions = instStr;
      }

      if (rawIngredients !== null) {
        let ingredients: Ingredient[] = [];
        if (typeof rawIngredients === "string") {
          try {
            const parsed = JSON.parse(rawIngredients);
            if (Array.isArray(parsed)) {
              ingredients = parsed;
            } else {
              ingredients = parseIngredientsText(rawIngredients);
            }
          } catch {
            ingredients = parseIngredientsText(rawIngredients);
          }
        }
        if (!ingredients.every(cleanIngredient)) return NextResponse.json({ error: "Neplatná nebo příliš dlouhá surovina" }, { status: 400 });
        ingredients = ulozeneSuroviny(ingredients);
        if (pocetSurovin(ingredients) === 0) {
          return NextResponse.json({ error: "Zadejte alespoň jednu ingredienci" }, { status: 400 });
        }
        updateData.ingredients = ingredients;
      }

      if (photoFile && typeof photoFile.arrayBuffer === "function" && photoFile.size > 0) {
        // D7: místo pro fotky a limit 30 / h (kap. 5.2, 5.3)
        const zamitnuto = await kontrolaFotky(currentUser.id, [existing.photo_key]);
        if (zamitnuto) return zamitnuto;
        const arrayBuffer = await photoFile.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        newPhotoKey = await processAndSavePhoto(buffer, { userId: currentUser.id });
        updateData.photo_key = newPhotoKey;
        updateData.photo_placeholder = false;
        updateData.photo_source = null;
        updateData.photo_credit = null;
      }

      const rawPrep = formData.get("prep_minutes");
      if (rawPrep !== null) {
        if (String(rawPrep).trim() === "") updateData.prep_minutes = null;
        else {
          const prep = parsePrepMinutes(rawPrep);
          if (prep !== null) updateData.prep_minutes = prep;
        }
      }

      const rawTags = formData.get("tags");
      if (rawTags !== null) {
        let tags: string[] = [];
        const rawStr = String(rawTags);
        try {
          const parsed = JSON.parse(rawStr);
          if (Array.isArray(parsed)) {
            tags = parsed.map((t) => String(t).trim()).filter(Boolean);
          } else {
            tags = rawStr.split(",").map((t) => t.trim()).filter(Boolean);
          }
        } catch {
          tags = rawStr.split(",").map((t) => t.trim()).filter(Boolean);
        }
        updateData.tags = normalizeTags(tags);
      }

      const rawServings = formData.get("servings");
      if (rawServings !== null) {
        const parsed = parseInt(String(rawServings), 10);
        if (!isNaN(parsed) && parsed > 0) {
          updateData.servings = parsed;
        }
      }

      const rawFav = formData.get("is_favorite");
      if (rawFav !== null) {
        favToUpdate = rawFav === "true" || rawFav === "1";
      }

      if (rawVisibility !== null) {
        const change = await visibilityChange(rawVisibility, formData.get("group_id"), existing, access.canChangeVisibility, currentUser.id);
        if ("response" in change) {
          if (newPhotoKey) await deletePhotoFile(newPhotoKey);
          return change.response;
        }
        Object.assign(updateData, change.update);
      }
    } else {
      // JSON body
      const body = await request.json();
      confirmedGuests = body.confirmedGuests;
      rawVazby = body.step_ingredients;
      rawPhotos = body.photos;
      rawRemovePhotos = body.remove_photos;
      if (body.title !== undefined) {
        const titleStr = String(body.title).trim();
        if (!titleStr) {
          return NextResponse.json({ error: "Název receptu nemůže být prázdný" }, { status: 400 });
        }
        if (titleStr.length > 200) {
          return NextResponse.json({ error: "Název receptu může mít maximálně 200 znaků" }, { status: 400 });
        }
        updateData.title = titleStr;
      }

      if (body.description !== undefined) {
        updateData.description = body.description ? String(body.description).trim() : null;
      }

      if (body.instructions !== undefined) {
        const instStr = typeof body.instructions === "string" ? body.instructions.trim() : "";
        if (!instStr) {
          return NextResponse.json({ error: "Postup nemůže být prázdný" }, { status: 400 });
        }
        updateData.instructions = instStr;
      }

      if (body.ingredients !== undefined) {
        let ingredients: Ingredient[] = [];
        if (Array.isArray(body.ingredients)) {
          ingredients = body.ingredients;
        } else if (typeof body.ingredients === "string") {
          ingredients = parseIngredientsText(body.ingredients);
        }
        if (!ingredients.every(cleanIngredient)) return NextResponse.json({ error: "Neplatná nebo příliš dlouhá surovina" }, { status: 400 });
        ingredients = ulozeneSuroviny(ingredients);
        if (pocetSurovin(ingredients) === 0) {
          return NextResponse.json({ error: "Zadejte alespoň jednu ingredienci" }, { status: 400 });
        }
        updateData.ingredients = ingredients;
      }

      if (body.tags !== undefined) {
        let tags: string[] = [];
        if (Array.isArray(body.tags)) {
          tags = body.tags.map((t: unknown) => String(t).trim()).filter(Boolean);
        } else if (typeof body.tags === "string") {
          try {
            const parsed = JSON.parse(body.tags);
            if (Array.isArray(parsed)) {
              tags = parsed.map((t: unknown) => String(t).trim()).filter(Boolean);
            } else {
              tags = body.tags.split(",").map((t: string) => t.trim()).filter(Boolean);
            }
          } catch {
            tags = body.tags.split(",").map((t: string) => t.trim()).filter(Boolean);
          }
        }
        updateData.tags = normalizeTags(tags);
      }

      if (body.servings !== undefined) {
        const parsed = parseInt(String(body.servings), 10);
        if (!isNaN(parsed) && parsed > 0) {
          updateData.servings = parsed;
        }
      }

      if (body.is_favorite !== undefined) {
        favToUpdate = Boolean(body.is_favorite);
      }

      if (body.visibility !== undefined) {
        const change = await visibilityChange(body.visibility, body.group_id, existing, access.canChangeVisibility, currentUser.id);
        if ("response" in change) return change.response;
        Object.assign(updateData, change.update);
      }

      if (body.prep_minutes !== undefined) {
        if (body.prep_minutes === null || String(body.prep_minutes).trim() === "") updateData.prep_minutes = null;
        else {
          const prep = parsePrepMinutes(body.prep_minutes);
          if (prep !== null) updateData.prep_minutes = prep;
        }
      }
    }

    // D7 (kap. 5.3): délky textů jen u posílaných polí; nově nahraná fotka se při chybě smaže.
    const chybaTextu = kontrolaTextuReceptu({
      title: updateData.title,
      description: updateData.description,
      instructions: updateData.instructions,
      ingredients: updateData.ingredients as unknown[] | undefined,
      tags: updateData.tags as string[] | undefined,
    });
    if (chybaTextu) {
      if (newPhotoKey) await deletePhotoFile(newPhotoKey);
      return NextResponse.json({ error: chybaTextu }, { status: 400 });
    }

    // Ruční suroviny u kroků: kdo pole nepošle (starší appka), o volby nepřijde.
    if (rawVazby !== undefined) {
      try {
        prectiVazby(rawVazby);
      } catch {
        if (newPhotoKey) await deletePhotoFile(newPhotoKey);
        return NextResponse.json({ error: "Neplatné přiřazení surovin ke krokům" }, { status: 400 });
      }
    }

    const upravaFotek = parseUpravaFotek(rawPhotos, rawRemovePhotos);
    if (upravaFotek === null) {
      if (newPhotoKey) await deletePhotoFile(newPhotoKey);
      return NextResponse.json({ error: CHYBA_CIZI_FOTKA }, { status: 400 });
    }

    // Vše v jedné transakci se zamčeným receptem: práva, dosavadní hlavní fotka i pořadí se čtou až pod zámkem.
    // Odmítnutí (cizí klíč, místo) vyhodí výjimku, aby se nezapsalo nic.
    const uklidit: string[] = [];
    let zastupny: string | null = null;
    try {
      // Kdyby odebrání nenechalo žádnou fotku; vyrábí se před transakcí, nepoužitý se uklidí.
      if (upravaFotek && upravaFotek.remove.length > 0) {
        zastupny = await zastupnyObrazek(updateData.title ?? existing.title, updateData.tags ?? existing.tags ?? [], existing.user_id);
      }
      const zapsano = await seZamkem(id, currentUser, async (c, recept, ted) => {
        if (("visibility" in updateData || "group_id" in updateData) && !ted.canChangeVisibility) return "zakazano" as const;
        if (!ted.canChangeVisibility && updateData.tags !== undefined &&
            !await canEditRecipeTags(c, recept.user_id, recept.tags ?? [], updateData.tags)) {
          return "zakazano" as const;
        }
        if (!await confirmedSharing(c, recept.user_id, { ...recept, ...updateData }, confirmedGuests, recept)) {
          throw new Odmitnuto(NextResponse.json({ error: sharingConflict }, { status: 409 }));
        }
        const tx = drizzle(c);
        if (newPhotoKey) {
          if (!(await vejdeSeDoKvoty(tx, currentUser.id, [recept.photo_key]))) throw new Odmitnuto(odpovedKvota(CHYBA_MISTO));
          uklidit.push(recept.photo_key);
        }
        // konce řádků z formuláře (CRLF) nesmí přepsat postup, který je neměl
        if (contentType.includes("multipart/form-data") && updateData.instructions !== undefined && !recept.instructions.includes("\r\n")) {
          updateData.instructions = updateData.instructions.replace(/\r\n/g, "\n");
        }
        const kroky = parseInstructionSteps(updateData.instructions ?? recept.instructions);
        if (rawVazby !== undefined) {
          try {
            updateData.step_ingredients = overVazby(rawVazby, kroky, updateData.ingredients ?? recept.ingredients);
          } catch {
            throw new Odmitnuto(NextResponse.json({ error: "Neplatné přiřazení surovin ke krokům" }, { status: 400 }));
          }
        } else if (recept.step_ingredients && (updateData.ingredients || updateData.instructions !== undefined)) {
          // starší appka: volby se pod zámkem srovnají s novými surovinami a kroky
          const prepsane = updateData.ingredients
            ? premapujVazby(recept.step_ingredients, recept.ingredients, updateData.ingredients)
            : recept.step_ingredients;
          updateData.step_ingredients = srovnejSKroky(prepsane, parseInstructionSteps(recept.instructions), kroky);
        }
        await tx.update(recipes).set(updateData).where(eq(recipes.id, id));
        // Přepnutí na „Jen já“ odkaz zruší natrvalo; u starších soukromých receptů se nesmí probudit ani po návratu.
        if (updateData.visibility && [updateData.visibility, recept.visibility].includes("private")) await revokeShare(id, c);
        if (upravaFotek) {
          const usporadano = await usporadejFotky(c, id, upravaFotek, zastupny);
          if (!usporadano) throw new Odmitnuto(NextResponse.json({ error: CHYBA_CIZI_FOTKA }, { status: 400 }));
          uklidit.push(...usporadano);
        }
        return "ok" as const;
      });
      if (zapsano !== "ok") {
        await uklidFotky([newPhotoKey, zastupny].filter((k): k is string => Boolean(k)));
        return zapsano === "zakazano"
          ? NextResponse.json({ error: "Nemáte oprávnění upravovat tento recept" }, { status: 403 })
          : NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
      }
      newPhotoKey = null;
      // použitý zástupný obrázek úklid nechá (odkazuje na něj recept)
      if (zastupny) uklidit.push(zastupny);
      zastupny = null;
      await uklidFotky(uklidit);
      const [updated] = await db.select().from(recipes).where(eq(recipes.id, id));

      if (favToUpdate !== null) {
        if (favToUpdate) {
          await db
            .insert(userFavorites)
            .values({
              userId: currentUser.id,
              recipeId: id,
            })
            .onConflictDoNothing();
        } else {
          await db
            .delete(userFavorites)
            .where(
              and(eq(userFavorites.userId, currentUser.id), eq(userFavorites.recipeId, id))
            );
        }
      }

      return NextResponse.json({
        ...updated,
        photos: await listPhotos(id),
        is_favorite: favToUpdate ?? undefined,
      });
    } catch (dbErr) {
      // smazat jen soubory, na které nic neodkazuje: zápis do DB už mohl proběhnout
      await uklidFotky([newPhotoKey, zastupny].filter((k): k is string => Boolean(k)));
      if (dbErr instanceof Odmitnuto) return dbErr.odpoved;
      throw dbErr;
    }
  } catch (err: unknown) {
    console.error("PATCH /api/recipes/[id] error:", err);
    return NextResponse.json(
      { error: "Při úpravě receptu došlo k interní chybě serveru." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: rawId } = await params;
  const id = parseInt(rawId, 10);

  if (isNaN(id)) {
    return NextResponse.json({ error: "Neplatné ID receptu" }, { status: 400 });
  }

  let currentUser;
  try {
    const authResult = await requireAuthorizedSession();
    currentUser = authResult.user;
  } catch (authErr) {
    const msg = authErr instanceof Error ? authErr.message : "Unauthorized";
    return NextResponse.json({ error: msg }, { status: 401 });
  }

  try {
    const [recipe] = await db
      .select()
      .from(recipes)
      .where(eq(recipes.id, id));

    if (!recipe) {
      return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    }

    // Only owner or admin may delete the recipe (editor not; private recipe the user cannot see: 404).
    // Recept už v Koši: 404 (pro všechny, stejně jako by neexistoval).
    const access = await getRecipeAccess(recipe, currentUser);
    if (!access.canView) {
      return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    }
    if (!access.canDelete) {
      return NextResponse.json(
        { error: "Nemáte oprávnění smazat tento recept" },
        { status: 403 }
      );
    }

    // Koš: DELETE recept jen odstraní (deleted_at), TRASH_DAYS dní jde obnovit na /kos.
    // Trvale smaže až „Smazat natrvalo“ v Koši (DELETE /api/kos/[id]) nebo úklid po TRASH_DAYS.
    // Tvar odpovědi zůstává (appka čte jen úspěch), přibyly deleted_at a trash_days.
    const moved = await moveToTrash(id);
    if (!moved) {
      return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    }
    await purgeExpiredQuietly();

    return NextResponse.json({
      success: true,
      message: `Recept je v Koši, ${TRASH_DAYS} dní ho půjde obnovit`,
      deleted_at: moved.deleted_at,
      trash_days: TRASH_DAYS,
    });
  } catch (err) {
    console.error("DELETE /api/recipes/[id] error:", err);
    return NextResponse.json(
      { error: "Nepodařilo se smazat recept" },
      { status: 500 }
    );
  }
}
