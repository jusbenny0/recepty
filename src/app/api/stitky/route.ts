import { NextResponse } from "next/server";
import { NO_STORE, jsonBody, requireApiUser, skupinaErrorResponse } from "@/lib/appka-api";
import { changeTag, listTags } from "@/lib/stitky";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json(await listTags(auth.user, new URL(request.url).searchParams.get("owner") ?? undefined), { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "GET /api/stitky");
  }
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json(await changeTag(auth.user, await jsonBody(request)), { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "POST /api/stitky");
  }
}
