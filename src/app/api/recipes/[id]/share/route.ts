import { NextResponse } from "next/server";
import { NO_STORE, apiError, badRequest, notFound, parseId, requireApiUser, serverError } from "@/lib/appka-api";
import { createShare, getActiveShare, revokeShare, shareUrl } from "@/lib/shares";
import { qrSvg } from "@/lib/qr";
import { loadRecipeAccess } from "@/lib/recipe-access";

/**
 * Sdílecí odkaz receptu (plán 6.13, 5.8).
 * POST: vlastník a správce; u skupinového receptu i člen skupiny (access.canShare, D2). Editor soukromého receptu ne:
 * odkaz by měnil viditelnost.
 * DELETE: ten, kdo odkaz vytvořil, vlastník receptu, správce. Nastaví revoked_at, nic nemaže.
 */

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await params;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const { user } = auth;
  const id = parseId(rawId);
  if (id === null) return badRequest("Neplatné číslo receptu.");

  try {
    const loaded = await loadRecipeAccess(id, user);
    // cizí soukromý recept: 404 (u správce povoleno)
    if (!loaded || !loaded.access.canView) return notFound();
    if (!loaded.access.canShare) {
      return apiError(403, "forbidden", "Soukromý recept může sdílet jen jeho vlastník.");
    }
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
    const loaded = await loadRecipeAccess(id, user);
    if (!loaded || !loaded.access.canView) return notFound();
    if (loaded.access.viaCollectionOnly) return apiError(403, "forbidden", "Odkaz nemůžete zrušit.");
    const isOwner = loaded.access.isOwner;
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
