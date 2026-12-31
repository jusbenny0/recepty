import { NextResponse } from "next/server";
import { NO_STORE, apiError, requireApiUser, skupinaErrorResponse } from "@/lib/appka-api";
import { acceptCollectionInvite } from "@/lib/slozky";
import { LIMITY, povolit } from "@/lib/limit";

export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  if (!povolit(`prijeti:${auth.user.id}`, LIMITY.prijetiPozvanky)) {
    return apiError(429, "limit", "Příliš mnoho pokusů. Zkuste to prosím za hodinu.");
  }
  try {
    const result = await acceptCollectionInvite((await params).token, auth.user.id);
    return NextResponse.json(result, { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "POST /api/slozka-pozvanka/[token]/prijmout");
  }
}
