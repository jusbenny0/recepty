import { NextResponse } from "next/server";
import { NO_STORE, notFound, skupinaErrorResponse } from "@/lib/appka-api";
import { platbyRezim } from "@/lib/platby-config";
import { zpracovatWebhook } from "@/lib/platby";

export async function POST(request: Request) {
  if (!platbyRezim()) return notFound("Stránka nebyla nalezena.");
  try {
    // Podpis se ověřuje nad přesným tělem požadavku.
    await zpracovatWebhook(await request.text(), request.headers.get("stripe-signature"));
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (err) {
    // 500: brána doručení zopakuje.
    return skupinaErrorResponse(err, "POST /api/platby/webhook");
  }
}
