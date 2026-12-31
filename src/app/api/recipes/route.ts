import { confirmedSharing, sharingConflict } from "@/lib/stitky";
import { NextResponse } from "next/server";
import { overVazby } from "@/lib/vazby-kroku";
import { parseInstructionSteps } from "@/lib/steps";
import { db } from "@/db";
import { recipes, recipeVariations, stickyNotes, userFavorites, user as userTable, Ingredient } from "@/db/schema";
import { eq, sql, desc, and, or, ilike } from "drizzle-orm";
import { processAndSavePhoto } from "@/lib/photos";
import { pool } from "@/db";
import { drizzle } from "drizzle-orm/node-postgres";
import { parsePokus, zamkniUcet } from "@/lib/recipe-photos";
import { uklidFotky } from "@/lib/trash";
import { kontrolaFotky, kontrolaNovehoReceptu, kontrolaTextuReceptu, CHYBA_MISTO, odpovedKvota, vejdeSeDoKvoty } from "@/lib/kvoty";
import { defaultGroupIdFor, isGroupMember, parseGroupIdInput, parseVisibilityInput, rememberLastGroup } from "@/lib/skupiny";
import { cleanIngredient, ulozeneSuroviny } from "@/lib/suroviny-vstup";
import { parseIngredientsText, pocetSurovin } from "@/lib/ingredients";
import { getSessionAccess, requireAuthorizedSession } from "@/lib/auth-access";
import { getCookingInfo, EMPTY_COOKING } from "@/lib/cooking";
import { notesCondition, smiPsat, visibleRecipeCondition } from "@/lib/recipe-access";
import { placeholderPhoto, placeholderLabel, placeholderIndex } from "@/lib/placeholder-photo";
import { normalizeTags, parsePrepMinutes, PHOTO_ERRORS } from "@/lib/recipe-input";
import { CHYBA_CIZI_FOTKA } from "@/lib/recipe-photos";

