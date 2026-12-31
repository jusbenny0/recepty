import { NextResponse } from "next/server";
import { NO_STORE, apiError, notFound, parseId, requireApiUser, skupinaErrorResponse } from "@/lib/appka-api";
import { createCollectionInvite, manageCollection } from "@/lib/sekce";
import { resolveAuthBaseUrl } from "@/lib/auth-origins";
import { LIMITY, povolit, zbyva } from "@/lib/limit";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Ctx) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = parseId((await params).id);
  if (!id) return notFound("Sekce nebyla nalezena.");
  const key = `pozvanka:${auth.user.id}`;
  if (!zbyva(key, LIMITY.pozvanka)) return apiError(429, "limit", "Další pozvánku můžete vytvořit zítra.");
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return apiError(400, "bad_request", "Pozvánka vyžaduje platný objekt JSON.");
    }
    const inv = await manageCollection(auth.user, id, c => createCollectionInvite(c, id, auth.user.id, body));
    povolit(key, LIMITY.pozvanka);
    const odkaz = `${resolveAuthBaseUrl()}/sekce-pozvanka/${inv.token}`;
    return NextResponse.json({ id: inv.id, odkaz }, { status: 201, headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "POST /api/sekce/[id]/pozvanky");
  }
}

export async function DELETE(request: Request, { params }: Ctx) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = parseId((await params).id);
  const inviteId = parseId(new URL(request.url).searchParams.get("id"));
  if (!id || !inviteId) return notFound("Pozvánka nebyla nalezena.");
  try {
    const res = await manageCollection(auth.user, id, c => c.query(
      "UPDATE collection_invites SET revoked_at = coalesce(revoked_at, now()) WHERE collection_id = $1 AND id = $2",
      [id, inviteId]));
    if (!res.rowCount) return notFound("Pozvánka nebyla nalezena.");
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "DELETE /api/sekce/[id]/pozvanky");
  }
}
