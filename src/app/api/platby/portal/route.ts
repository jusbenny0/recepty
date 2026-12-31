import { NextResponse } from "next/server";
import { NO_STORE, notFound, requireApiUser, skupinaErrorResponse } from "@/lib/appka-api";
import { platbyRezim } from "@/lib/platby-config";
import { otevritPortal } from "@/lib/platby";

export async function POST() {
  if (!platbyRezim()) return notFound("Stránka nebyla nalezena.");
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json({ url: await otevritPortal(auth.user.id) }, { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "POST /api/platby/portal");
  }
}
