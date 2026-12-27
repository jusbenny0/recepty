/**
 * Koš: odstraněné recepty (recipes.deleted_at). Jediné místo, které čte recepty s deleted_at.
 * Všude jinde recept v Koši neexistuje (visibleRecipeSql / computeRecipeAccess v recipe-access.ts).
 *
 * - „Odstranit“ (vlastník a admin) nastaví deleted_at; recept jde TRASH_DAYS dní obnovit.
 * - „Smazat natrvalo“ jen z Koše: smaže řádek (kaskáda v DB smaže varianty, lístečky, oblíbené,
 *   rozhodnutí, sdílení a editory; kopiím zůstane copied_from = NULL) a soubory fotek na disku.
 * - Úklid bez cronu: po TRASH_DAYS se recept smaže sám při zobrazení Koše a při odstranění receptu.
 */
import { pool } from "@/db";
import { deletePhotoFile } from "@/lib/photos";
import type { AccessViewer } from "@/lib/recipe-access";

export const TRASH_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface TrashItem {
  id: number;
  title: string;
  photo_key: string;
  photo_placeholder: boolean;
  user_id: string | null;
  owner_name: string | null;
  deleted_at: string;
  /** kolik celých dní ještě jde recept obnovit (0 = dnes se smaže) */
  days_left: number;
}

/** Zbývající dny do trvalého smazání (zaokrouhleno nahoru, nejméně 0). */
export function trashDaysLeft(deletedAt: Date | string, now: Date = new Date()): number {
  const end = new Date(deletedAt).getTime() + TRASH_DAYS * DAY_MS;
  return Math.max(0, Math.ceil((end - now.getTime()) / DAY_MS));
}

/** Odstraní recept do Koše. false = recept neexistuje nebo už v Koši je. */
export async function moveToTrash(recipeId: number): Promise<{ deleted_at: string } | null> {
  const res = await pool.query(
    `UPDATE recipes SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL RETURNING deleted_at`,
    [recipeId]
  );
  const row = res.rows[0];
  return row ? { deleted_at: new Date(row.deleted_at).toISOString() } : null;
}

/** Vrátí recept z Koše. false = recept v Koši není. */
export async function restoreFromTrash(recipeId: number): Promise<boolean> {
  const res = await pool.query(
    `UPDATE recipes SET deleted_at = NULL WHERE id = $1 AND deleted_at IS NOT NULL`,
    [recipeId]
  );
  return (res.rowCount ?? 0) > 0;
}

/**
 * Trvale smaže recepty z Koše vybrané podmínkou (vždy jen s deleted_at) a uklidí jejich fotky.
 * Řádky se zamknou (FOR UPDATE), takže souběžné obnovení buď proběhne celé dřív, nebo najde prázdno.
 */
