import { NextResponse } from "next/server";
import { NO_STORE, jsonBody, notFound, parseId, requireApiUser, skupinaErrorResponse } from "@/lib/appka-api";
import { changeGuest, collectionDetail, manageCollection, updateCollection } from "@/lib/sekce";
import { SkupinaChyba } from "@/lib/skupiny";

type Ctx = { params: Promise<{ id: string }> };
const missing = () => notFound("Sekce nebyla nalezena.");

export async function GET(_request: Request, { params }: Ctx) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = parseId((await params).id);
  if (!id) return missing();
  try {
    return NextResponse.json(await collectionDetail(auth.user, id), { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "GET /api/sekce/[id]");
  }
}

export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = parseId((await params).id);
  if (!id) return missing();
  try {
    const body = await jsonBody(request);
    await manageCollection(auth.user, id, async c => {
      if ("recipeId" in body || "name" in body) throw new SkupinaChyba(400, "bad_request", "Upravte štítek.");
      if (typeof body.userId === "string") return changeGuest(c, id, body.userId, body);
      return updateCollection(c, id, body);
    });
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "PATCH /api/sekce/[id]");
  }
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = parseId((await params).id);
  if (!id) return missing();
  try {
    await manageCollection(auth.user, id, c => c.query("DELETE FROM collections WHERE id = $1", [id]));
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (err) {
    if ((err as { constraint?: string }).constraint === "objednane_sekce_collection_id_fkey") {
      err = new SkupinaChyba(409, "conflict", "Sekce je součástí objednané nabídky, proto ji nelze smazat.");
    }
    return skupinaErrorResponse(err, "DELETE /api/sekce/[id]");
  }
}
