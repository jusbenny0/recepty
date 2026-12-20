/**
 * D5 (docs/PRODUKCE.md kap. 4):
 * GET  /api/skupiny            moje skupiny s rolí a počtem členů
 * POST /api/skupiny { name }   nová skupina, já = vlastník (nejvýš 10 vlastněných skupin na účet)
 */
import { NextResponse } from "next/server";
import { NO_STORE, jsonBody, requireApiUser, skupinaErrorResponse } from "@/lib/appka-api";
import { createGroup, listMyGroups } from "@/lib/skupiny";

export async function GET() {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json({ skupiny: await listMyGroups(auth.user.id) }, { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "GET /api/skupiny");
  }
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  try {
    const body = await jsonBody(request);
    const g = await createGroup(auth.user.id, body.name);
    return NextResponse.json({ id: g.id, name: g.name, role: "owner" }, { status: 201, headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "POST /api/skupiny");
  }
}
