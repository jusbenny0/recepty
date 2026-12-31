import { canReadNotes } from "@/lib/recipe-access";
import { writeRecipePart } from "@/lib/recipe-photos";
import { NextResponse } from "next/server";
import { drizzle } from "drizzle-orm/node-postgres";
import { zeSnimku } from "@/lib/recipe-editors";
import { stickyNotes, PASTEL_COLORS, PastelColor } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { getSessionAccess, requireAuthorizedSession } from "@/lib/auth-access";
import { loadRecipeAccess, viewerFromUserId } from "@/lib/recipe-access";
import { KVOTY, odpovedKvota } from "@/lib/kvoty";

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
    const { session } = await getSessionAccess();
    if (!session?.user) {
      return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    }
    return await zeSnimku(async client => {
      const db = drizzle(client);
      const loaded = await loadRecipeAccess(recipeId, await viewerFromUserId(session.user.id, client), client);
      if (!loaded || !loaded.access.canView) {
        return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
      }

      if (!canReadNotes(loaded.access)) {
        return NextResponse.json({ error: "Nemáte přístup k poznámkám" }, { status: 403 });
      }

      const notes = await db
        .select()
        .from(stickyNotes)
        .where(eq(stickyNotes.recipe_id, recipeId))
        .orderBy(stickyNotes.sort_order, stickyNotes.id);

      return NextResponse.json(notes);
    });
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
    // Poznámky spravuje, kdo smí recept upravovat (vlastník, editor, admin)
    const loaded = await loadRecipeAccess(recipeId, currentUser);
    if (!loaded || !loaded.access.canView) {
      return NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
    }

    if (!loaded.access.canEdit) {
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

    // D7 (kap. 5.3): nejvýš 20 lístečků na recept, text lístečku nejvýš 2000 znaků.
    if (text.length > 2000) {
      return NextResponse.json({ error: "Lísteček může mít nejvýš 2000 znaků" }, { status: 400 });
    }
    return await writeRecipePart(recipeId, currentUser, async db => {
      const [pocet] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(stickyNotes)
        .where(eq(stickyNotes.recipe_id, recipeId));
      if ((pocet?.n ?? 0) >= KVOTY.listecku) {
        return odpovedKvota(`Recept může mít nejvýš ${KVOTY.listecku} lístečků.`);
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
    });
  } catch (err: unknown) {
    console.error("POST /api/recipes/[id]/notes error:", err);
    return NextResponse.json(
      { error: "Chyba při vytváření lístečku" },
      { status: 500 }
    );
  }
}
