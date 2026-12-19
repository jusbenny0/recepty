import { NextResponse } from "next/server";
import { pool } from "@/db";
import { NO_STORE, apiError, badRequest, notFound, parseId, requireApiUser, serverError } from "@/lib/appka-api";
import { createShare, getActiveShare, revokeShare, shareUrl } from "@/lib/shares";
import { qrSvg } from "@/lib/qr";

/**
 * Sdílecí odkaz receptu (plán 6.13, 5.8).
 * POST: přihlášený, který recept vidí; u soukromého jen vlastník nebo správce.
 * DELETE: ten, kdo odkaz vytvořil, vlastník receptu, správce. Nastaví revoked_at, nic nemaže.
 */
async function loadRecipe(id: number) {
  const res = await pool.query(`SELECT id, user_id, visibility FROM recipes WHERE id = $1`, [id]);
  return (res.rows[0] as { id: number; user_id: string | null; visibility: string } | undefined) ?? null;
}

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await params;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const { user } = auth;
  const id = parseId(rawId);
  if (id === null) return badRequest("Neplatné číslo receptu.");

  try {
    const recipe = await loadRecipe(id);
    const isOwner = recipe?.user_id === user.id;
    // cizí soukromý recept: 404 (u správce povoleno)
    if (!recipe || (recipe.visibility !== "public" && !isOwner && !user.isAdmin)) return notFound();
    const { token, created } = await createShare(id, user.id);
    const url = shareUrl(token);
    return NextResponse.json({ url, created, qr_svg: await qrSvg(url) }, { headers: NO_STORE });
  } catch (err) {
    console.error("POST /api/recipes/[id]/share error:", err);
    return serverError();
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await params;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const { user } = auth;
  const id = parseId(rawId);
  if (id === null) return badRequest("Neplatné číslo receptu.");

  try {
    const recipe = await loadRecipe(id);
    const isOwner = recipe?.user_id === user.id;
    if (!recipe || (recipe.visibility !== "public" && !isOwner && !user.isAdmin)) return notFound();
    const active = await getActiveShare(id);
    if (!active) return NextResponse.json({ ok: true }, { headers: NO_STORE }); // opakované volání
    if (!isOwner && !user.isAdmin && active.created_by !== user.id) {
      return apiError(403, "forbidden", "Odkaz může zrušit jen ten, kdo ho vytvořil, autor receptu nebo správce.");
    }
    await revokeShare(id);
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (err) {
    console.error("DELETE /api/recipes/[id]/share error:", err);
    return serverError();
  }
}
