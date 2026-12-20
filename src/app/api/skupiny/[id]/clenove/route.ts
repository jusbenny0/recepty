/** GET /api/skupiny/[id]/clenove (D5): členové skupiny (id, jméno pro zobrazení, role), bez e-mailů. Jen pro členy. */
import { NextResponse } from "next/server";
import { NO_STORE, apiError, parseId, requireApiUser, skupinaErrorResponse } from "@/lib/appka-api";
import { getGroupForMember, listMembers } from "@/lib/skupiny";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = parseId((await params).id);
  if (id === null) return apiError(404, "not_found", "Skupina nebyla nalezena.");
  try {
    await getGroupForMember(id, auth.user.id);
    return NextResponse.json({ clenove: await listMembers(id) }, { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "GET /api/skupiny/[id]/clenove");
  }
}
