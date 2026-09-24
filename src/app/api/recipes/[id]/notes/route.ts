import { NextResponse } from "next/server";
import { db } from "@/db";
import { recipes, stickyNotes, PASTEL_COLORS, PastelColor, user as userTable } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { getSessionAccess, requireAuthorizedSession } from "@/lib/auth-access";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: rawId } = await params;
  const recipeId = parseInt(rawId, 10);

  if (isNaN(recipeId)) {
    return NextResponse.json({ error: "Neplatné ID receptu" }, { status: 400 });
  }

  try {
    const [recipe] = await db
      .select({ id: recipes.id, user_id: recipes.user_id, visibility: recipes.visibility })
      .from(recipes)
      .where(eq(recipes.id, recipeId));

    if (!recipe) {
      return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    }

    const { session } = await getSessionAccess();
    let isOwner = false;
    let isAdmin = false;

    if (session?.user) {
      const [u] = await db
        .select({ id: userTable.id, isAdmin: userTable.isAdmin })
        .from(userTable)
        .where(eq(userTable.id, session.user.id))
        .limit(1);

      if (u) {
        isAdmin = Boolean(u.isAdmin);
        isOwner = recipe.user_id === u.id;
      }
    }

    if (recipe.visibility === "private" && !isOwner && !isAdmin) {
      return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    }

    // Sticky notes: only owner and admin can view notes
    if (!isOwner && !isAdmin) {
      return NextResponse.json({ error: "Nemáte přístup k poznámkám" }, { status: 403 });
    }

    const notes = await db
      .select()
      .from(stickyNotes)
      .where(eq(stickyNotes.recipe_id, recipeId))
      .orderBy(stickyNotes.sort_order, stickyNotes.id);

    return NextResponse.json(notes);
  } catch (err) {
    console.error("GET /api/recipes/[id]/notes error:", err);
    return NextResponse.json(
      { error: "Chyba při načítání poznámek" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: rawId } = await params;
  const recipeId = parseInt(rawId, 10);

  if (isNaN(recipeId)) {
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
      .select({ id: recipes.id, user_id: recipes.user_id })
      .from(recipes)
      .where(eq(recipes.id, recipeId));

    if (!recipe) {
      return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    }

    // Only owner or admin may add sticky notes
    if (recipe.user_id !== currentUser.id && !currentUser.isAdmin) {
      return NextResponse.json(
        { error: "Nemáte oprávnění přidávat poznámky k tomuto receptu" },
        { status: 403 }
      );
    }

    let body: { text?: unknown; color?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Neplatný formát dat" },
        { status: 400 }
      );
    }
    const text = String(body.text || "").trim();
    const color = String(body.color || "yellow") as PastelColor;

    if (!text) {
      return NextResponse.json(
        { error: "Text lístečku je povinný" },
        { status: 400 }
      );
    }

    if (!PASTEL_COLORS.includes(color)) {
      return NextResponse.json(
        {
          error: `Neplatná barva. Povolené jsou: ${PASTEL_COLORS.join(", ")}`,
        },
        { status: 400 }
      );
    }

    // Get max sort_order for this recipe
    const [maxOrderResult] = await db
      .select({
        maxOrder: sql<number>`coalesce(max(${stickyNotes.sort_order}), -1)`,
      })
      .from(stickyNotes)
      .where(eq(stickyNotes.recipe_id, recipeId));

    const nextOrder = (maxOrderResult?.maxOrder ?? -1) + 1;

    const [inserted] = await db
      .insert(stickyNotes)
      .values({
        recipe_id: recipeId,
        color,
        text,
        sort_order: nextOrder,
      })
      .returning();

    return NextResponse.json(inserted, { status: 201 });
  } catch (err: unknown) {
    console.error("POST /api/recipes/[id]/notes error:", err);
    return NextResponse.json(
      { error: "Chyba při vytváření lístečku" },
      { status: 500 }
    );
  }
}
