import { NextResponse } from "next/server";
import { db } from "@/db";
import { recipes, userFavorites } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { requireAuthorizedSession } from "@/lib/auth-access";
import { getRecipeAccess } from "@/lib/recipe-access";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: rawId } = await params;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) {
    return NextResponse.json({ error: "Neplatné ID receptu" }, { status: 400 });
  }

  let user;
  try {
    const authResult = await requireAuthorizedSession();
    user = authResult.user;
  } catch (authErr) {
    const msg = authErr instanceof Error ? authErr.message : "Unauthorized";
    return NextResponse.json({ error: msg }, { status: 401 });
  }

  try {
    const [recipe] = await db
      .select({
        id: recipes.id,
        user_id: recipes.user_id,
        visibility: recipes.visibility,
        group_id: recipes.group_id,
        deleted_at: recipes.deleted_at,
      })
      .from(recipes)
      .where(eq(recipes.id, id));

    if (!recipe) {
      return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    }

    // A user can only favorite recipes visible to them (own, edited, or group recipe of a member)
    if (!(await getRecipeAccess(recipe, user)).canView) {
      return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    }

    const [existing] = await db
      .select()
      .from(userFavorites)
      .where(and(eq(userFavorites.userId, user.id), eq(userFavorites.recipeId, id)));

    let shouldFavorite: boolean;
    try {
      const body = await request.json().catch(() => null);
      if (body && typeof body.is_favorite === "boolean") {
        shouldFavorite = body.is_favorite;
      } else if (body && typeof body.favorite === "boolean") {
        shouldFavorite = body.favorite;
      } else {
        shouldFavorite = !existing;
      }
    } catch {
      shouldFavorite = !existing;
    }

    if (shouldFavorite) {
      if (!existing) {
        await db
          .insert(userFavorites)
          .values({
            userId: user.id,
            recipeId: id,
          })
          .onConflictDoNothing();
      }
    } else {
      if (existing) {
        await db
          .delete(userFavorites)
          .where(and(eq(userFavorites.userId, user.id), eq(userFavorites.recipeId, id)));
      }
    }

    return NextResponse.json({
      is_favorite: shouldFavorite,
      isFavorite: shouldFavorite,
    });
  } catch (err) {
    console.error("POST /api/recipes/[id]/favorite error:", err);
    return NextResponse.json(
      { error: "Interní chyba serveru při ukládání oblíbených" },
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

  let user;
  try {
    const authResult = await requireAuthorizedSession();
    user = authResult.user;
  } catch (authErr) {
    const msg = authErr instanceof Error ? authErr.message : "Unauthorized";
    return NextResponse.json({ error: msg }, { status: 401 });
  }

  try {
    await db
      .delete(userFavorites)
      .where(and(eq(userFavorites.userId, user.id), eq(userFavorites.recipeId, id)));

    return NextResponse.json({
      is_favorite: false,
      isFavorite: false,
    });
  } catch (err) {
    console.error("DELETE /api/recipes/[id]/favorite error:", err);
    return NextResponse.json(
      { error: "Interní chyba serveru při odebírání z oblíbených" },
      { status: 500 }
    );
  }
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

  let user;
  try {
    const authResult = await requireAuthorizedSession();
    user = authResult.user;
  } catch (authErr) {
    const msg = authErr instanceof Error ? authErr.message : "Unauthorized";
    return NextResponse.json({ error: msg }, { status: 401 });
  }

  try {
    const [existing] = await db
      .select({ id: userFavorites.id })
      .from(userFavorites)
      .where(and(eq(userFavorites.userId, user.id), eq(userFavorites.recipeId, id)));

    const isFav = Boolean(existing);
    return NextResponse.json({
      is_favorite: isFav,
      isFavorite: isFav,
    });
  } catch (err) {
    console.error("GET /api/recipes/[id]/favorite error:", err);
    return NextResponse.json(
      { error: "Interní chyba serveru při načítání oblíbených" },
      { status: 500 }
    );
  }
}
