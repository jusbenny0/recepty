import { NextResponse } from "next/server";
import { NO_STORE, jsonBody, requireApiUser, skupinaErrorResponse } from "@/lib/appka-api";
import { createCollection, listCollections } from "@/lib/slozky";

export async function GET() {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json({ slozky: await listCollections(auth.user) }, { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "GET /api/slozky");
  }
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  try {
    const folder = await createCollection(auth.user, await jsonBody(request));
    return NextResponse.json(folder, { status: 201, headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "POST /api/slozky");
  }
}
