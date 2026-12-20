/**
 * D5 (docs/PRODUKCE.md kap. 4), jen pro členy (nečlen = 404 jako neexistující skupina):
 * GET    /api/skupiny/[id]            název, moje role, členové (bez e-mailů)
 * PATCH  /api/skupiny/[id] { name }   přejmenovat (vlastník, správce skupiny)
 * DELETE /api/skupiny/[id]            smazat (vlastník; recepty skupiny → soukromé u autorů; Rodinu ne)
 */
import { NextResponse } from "next/server";
import { NO_STORE, apiError, jsonBody, parseId, requireApiUser, skupinaErrorResponse } from "@/lib/appka-api";
import { deleteGroup, getGroupForMember, listMembers, renameGroup } from "@/lib/skupiny";

type Ctx = { params: Promise<{ id: string }> };
const badId = () => apiError(404, "not_found", "Skupina nebyla nalezena.");

export async function GET(_request: Request, { params }: Ctx) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = parseId((await params).id);
  if (id === null) return badId();
  try {
    const g = await getGroupForMember(id, auth.user.id);
    return NextResponse.json(
      { id: g.id, name: g.name, rodina: g.rodina, role: g.mojeRole, clenove: await listMembers(id) },
      { headers: NO_STORE }
    );
  } catch (err) {
    return skupinaErrorResponse(err, "GET /api/skupiny/[id]");
  }
}

export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = parseId((await params).id);
  if (id === null) return badId();
  try {
    const body = await jsonBody(request);
    const { name } = await renameGroup(id, auth.user.id, body.name);
    return NextResponse.json({ id, name }, { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "PATCH /api/skupiny/[id]");
  }
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = parseId((await params).id);
  if (id === null) return badId();
  try {
    const { soukromych } = await deleteGroup(id, auth.user.id);
    return NextResponse.json({ ok: true, soukromych }, { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "DELETE /api/skupiny/[id]");
  }
}
