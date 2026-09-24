import { NextResponse } from "next/server";
import { db } from "@/db";
import { recipes, recipeVariations, stickyNotes, userFavorites, Ingredient } from "@/db/schema";
import { eq, sql, desc, and, or, ilike } from "drizzle-orm";
import { processAndSavePhoto, deletePhotoFile } from "@/lib/photos";
import { parseIngredientsText } from "@/lib/ingredients";
import { getSessionAccess, requireAuthorizedSession } from "@/lib/auth-access";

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

    // Visibility filter: authenticated sees own + public
    conditions.push(
      or(eq(recipes.visibility, "public"), eq(recipes.user_id, session.user.id))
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
      })
      .from(recipes)
      .leftJoin(stickyNotes, eq(recipes.id, stickyNotes.recipe_id))
      .leftJoin(userFavorites, userFavJoinCondition)
      .where(whereClause)
      .groupBy(recipes.id, userFavorites.id)
      .orderBy(desc(isFavOrderExpr), desc(recipes.created_at));

    return NextResponse.json(list);
  } catch (err) {
    console.error("GET /api/recipes error:", err);
    return NextResponse.json(
      { error: "Nepodařilo se načíst seznam receptů" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let photoKey: string | null = null;
  try {
    const { user } = await requireAuthorizedSession();

    const formData = await request.formData();
    const title = (formData.get("title") as string)?.trim();
    const description = (formData.get("description") as string)?.trim() || null;
    const instructions = (formData.get("instructions") as string)?.trim();
    const rawIngredients = formData.get("ingredients");
    const photoFile = formData.get("photo") as File | null;
    const rawTags = formData.get("tags");
    const rawServings = formData.get("servings");
    const rawFavorite = formData.get("is_favorite");
    const rawVisibility = (formData.get("visibility") as string)?.trim();
    const visibility = rawVisibility === "public" ? "public" : "private";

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

    if (!photoFile || typeof photoFile.arrayBuffer !== "function" || photoFile.size === 0) {
      return NextResponse.json(
        { error: "Fotka receptu je povinná" },
        { status: 400 }
      );
    }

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

    if (ingredients.length === 0) {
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

    let servings = 4;
    if (rawServings !== null && rawServings !== undefined) {
      const parsedServings = parseInt(String(rawServings), 10);
      if (!isNaN(parsedServings) && parsedServings > 0) {
        servings = parsedServings;
      }
    }

    const is_favorite = rawFavorite === "true" || rawFavorite === "1";

    const arrayBuffer = await photoFile.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    photoKey = await processAndSavePhoto(buffer);

    const [inserted] = await db
      .insert(recipes)
      .values({
        title,
        description,
        ingredients,
        instructions,
        photo_key: photoKey,
        tags,
        servings,
        is_favorite: false, // deprecated column, favorites live in user_favorites
        user_id: user.id,
        visibility,
      })
      .returning();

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
    if (photoKey) {
      await deletePhotoFile(photoKey);
    }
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
