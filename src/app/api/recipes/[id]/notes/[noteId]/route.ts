import { writeRecipePart } from "@/lib/recipe-photos";
import { NextResponse } from "next/server";
import { stickyNotes, PASTEL_COLORS, PastelColor } from "@/db/schema";
import { eq, and, lt, gt, desc, asc } from "drizzle-orm";
import { requireAuthorizedSession } from "@/lib/auth-access";
import { loadRecipeAccess } from "@/lib/recipe-access";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; noteId: string }> }
) {
  const { id: rawRecipeId, noteId: rawNoteId } = await params;
  const recipeId = parseInt(rawRecipeId, 10);
  const noteId = parseInt(rawNoteId, 10);

  if (isNaN(recipeId) || isNaN(noteId)) {
    return NextResponse.json({ error: "Neplatné ID" }, { status: 400 });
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
        { error: "Nemáte oprávnění upravovat poznámky k tomuto receptu" },
        { status: 403 }
      );
    }

    let body: { action?: unknown; text?: unknown; color?: unknown; sort_order?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Neplatný formát dat" }, { status: 400 });
    }
    return await writeRecipePart(recipeId, currentUser, async db => {
      const [existingNote] = await db
        .select()
        .from(stickyNotes)
        .where(and(eq(stickyNotes.id, noteId), eq(stickyNotes.recipe_id, recipeId)));

      if (!existingNote) {
        return NextResponse.json(
          { error: "Lísteček nebyl nalezen pro tento recept" },
          { status: 404 }
        );
      }

      const action = body.action; // 'move_up' | 'move_down'

      if (action === "move_up") {
        const [prevNote] = await db
          .select()
          .from(stickyNotes)
          .where(
            and(
              eq(stickyNotes.recipe_id, recipeId),
              lt(stickyNotes.sort_order, existingNote.sort_order)
            )
          )
          .orderBy(desc(stickyNotes.sort_order), desc(stickyNotes.id))
          .limit(1);

        if (prevNote) {
          {
            await db
              .update(stickyNotes)
              .set({ sort_order: prevNote.sort_order })
              .where(eq(stickyNotes.id, existingNote.id));

            await db
              .update(stickyNotes)
              .set({ sort_order: existingNote.sort_order })
              .where(eq(stickyNotes.id, prevNote.id));
          }
        }

        const [refreshed] = await db
          .select()
          .from(stickyNotes)
          .where(eq(stickyNotes.id, noteId));

        return NextResponse.json(refreshed);
      }

      if (action === "move_down") {
        const [nextNote] = await db
          .select()
          .from(stickyNotes)
          .where(
            and(
              eq(stickyNotes.recipe_id, recipeId),
              gt(stickyNotes.sort_order, existingNote.sort_order)
            )
          )
          .orderBy(asc(stickyNotes.sort_order), asc(stickyNotes.id))
          .limit(1);

        if (nextNote) {
          {
            await db
              .update(stickyNotes)
              .set({ sort_order: nextNote.sort_order })
              .where(eq(stickyNotes.id, existingNote.id));

            await db
              .update(stickyNotes)
              .set({ sort_order: existingNote.sort_order })
              .where(eq(stickyNotes.id, nextNote.id));
          }
        }

        const [refreshed] = await db
          .select()
          .from(stickyNotes)
          .where(eq(stickyNotes.id, noteId));

        return NextResponse.json(refreshed);
      }

      // Normal edit (text and/or color)
      const updateData: Partial<typeof stickyNotes.$inferInsert> = {};

      if (body.text !== undefined) {
        const text = String(body.text).trim();
        if (!text) {
          return NextResponse.json(
            { error: "Text lístečku nemůže být prázdný" },
            { status: 400 }
          );
        }
        if (text.length > 2000) return NextResponse.json({ error: "Lísteček může mít nejvýš 2000 znaků" }, { status: 400 });
        updateData.text = text;
      }

      if (body.color !== undefined) {
        const color = String(body.color) as PastelColor;
        if (!PASTEL_COLORS.includes(color)) {
          return NextResponse.json(
            {
              error: `Neplatná barva. Povolené jsou: ${PASTEL_COLORS.join(", ")}`,
            },
            { status: 400 }
          );
        }
        updateData.color = color;
      }

      if (typeof body.sort_order === "number") {
        updateData.sort_order = body.sort_order;
      }

      const [updated] = await db
        .update(stickyNotes)
        .set(updateData)
        .where(eq(stickyNotes.id, noteId))
        .returning();

      return NextResponse.json(updated);
    });
  } catch (err: unknown) {
    console.error("PATCH /api/recipes/[id]/notes/[noteId] error:", err);
    return NextResponse.json(
      { error: "Chyba při úpravě lístečku" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; noteId: string }> }
) {
  const { id: rawRecipeId, noteId: rawNoteId } = await params;
  const recipeId = parseInt(rawRecipeId, 10);
  const noteId = parseInt(rawNoteId, 10);

  if (isNaN(recipeId) || isNaN(noteId)) {
    return NextResponse.json({ error: "Neplatné ID" }, { status: 400 });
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
        { error: "Nemáte oprávnění mazat poznámky k tomuto receptu" },
        { status: 403 }
      );
    }

    return await writeRecipePart(recipeId, currentUser, async db => {
      const [existingNote] = await db
        .select({ id: stickyNotes.id })
        .from(stickyNotes)
        .where(and(eq(stickyNotes.id, noteId), eq(stickyNotes.recipe_id, recipeId)));

      if (!existingNote) {
        return NextResponse.json(
          { error: "Lísteček nebyl nalezen pro tento recept" },
          { status: 404 }
        );
      }

      await db.delete(stickyNotes).where(eq(stickyNotes.id, noteId));

      return NextResponse.json({
        success: true,
        message: "Lísteček byl smazán",
      });
    });
  } catch (err) {
    console.error("DELETE /api/recipes/[id]/notes/[noteId] error:", err);
    return NextResponse.json(
      { error: "Nepodařilo se smazat lísteček" },
      { status: 500 }
    );
  }
}
