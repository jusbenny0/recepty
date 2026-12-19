import { NextResponse } from "next/server";
import { NO_STORE, badRequest, apiError, parseId, requireApiUser, serverError } from "@/lib/appka-api";
import { EMPTY_COOKING, deleteDecision, getCookingInfo } from "@/lib/cooking";

/**
 * DELETE /api/decisions/[id] — „Vrátit“ a „Odebrat“ v historii (plán 6.5).
 * Smaže jeden vlastní záznam; `unfavorite=1` zároveň odebere recept z oblíbených.
 * Cizí i neexistující záznam → 404 (stejná odpověď).
 */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await params;
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const id = parseId(rawId);
  if (id === null) return badRequest("Neplatné číslo záznamu.");
  const unfavorite = new URL(request.url).searchParams.get("unfavorite") === "1";

  try {
    const res = await deleteDecision(user.id, id, { unfavorite });
    if (!res) return apiError(404, "not_found", "Záznam nebyl nalezen.");
    const cooking = (await getCookingInfo([res.recipe_id], user.id, new Date())).get(res.recipe_id) ?? { ...EMPTY_COOKING };
    return NextResponse.json({ ok: true, recipe_id: res.recipe_id, cooking }, { headers: NO_STORE });
  } catch (err) {
    console.error("DELETE /api/decisions/[id] error:", err);
    return serverError();
  }
}
