/**
 * Editoři receptu: GET seznam (vlastník, editoři, admin), POST přidat a DELETE odebrat (vlastník, admin).
 *   POST   { user_id } nebo { username }   → 200 { editors }
 *   DELETE ?user_id=… nebo { user_id }       → 200 { editors }
 */
import { NextResponse } from "next/server";
import { pool } from "@/db";
import { NO_STORE, apiError, badRequest, notFound, parseId, requireApiUser, serverError } from "@/lib/appka-api";
import { loadRecipeAccess } from "@/lib/recipe-access";
import { addEditor, listEditors, removeEditor } from "@/lib/recipe-editors";

const forbidden = (error: string) => apiError(403, "forbidden", error);

async function prepare(params: Promise<{ id: string }>) {
  const auth = await requireApiUser();
  if ("response" in auth) return { response: auth.response };
  const id = parseId((await params).id);
  if (id === null) return { response: badRequest("Neplatné ID receptu.") };
  const loaded = await loadRecipeAccess(id, auth.user);
  if (!loaded || !loaded.access.canView) return { response: notFound() };
  return { user: auth.user, id, ...loaded };
}

async function readUserId(request: Request): Promise<string | null> {
  const fromQuery = new URL(request.url).searchParams.get("user_id");
  if (fromQuery) return fromQuery.trim() || null;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return null;
  if (typeof body.user_id === "string" && body.user_id.trim()) return body.user_id.trim();
  if (typeof body.username === "string" && body.username.trim()) {
    const res = await pool.query(`SELECT id FROM "user" WHERE lower(username) = lower($1) LIMIT 1`, [body.username.trim()]);
    return res.rows[0]?.id ?? `__neznamy__`;
  }
  return null;
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const p = await prepare(params);
    if ("response" in p) return p.response;
    if (!p.access.canSeeEditors) return forbidden("Seznam editorů vidí jen vlastník a editoři.");
    return NextResponse.json(
      { editors: await listEditors(p.id), can_manage_editors: p.access.canManageEditors },
      { headers: NO_STORE }
    );
  } catch (err) {
    console.error("GET /api/recipes/[id]/editors error:", err);
    return serverError();
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const p = await prepare(params);
    if ("response" in p) return p.response;
    if (!p.access.canManageEditors) return forbidden("Editory může měnit jen vlastník receptu.");
    const userId = await readUserId(request);
    if (!userId) return badRequest("Chybí user_id.");
    const result = await addEditor(p.id, p.recipe.user_id, userId, p.user.id);
    if (result === "user_not_found") return apiError(404, "user_not_found", "Účet neexistuje.");
    if (result === "is_owner") return badRequest("Vlastník receptu je editorem automaticky.");
    return NextResponse.json({ editors: await listEditors(p.id) }, { headers: NO_STORE });
  } catch (err) {
    console.error("POST /api/recipes/[id]/editors error:", err);
    return serverError();
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const p = await prepare(params);
    if ("response" in p) return p.response;
    if (!p.access.canManageEditors) return forbidden("Editory může měnit jen vlastník receptu.");
    const userId = await readUserId(request);
    if (!userId) return badRequest("Chybí user_id.");
    await removeEditor(p.id, userId);
    return NextResponse.json({ editors: await listEditors(p.id) }, { headers: NO_STORE });
  } catch (err) {
    console.error("DELETE /api/recipes/[id]/editors error:", err);
    return serverError();
  }
}
