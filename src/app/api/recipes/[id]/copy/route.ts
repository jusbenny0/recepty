/**
 * POST /api/recipes/[id]/copy: uloží kopii receptu pro přihlášený účet
 * (vlastník = on, soukromá, copied_from = originál, fotky jako nové soubory).
 *   201 { id, url }; recept, který účet nevidí: 404; cizí soukromý recept (editor): 403.
 */
import { NextResponse } from "next/server";
import { NO_STORE, badRequest, notFound, parseId, requireApiUser, serverError } from "@/lib/appka-api";
import { copyRecipe } from "@/lib/recipe-editors";
import { CHYBA_MISTO, kontrolaNovehoReceptu, odpovedKvota, smiDalsiFotku } from "@/lib/kvoty";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = parseId((await params).id);
  if (id === null) return badRequest("Neplatné ID receptu.");
  try {
    // D7 (kap. 5.2, 5.3): kopie je nový recept (kvóta a limit 60 / h) a kopíruje soubory fotek (místo).
    const zamitnuto = await kontrolaNovehoReceptu(auth.user.id);
    if (zamitnuto) return zamitnuto;
    if (!(await smiDalsiFotku(auth.user.id))) {
      return odpovedKvota(CHYBA_MISTO);
    }
    const copy = await copyRecipe(id, auth.user);
    if (!copy) return notFound();
    if (copy === "quota") return odpovedKvota(CHYBA_MISTO);
    if (copy === "forbidden") {
      return NextResponse.json(
        { error: "Soukromý recept může zkopírovat jen jeho vlastník." },
        { status: 403, headers: NO_STORE },
      );
    }
    return NextResponse.json({ id: copy.id, url: `/recepty/${copy.id}` }, { status: 201, headers: NO_STORE });
  } catch (err) {
    console.error("POST /api/recipes/[id]/copy error:", err);
    return serverError("Kopii se nepodařilo uložit.");
  }
}