export async function GET(request?: Request) {
  try {
    const { session } = await getSessionAccess();
    if (!session?.user) {
      return NextResponse.json(
        { error: "Vyžadováno přihlášení (Unauthorized)" },
        { status: 401 }
      );
    }

    const searchParams = request ? new URL(request.url).searchParams : new URLSearchParams();
    const tag = searchParams.get("tag")?.trim();
    const search = (searchParams.get("search") || searchParams.get("q"))?.trim();
    const favorite = searchParams.get("favorite");

    const conditions = [];

    // Visibility filter: authenticated sees public, own and those they edit
    conditions.push(
      visibleRecipeCondition(session.user.id)
    );

    if (session?.user && (favorite === "true" || favorite === "1")) {
      conditions.push(sql`${userFavorites.id} IS NOT NULL`);
    }

    if (tag) {
      conditions.push(
        sql`EXISTS (SELECT 1 FROM unnest(${recipes.tags}) AS t WHERE lower(t) = lower(${tag}))`
      );
    }

    if (search) {
      const searchPattern = `%${search}%`;
      conditions.push(
        or(
          ilike(recipes.title, searchPattern),
          ilike(recipes.description, searchPattern),
          sql`EXISTS (SELECT 1 FROM unnest(${recipes.tags}) AS t WHERE t ILIKE ${searchPattern})`
        )
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const isFavExpr = session?.user
      ? sql<boolean>`case when ${userFavorites.id} is not null then true else false end`
      : sql<boolean>`false`;
    const isFavOrderExpr = session?.user
      ? sql`case when ${userFavorites.id} is not null then 1 else 0 end`
      : sql`case when ${recipes.id} is null then 0 else 0 end`;

    const userFavJoinCondition = session?.user
      ? and(eq(recipes.id, userFavorites.recipeId), eq(userFavorites.userId, session.user.id))
      : sql`false`;

    const list = await db
      .select({
        id: recipes.id,
        title: recipes.title,
        description: recipes.description,
        photo_key: recipes.photo_key,
        tags: recipes.tags,
        servings: recipes.servings,
        is_favorite: isFavExpr,
        user_id: recipes.user_id,
        visibility: recipes.visibility,
        created_at: recipes.created_at,
        updated_at: recipes.updated_at,
        notes_count: sql<number>`cast(count(${stickyNotes.id}) as int)`,
        variations_count: sql<number>`(select count(*)::int from ${recipeVariations} where ${recipeVariations.recipe_id} = ${recipes.id})`,
        first_variation_id: sql<number | null>`(select ${recipeVariations.id} from ${recipeVariations} where ${recipeVariations.recipe_id} = ${recipes.id} order by ${recipeVariations.sort_order}, ${recipeVariations.created_at}, ${recipeVariations.id} limit 1)`,
        // mobilní appka (plán 6.9): suroviny pro hledání, autor, doba, zástupná fotka
        ingredients: recipes.ingredients,
        owner_name: sql<string | null>`coalesce((select coalesce(${userTable.displayUsername}, ${userTable.username}, ${userTable.name}) from ${userTable} where ${userTable.id} = ${recipes.user_id}), ${recipes.author_name})`,
        // E1: moje nejnovější kopie tohoto receptu (originál v seznamu zůstává, jen označený)
        my_copy_id: sql<number | null>`(select cp.id from ${recipes} cp where cp.copied_from = ${recipes.id} and cp.user_id = ${session.user.id} and cp.deleted_at is null order by cp.created_at desc, cp.id desc limit 1)`,
        prep_minutes: recipes.prep_minutes,
        photo_placeholder: recipes.photo_placeholder,
      })
      .from(recipes)
      .leftJoin(stickyNotes, and(eq(recipes.id, stickyNotes.recipe_id), notesCondition(session.user.id)))
      .leftJoin(userFavorites, userFavJoinCondition)
      .where(whereClause)
      .groupBy(recipes.id, userFavorites.id)
      .orderBy(desc(isFavOrderExpr), desc(recipes.created_at));

    const cooking = await getCookingInfo(list.map((r) => r.id), session.user.id, new Date());
    return NextResponse.json(
      list.map((r) => ({ ...r, cooking: cooking.get(r.id) ?? { ...EMPTY_COOKING } }))
    );
  } catch (err) {
    console.error("GET /api/recipes error:", err);
    return NextResponse.json(
      { error: "Nepodařilo se načíst seznam receptů" },
      { status: 500 }
    );
  }
}

/** Transakce se má vrátit bez zápisu (recept už je, nebo došlo místo). */
class Zpet extends Error {}

async function receptZPokusu(db: Pick<typeof pool, "query">, userId: string, pokus: string): Promise<number | null> {
  const r = await db.query<{ id: number }>(
    `SELECT r.id FROM recipes r JOIN uploads u ON u.key = r.photo_key
     WHERE r.user_id = $1 AND u.user_id = $1 AND u.pokus = $2 AND r.deleted_at IS NULL LIMIT 1`,
    [userId, pokus]
  );
  return r.rows[0]?.id ?? null;
}

async function odpovedUzMam(id: number) {
  const [recept] = await db.select().from(recipes).where(eq(recipes.id, id));
  return NextResponse.json(recept, { status: 200 });
}

export async function POST(request: Request) {
  let photoKey: string | null = null;
  try {
    const { user } = await requireAuthorizedSession();

    const formData = await request.formData();
    const title = (formData.get("title") as string)?.trim();
    const description = (formData.get("description") as string)?.trim() || null;
    const postup = formData.get("instructions");
    const instructions = typeof postup === "string" ? postup.trim() : "";
    const rawIngredients = formData.get("ingredients");
    const photoFile = formData.get("photo") as File | null;
    const rawTags = formData.get("tags");
    const rawServings = formData.get("servings");
    const rawFavorite = formData.get("is_favorite");
    // D2 (PRODUKCE.md kap. 9): 'group' i 'public' (dnešní APK posílá vždy 'public') → skupina autora;
    // autor bez skupiny → soukromý. Chybějící pole → soukromý (jako dřív).
    // D5: s 'group' lze poslat i group_id (výběr ve formuláři, když je autor ve víc skupinách); musí to být autorova skupina.
    // Bez group_id výchozí skupina autora (poslední použitá, jinak Rodina, jinak nejstarší členství).
    const wantedVisibility = parseVisibilityInput(formData.get("visibility")) ?? "private";
    const wantedGroupId = parseGroupIdInput(formData.get("group_id"));
    if (wantedGroupId === undefined) {
      return NextResponse.json({ error: "Neplatná skupina" }, { status: 400 });
    }
    let groupId = await defaultGroupIdFor(user.id);
    if (wantedVisibility === "group" && wantedGroupId !== null) {
      if (!(await isGroupMember(wantedGroupId, user.id))) {
        return NextResponse.json({ error: "Do vybrané skupiny nepatříte" }, { status: 400 });
      }
      groupId = wantedGroupId;
    }
    const visibility = wantedVisibility === "group" && groupId !== null ? "group" : "private";

    // Opakované odeslání po ztracené odpovědi: recept z tohoto pokusu už je (200 místo 201, klient pak jen upraví).
    const pokus = parsePokus(formData.get("pokus"));
    const uz = pokus ? await receptZPokusu(pool, user.id, pokus) : null;
    if (uz) return odpovedUzMam(uz);

    if (!(await smiPsat(user.id))) {
      return NextResponse.json({ error: "Nové recepty jdou psát jen s předplatným." }, { status: 403 });
    }

    // Nový recept má nejvýš jednu fotku (`photo`); další přibývají přes /api/recipes/[id]/photos.
    if (formData.get("photos") !== null) {
      return NextResponse.json({ error: CHYBA_CIZI_FOTKA }, { status: 400 });
    }

    if (!title) {
      return NextResponse.json(
        { error: "Název receptu je povinný" },
        { status: 400 }
      );
    }

    if (title.length > 200) {
      return NextResponse.json(
        { error: "Název receptu může mít maximálně 200 znaků" },
        { status: 400 }
      );
    }

    if (!instructions) {
      return NextResponse.json(
        { error: "Postup přípravy je povinný" },
        { status: 400 }
      );
    }

    // Fotka je nepovinná (plán 6.11, RA4): bez ní se uloží zástupná a photo_placeholder = true.
    const hasPhoto = Boolean(photoFile && typeof photoFile.arrayBuffer === "function" && photoFile.size > 0);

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
      return NextResponse.json(
        { error: "Zadejte alespoň jednu ingredienci" },
        { status: 400 }
      );
    }

    let tags: string[] = [];
    if (typeof rawTags === "string") {
      try {
        const parsed = JSON.parse(rawTags);
        if (Array.isArray(parsed)) {
          tags = parsed.map((t) => String(t).trim()).filter(Boolean);
        } else {
          tags = rawTags.split(",").map((t) => t.trim()).filter(Boolean);
        }
      } catch {
        tags = rawTags.split(",").map((t) => t.trim()).filter(Boolean);
      }
    }
    // malá písmena, bez diakritiky, bez duplicit (aby „Oběd“ z appky bylo „obed“)
    tags = normalizeTags(tags);

    // D7 (kap. 5.2, 5.3): délky textů, kvóta receptů a limit 60 / h, u fotky místo a limit 30 / h.
    const chybaTextu = kontrolaTextuReceptu({ title, description, instructions, ingredients, tags });
    if (chybaTextu) return NextResponse.json({ error: chybaTextu }, { status: 400 });
    const zamitnuto = (await kontrolaNovehoReceptu(user.id)) ?? (hasPhoto ? await kontrolaFotky(user.id) : null);
    if (zamitnuto) return zamitnuto;
    const prep_minutes = parsePrepMinutes(formData.get("prep_minutes"));

    let servings = 4;
    if (rawServings !== null && rawServings !== undefined) {
      const parsedServings = parseInt(String(rawServings), 10);
      if (!isNaN(parsedServings) && parsedServings > 0) {
        servings = parsedServings;
      }
    }

    let stepIngredients;
    try {
      stepIngredients = overVazby(formData.get("step_ingredients"), parseInstructionSteps(instructions), ingredients);
    } catch {
      return NextResponse.json({ error: "Neplatné přiřazení surovin ke krokům" }, { status: 400 });
    }

    const is_favorite = rawFavorite === "true" || rawFavorite === "1";

    if (hasPhoto) {
      const buffer = Buffer.from(await photoFile!.arrayBuffer());
      try {
        photoKey = await processAndSavePhoto(buffer, { userId: user.id });
      } catch (photoErr) {
        const msg = photoErr instanceof Error ? photoErr.message : "";
        if (PHOTO_ERRORS.some((prefix) => msg.startsWith(prefix))) {
          return NextResponse.json({ error: msg }, { status: 400 });
        }
        throw photoErr;
      }
    } else {
      photoKey = await processAndSavePhoto(
        await placeholderPhoto(title, placeholderIndex(title), placeholderLabel(tags)),
        { userId: user.id, placeholder: true }
      );
    }

    // Zámek účtu: dvě odeslání téhož pokusu ani dvě nahrání se nepotkají, smazání účtu počká.
    const c = await pool.connect();
    let inserted: typeof recipes.$inferSelect | undefined;
    let mezitim: number | null = null;
    let plno = false;
    let conflict = false;
    try {
      await c.query("BEGIN");
      await zamkniUcet(c, user.id);
      const tx = drizzle(c);
      mezitim = pokus ? await receptZPokusu(c, user.id, pokus) : null;
      plno = !mezitim && hasPhoto && !(await vejdeSeDoKvoty(tx, user.id));
      if (mezitim || plno) throw new Zpet();
      conflict = !await confirmedSharing(c, user.id, { visibility, group_id: groupId, tags }, formData.get("confirmedGuests"));
      if (conflict) throw new Zpet();
      if (pokus) await c.query(`UPDATE uploads SET pokus = $2 WHERE key = $1`, [photoKey, pokus]);
      [inserted] = await tx
        .insert(recipes)
        .values({
        title,
        description,
        ingredients,
        instructions,
        step_ingredients: stepIngredients,
        photo_key: photoKey,
        tags,
        servings,
        is_favorite: false, // deprecated column, favorites live in user_favorites
        user_id: user.id,
        visibility,
        prep_minutes,
        photo_placeholder: !hasPhoto,
        // skupina autora (u soukromého „domovská“: kam recept půjde, když ho autor dá skupině); bez skupiny NULL
        group_id: groupId,
        })
        .returning();
      await c.query("COMMIT");
    } catch (err) {
      await c.query("ROLLBACK").catch(() => {});
      if (!(err instanceof Zpet)) throw err;
    } finally {
      c.release();
    }
    // úklid i odpověď berou spojení z fondu, proto až po uvolnění toho transakčního
    if (!inserted) {
      await uklidFotky([photoKey]);
      if (conflict) return NextResponse.json({ error: sharingConflict }, { status: 409 });
      return mezitim ? await odpovedUzMam(mezitim) : odpovedKvota(CHYBA_MISTO);
    }
    photoKey = null;

    if (visibility === "group" && groupId !== null) await rememberLastGroup(user.id, groupId);

    if (is_favorite) {
      await db
        .insert(userFavorites)
        .values({
          userId: user.id,
          recipeId: inserted.id,
        })
        .onConflictDoNothing();
    }

    return NextResponse.json({ ...inserted, is_favorite }, { status: 201 });
  } catch (err: unknown) {
    if (photoKey) await uklidFotky([photoKey]);
    const message = err instanceof Error ? err.message : "";
    if (message === "Unauthorized" || message.includes("Nejprve si musíte")) {
      return NextResponse.json({ error: message }, { status: 401 });
    }
    console.error("POST /api/recipes error:", err);
    return NextResponse.json(
      { error: "Při vytváření receptu došlo k interní chybě serveru." },
      { status: 500 }
    );
  }
}
