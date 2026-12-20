/**
 * D5 (docs/PRODUKCE.md kap. 4):
 * PATCH  /api/skupiny/[id]/clenove/[userId] { role }  jen vlastník: 'admin' / 'member'; 'owner' = předání vlastnictví
 * DELETE /api/skupiny/[id]/clenove/[userId]           odejít (sám sebe) nebo odebrat (vlastník kohokoli, správce kromě vlastníka)
 * Recepty odcházejícího ve skupině → soukromé (zůstanou mu).
 */
import { NextResponse } from "next/server";
import { NO_STORE, apiError, jsonBody, parseId, requireApiUser, skupinaErrorResponse } from "@/lib/appka-api";
import { changeRole, leaveOrRemove } from "@/lib/skupiny";

type Ctx = { params: Promise<{ id: string; userId: string }> };

async function parse(params: Ctx["params"]) {
  const p = await params;
  const id = parseId(p.id);
  const userId = /^[A-Za-z0-9_-]{1,64}$/.test(p.userId) ? p.userId : null;
  return { id, userId };
}

export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const { id, userId } = await parse(params);
  if (id === null || userId === null) return apiError(404, "not_found", "Skupina nebo člen nebyli nalezeni.");
  try {
    const body = await jsonBody(request);
    const { role } = await changeRole(id, auth.user.id, userId, body.role);
    return NextResponse.json({ ok: true, role }, { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "PATCH /api/skupiny/[id]/clenove/[userId]");
  }
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const { id, userId } = await parse(params);
  if (id === null || userId === null) return apiError(404, "not_found", "Skupina nebo člen nebyli nalezeni.");
  try {
    const out = await leaveOrRemove(id, auth.user.id, userId);
    return NextResponse.json({ ok: true, ...out }, { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "DELETE /api/skupiny/[id]/clenove/[userId]");
  }
}
