import { NextResponse } from "next/server";
import { requireAuthorizedSession } from "@/lib/auth-access";
import { loadRecipeAccess } from "@/lib/recipe-access";
import { purgeFromTrash, restoreFromTrash } from "@/lib/trash";

/**
 * POST /api/kos/[id]   — „Obnovit“: vrátí recept z Koše.
 * DELETE /api/kos/[id] — „Smazat natrvalo“: smaže recept z Koše i s fotkami a vším navázaným.
 * Smí vlastník a admin. Recept, který v Koši není, a cizí recept v Koši: 404 (recept v Koši
 * pro ostatní neexistuje).
 */
async function resolve(rawId: string) {
  const id = Number.parseInt(rawId, 10);
  if (!Number.isInteger(id) || id <= 0) {
    return { response: NextResponse.json({ error: "Neplatné ID receptu" }, { status: 400 }) };
  }
  let user;
  try {
    user = (await requireAuthorizedSession()).user;
  } catch (authErr) {
    const msg = authErr instanceof Error ? authErr.message : "Unauthorized";
    return { response: NextResponse.json({ error: msg }, { status: 401 }) };
  }
  const loaded = await loadRecipeAccess(id, user);
  if (!loaded || !loaded.access.isDeleted || !loaded.access.canRestore) {
    return { response: NextResponse.json({ error: "Recept v Koši nebyl nalezen" }, { status: 404 }) };
  }
  return { id };
}

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const r = await resolve((await params).id);
    if ("response" in r) return r.response;
    if (!(await restoreFromTrash(r.id))) {
      return NextResponse.json({ error: "Recept v Koši nebyl nalezen" }, { status: 404 });
    }
    return NextResponse.json({ success: true, id: r.id, message: "Recept je zpátky mezi recepty" });
  } catch (err) {
    console.error("POST /api/kos/[id] error:", err);
    return NextResponse.json({ error: "Recept se nepodařilo obnovit" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const r = await resolve((await params).id);
    if ("response" in r) return r.response;
    if (!(await purgeFromTrash(r.id))) {
      return NextResponse.json({ error: "Recept v Koši nebyl nalezen" }, { status: 404 });
    }
    return NextResponse.json({ success: true, id: r.id, message: "Recept je smazaný natrvalo" });
  } catch (err) {
    console.error("DELETE /api/kos/[id] error:", err);
    return NextResponse.json({ error: "Recept se nepodařilo smazat" }, { status: 500 });
  }
}
