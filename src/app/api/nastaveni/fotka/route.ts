import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { userSettings } from "@/db/schema";
import { badRequest, NO_STORE, notFound, requireApiUser, serverError } from "@/lib/appka-api";
import { CHYBA_MISTO, kontrolaFotky, odpovedKvota, vejdeSeDoKvoty } from "@/lib/kvoty";
import { MAX_PHOTO_SIZE_BYTES, processPhoto } from "@/lib/photos";

export async function GET() {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const [row] = await db.select({ photo: userSettings.profilePhoto }).from(userSettings)
    .where(eq(userSettings.userId, auth.user.id));
  if (!row?.photo) return notFound("Fotka nebyla nalezena.");
  return new Response(new Uint8Array(row.photo), { headers: {
    ...NO_STORE, "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff",
  } });
}

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const userId = auth.user.id;
  const limit = await kontrolaFotky(userId, [], 0);
  if (limit) return limit;
  const velka = () => odpovedKvota("Vyberte fotku do 10 MB.");
  if (Number(request.headers.get("content-length")) > MAX_PHOTO_SIZE_BYTES) return velka();
  let profilePhoto: Buffer;
  try {
    const reader = request.body?.getReader();
    if (!reader) return badRequest("Vyberte fotku.");
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_PHOTO_SIZE_BYTES) {
        await reader.cancel();
        return velka();
      }
      chunks.push(value);
    }
    profilePhoto = await processPhoto(Buffer.concat(chunks));
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message.startsWith("Soubor přesahuje maximální povolenou velikost")) return velka();
    return badRequest("Fotku nelze přečíst. Zkuste jiný obrázek.");
  }
  try {
    return await db.transaction(async tx => {
      await tx.execute(sql`SELECT id FROM "user" WHERE id = ${userId} FOR UPDATE`);
      if (!await vejdeSeDoKvoty(tx, userId, [], profilePhoto.length)) return odpovedKvota(CHYBA_MISTO);
      const set = { profilePhoto, photoVersion: randomUUID(), skipGooglePhoto: true };
      await tx.insert(userSettings).values({ userId, ...set }).onConflictDoUpdate({ target: userSettings.userId, set });
      return Response.json({ ok: true }, { headers: NO_STORE });
    });
  } catch {
    return serverError();
  }
}

export async function DELETE() {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  await db.insert(userSettings)
    .values({ userId: auth.user.id, profilePhoto: null, photoVersion: null, skipGooglePhoto: true })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: { profilePhoto: null, photoVersion: null, skipGooglePhoto: true },
    });
  return Response.json({ ok: true }, { headers: NO_STORE });
}
