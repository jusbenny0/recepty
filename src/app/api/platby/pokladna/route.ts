import { NextResponse } from "next/server";
import { NO_STORE, jsonBody, notFound, requireApiUser, skupinaErrorResponse } from "@/lib/appka-api";
import { platbyRezim } from "@/lib/platby-config";
import { zacitPlatbu } from "@/lib/platby";

export async function POST(request: Request) {
  if (!platbyRezim()) return notFound("Stránka nebyla nalezena.");
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  try {
    const body = await jsonBody(request);
    const url = await zacitPlatbu(auth.user.id, Number(body.nabidkaId) || 0, body.souhlas === true);
    return NextResponse.json({ url }, { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "POST /api/platby/pokladna");
  }
}
