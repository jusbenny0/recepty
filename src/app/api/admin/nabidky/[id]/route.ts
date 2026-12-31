import { NextResponse } from "next/server";
import { NO_STORE, jsonBody, notFound, parseId, requireApiUser, skupinaErrorResponse } from "@/lib/appka-api";
import { platbyRezim } from "@/lib/platby-config";
import { ulozitNabidku } from "@/lib/platby";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!platbyRezim()) return notFound("Stránka nebyla nalezena.");
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = parseId((await params).id);
  if (!auth.user.isAdmin || !id) return notFound("Nabídka nebyla nalezena.");
  try {
    return NextResponse.json({ id: await ulozitNabidku(await jsonBody(request), id) }, { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "PUT /api/admin/nabidky/[id]");
  }
}
