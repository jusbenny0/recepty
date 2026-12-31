import { NextResponse } from "next/server";
import { db, pool } from "@/db";
import { userFavorites } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { requireAuthorizedSession } from "@/lib/auth-access";
import { loadRecipeAccess, visibleRecipeSql } from "@/lib/recipe-access";

async function setFavorite(id: number, user: { id: string; isAdmin?: boolean }, wanted: boolean | null) {
  const result = await pool.query(`WITH visible AS (
    SELECT r.id FROM recipes r WHERE r.id=$1 AND (${visibleRecipeSql("r","$2")}
      OR ($3::boolean AND r.deleted_at IS NULL))
  ), choice AS (
    SELECT id, coalesce($4::boolean, NOT EXISTS (
      SELECT 1 FROM user_favorites WHERE user_id=$2 AND recipe_id=$1)) AS wanted FROM visible
  ), added AS (
    INSERT INTO user_favorites(user_id,recipe_id) SELECT $2,id FROM choice WHERE wanted ON CONFLICT DO NOTHING
  ), removed AS (
    DELETE FROM user_favorites f USING choice c WHERE f.recipe_id=c.id AND f.user_id=$2 AND NOT c.wanted
  ) SELECT wanted FROM choice`, [id,user.id,!!user.isAdmin,wanted]);
  if (!result.rowCount) return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
  const value = result.rows[0].wanted;
  return NextResponse.json({ is_favorite: value, isFavorite: value });
}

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
    const body = await request.json().catch(() => null);
    const wanted = typeof body?.is_favorite === "boolean" ? body.is_favorite
      : typeof body?.favorite === "boolean" ? body.favorite : null;
    return await setFavorite(id,user,wanted);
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
    return await setFavorite(id,user,false);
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
    if (!(await loadRecipeAccess(id, user))?.access.canView) {
      return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    }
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
