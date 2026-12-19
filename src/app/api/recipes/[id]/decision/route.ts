import { NextResponse } from "next/server";
import { DECISION_KINDS, type DecisionKind } from "@/db/schema";
import { NO_STORE, badRequest, notFound, parseId, requireApiUser, serverError } from "@/lib/appka-api";
import { EMPTY_COOKING, getCookingInfo, recordDecision } from "@/lib/cooking";

/**
 * POST /api/recipes/[id]/decision — „Vařím“, „Jiný recept“, „Líbí se“ / „Nelíbí se“ (plán 6.5).
 * Tělo JSON { "decision": "cook" | "skip" | "like" | "nope" }.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await params;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const id = parseId(rawId);
  if (id === null) return badRequest("Neplatné číslo receptu.");

  const body = await request.json().catch(() => null);
  const decision = body && typeof body === "object" ? (body as { decision?: unknown }).decision : undefined;
  if (typeof decision !== "string" || !(DECISION_KINDS as readonly string[]).includes(decision)) {
    return badRequest("Neplatné rozhodnutí.");
  }

  try {
    const now = new Date();
    const res = await recordDecision(user.id, id, decision as DecisionKind, now);
    if (res.kind === "not_found") return notFound();
    const cooking = (await getCookingInfo([id], user.id, now)).get(id) ?? { ...EMPTY_COOKING };
    return NextResponse.json(
      { id: res.id, decision: res.decision, created: res.created, favorite_added: res.favorite_added, cooking },
      { headers: NO_STORE }
    );
  } catch (err) {
    console.error("POST /api/recipes/[id]/decision error:", err);
    return serverError();
  }
}