async function purge(condition: string, params: unknown[]): Promise<number[]> {
  const client = await pool.connect();
  let ids: number[] = [];
  const photoKeys: string[] = [];
  try {
    await client.query("BEGIN");
    const sel = await client.query<{ id: number }>(
      `SELECT id FROM recipes WHERE deleted_at IS NOT NULL AND ${condition} FOR UPDATE`,
      params
    );
    ids = sel.rows.map((r) => r.id);
    if (ids.length > 0) {
      // Fotky variací (kaskáda v DB smaže řádky, soubory na disku uklidíme sami), stejně jako dřív tvrdé mazání.
      const vars = await client.query<{ photo_key: string }>(
        `SELECT photo_key FROM recipe_variations WHERE recipe_id = ANY($1::int[]) AND photo_key IS NOT NULL`,
        [ids]
      );
      const dalsi = await client.query<{ photo_key: string }>(
        `SELECT photo_key FROM recipe_photos WHERE recipe_id = ANY($1::int[])`,
        [ids]
      );
      const del = await client.query<{ photo_key: string }>(
        `DELETE FROM recipes WHERE id = ANY($1::int[]) RETURNING photo_key`,
        [ids]
      );
      for (const r of del.rows) if (r.photo_key) photoKeys.push(r.photo_key);
      for (const r of vars.rows) if (r.photo_key) photoKeys.push(r.photo_key);
      for (const r of dalsi.rows) photoKeys.push(r.photo_key);
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
  await uklidFotky(photoKeys);
  return ids;
}

/**
 * Smaže soubory fotek (a řádky uploads), na které už neodkazuje žádný recept, variace ani další fotka receptu.
 * Volat až po COMMIT mazání řádků (pojistka; kopie mají vlastní soubory).
 */
export async function deleteUnreferencedPhotos(photoKeys: Iterable<string>): Promise<void> {
  for (const key of new Set(photoKeys)) {
    const still = await pool.query(
      `SELECT 1 FROM recipes WHERE photo_key = $1 UNION ALL SELECT 1 FROM recipe_variations WHERE photo_key = $1
       UNION ALL SELECT 1 FROM recipe_photos WHERE photo_key = $1 LIMIT 1`,
      [key]
    );
    if ((still.rowCount ?? 0) === 0) await deletePhotoFile(key);
  }
}

/** Úklid po zápisu do DB: chyba se jen zapíše a soubor zůstane, požadavek kvůli ní neselže. */
export async function uklidFotky(photoKeys: Iterable<string>): Promise<void> {
  try {
    await deleteUnreferencedPhotos(photoKeys);
  } catch (err) {
    console.error("[fotky] úklid souborů selhal:", err);
  }
}

/** „Smazat natrvalo“: jen recept, který je v Koši. false = v Koši není. */
export async function purgeFromTrash(recipeId: number): Promise<boolean> {
  return (await purge(`id = $1`, [recipeId])).length > 0;
}

/** Úklid: smaže natrvalo všechno, co je v Koši déle než TRASH_DAYS. Vrací smazaná id. */
export async function purgeExpired(): Promise<number[]> {
  return purge(`deleted_at <= now() - make_interval(days => $1::int)`, [TRASH_DAYS]);
}

/** Úklid, který nesmí shodit požadavek (zobrazení Koše, odstranění receptu). */
export async function purgeExpiredQuietly(): Promise<void> {
  try {
    const ids = await purgeExpired();
    if (ids.length > 0) console.info(`[kos] po ${TRASH_DAYS} dnech smazáno natrvalo: ${ids.join(", ")}`);
  } catch (err) {
    console.error("[kos] úklid Koše selhal:", err);
  }
}

/** Recepty v Koši, které divák smí obnovit: vlastní, admin všechny. Nejnověji odstraněné první. */
export async function listTrash(viewer: AccessViewer, now: Date = new Date()): Promise<TrashItem[]> {
  const res = await pool.query(
    `SELECT r.id, r.title, r.photo_key, r.photo_placeholder, r.user_id, r.deleted_at,
            coalesce(u.display_username, u.username, r.author_name) AS owner_name
     FROM recipes r LEFT JOIN "user" u ON u.id = r.user_id
     WHERE r.deleted_at IS NOT NULL AND ($2::boolean OR r.user_id = $1)
     ORDER BY r.deleted_at DESC, r.id DESC`,
    [viewer.id, Boolean(viewer.isAdmin)]
  );
  return res.rows.map((r) => ({
    id: r.id,
    title: r.title,
    photo_key: r.photo_key,
    photo_placeholder: Boolean(r.photo_placeholder),
    user_id: r.user_id,
    owner_name: r.owner_name ?? null,
    deleted_at: new Date(r.deleted_at).toISOString(),
    days_left: trashDaysLeft(r.deleted_at, now),
  }));
}

/** Počet receptů v Koši pro odkaz „Koš“ (vlastní, admin všechny). */
export async function countTrash(viewer: AccessViewer): Promise<number> {
  const res = await pool.query(
    `SELECT count(*)::int AS n FROM recipes WHERE deleted_at IS NOT NULL AND ($2::boolean OR user_id = $1)`,
    [viewer.id, Boolean(viewer.isAdmin)]
  );
  return res.rows[0]?.n ?? 0;
}
