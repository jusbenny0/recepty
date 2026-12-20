/** DELETE /api/skupiny/[id]/pozvanky/[inviteId] (D5): zrušit pozvánku (vlastník, správce skupiny). Pozvánka musí patřit skupině. */
import { NextResponse } from "next/server";
import { NO_STORE, apiError, parseId, requireApiUser, skupinaErrorResponse } from "@/lib/appka-api";
import { revokeInvite } from "@/lib/skupiny";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string; inviteId: string }> }) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const p = await params;
  const id = parseId(p.id);
  const inviteId = parseId(p.inviteId);
  if (id === null || inviteId === null) return apiError(404, "not_found", "Pozvánka nebyla nalezena.");
  try {
    await revokeInvite(id, auth.user.id, inviteId);
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "DELETE /api/skupiny/[id]/pozvanky/[inviteId]");
  }
}
