import { NextResponse } from "next/server";
import { NO_STORE, requireApiUser, skupinaErrorResponse } from "@/lib/appka-api";
import { listCollections } from "@/lib/sekce";

export async function GET() {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json({ sekce: await listCollections(auth.user) }, { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "GET /api/sekce");
  }
}
