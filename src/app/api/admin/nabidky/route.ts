import { NextResponse } from "next/server";
import { NO_STORE, jsonBody, notFound, requireApiUser, skupinaErrorResponse } from "@/lib/appka-api";
import { platbyRezim } from "@/lib/platby-config";
import { ulozitNabidku } from "@/lib/platby";

export async function POST(request: Request) {
  if (!platbyRezim()) return notFound("Stránka nebyla nalezena.");
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  if (!auth.user.isAdmin) return notFound("Stránka nebyla nalezena.");
  try {
    return NextResponse.json({ id: await ulozitNabidku(await jsonBody(request)) }, { status: 201, headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "POST /api/admin/nabidky");
  }
}
