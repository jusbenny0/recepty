import { NextResponse } from "next/server";
import { requireAuthorizedSession } from "@/lib/auth-access";
import { loadRecipeAccess } from "@/lib/recipe-access";
import { deletePhotoFile, processAndSavePhoto } from "@/lib/photos";
import { CHYBA_MISTO, kontrolaFotky, odpovedKvota } from "@/lib/kvoty";
import { pool } from "@/db";
import { uklidFotky } from "@/lib/trash";
import { PHOTO_ERRORS } from "@/lib/recipe-input";
import { MAX_FOTEK } from "@/lib/photo-utils";
import { addPhoto, CHYBA_CIZI_FOTKA, CHYBA_PLNO, fotkaZPokusu, listPhotos, parsePokus } from "@/lib/recipe-photos";

const nenalezen = () => NextResponse.json({ error: "Recept nebyl nalezen" }, { status: 404 });
const plno = () => NextResponse.json({ error: CHYBA_PLNO }, { status: 400 });

/**
 * Přidá jednu fotku (multipart pole `photo`). Po jedné, aby chyba jedné nezahodila ostatní
 * a požadavek nepřerostl limit těla. Pořadí a odebrání řeší PATCH /api/recipes/[id].
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const recipeId = Number.parseInt((await params).id, 10);
  if (!Number.isInteger(recipeId)) return NextResponse.json({ error: "Neplatné ID receptu" }, { status: 400 });

  let user;
  try {
    ({ user } = await requireAuthorizedSession());
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Unauthorized" }, { status: 401 });
  }

  const zakazano = () => NextResponse.json({ error: "Nemáte oprávnění upravovat tento recept" }, { status: 403 });
  const cizi = () => NextResponse.json({ error: CHYBA_CIZI_FOTKA }, { status: 400 });
  const hotovo = async (key: string) => NextResponse.json({ photo_key: key, photos: await listPhotos(recipeId) }, { status: 201 });

  let photoKey: string | null = null;
  try {
    const loaded = await loadRecipeAccess(recipeId, user);
    if (!loaded || !loaded.access.canView) return nenalezen();
    if (!loaded.access.canEdit) return zakazano();

    const form = await request.formData().catch(() => null);
    const pokus = parsePokus(form?.get("pokus"));
    const uz = pokus ? await fotkaZPokusu(pool, user.id, recipeId, pokus) : null;
    if (uz) return hotovo(uz);
    const replace = (form?.get("replace") as string | null) || null;
    const mam = await listPhotos(recipeId);
    if (replace && !mam.some((f) => f.photo_key === replace)) return cizi();
    if (!replace && mam.length >= MAX_FOTEK) return plno();

    const photo = form?.get("photo");
    if (!(photo instanceof File) || photo.size === 0) return NextResponse.json({ error: "Chybí fotka" }, { status: 400 });

    const zamitnuto = await kontrolaFotky(user.id, replace ? [replace] : []);
    if (zamitnuto) return zamitnuto;
    photoKey = await processAndSavePhoto(Buffer.from(await photo.arrayBuffer()), { userId: user.id });

    const vysledek = await addPhoto(recipeId, user, photoKey, { replace, pokus });
    if (typeof vysledek !== "object" || vysledek === null) {
      await deletePhotoFile(photoKey);
      if (vysledek === "full") return plno();
      if (vysledek === "cizi") return cizi();
      if (vysledek === "misto") return odpovedKvota(CHYBA_MISTO);
      return vysledek === "zakazano" ? zakazano() : nenalezen();
    }
    if (vysledek.key !== photoKey) await deletePhotoFile(photoKey);
    photoKey = null;
    return hotovo(vysledek.key);
  } catch (err) {
    // smazat jen soubor, na který nic neodkazuje: zápis do DB už mohl proběhnout
    if (photoKey) await uklidFotky([photoKey]);
    const message = err instanceof Error ? err.message : "";
    if (PHOTO_ERRORS.some((prefix) => message.startsWith(prefix))) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    console.error("POST /api/recipes/[id]/photos error:", err);
    return NextResponse.json({ error: "Fotku se nepodařilo uložit" }, { status: 500 });
  }
}
