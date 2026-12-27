/**
 * Fotky receptu. Hlavní fotka je `recipes.photo_key`, další jsou v `recipe_photos` v pořadí `sort_order`
 * (hlavní fotka v té tabulce není). Zástupný obrázek (photo_placeholder) se mezi fotky nepočítá.
 * Zápisy zamykají řádek receptu, takže dvě souběžná nahrání neobejdou limit ani si nepřepíšou pořadí.
 */
import type { PoolClient } from "pg";
import { pool } from "@/db";
import { MAX_FOTEK, type RecipePhoto } from "@/lib/photo-utils";
import { processAndSavePhoto } from "@/lib/photos";
import { placeholderIndex, placeholderLabel, placeholderPhoto } from "@/lib/placeholder-photo";
import { deleteUnreferencedPhotos } from "@/lib/trash";

export const CHYBA_PLNO = `Recept může mít nejvýš ${MAX_FOTEK} fotek.`;
export const CHYBA_CIZI_FOTKA = "Některá z fotek k tomuto receptu nepatří. Načtěte prosím stránku znovu.";

interface Radek {
  id: number;
  title: string;
  tags: string[] | null;
  user_id: string | null;
  photo_key: string;
  photo_placeholder: boolean;
  photo_source: string | null;
  photo_credit: string | null;
}

type Db = Pick<PoolClient, "query">;

async function dalsiFotky(db: Db, recipeId: number): Promise<RecipePhoto[]> {
  const r = await db.query<RecipePhoto>(
    `SELECT photo_key, photo_source, photo_credit FROM recipe_photos WHERE recipe_id = $1 ORDER BY sort_order, id`,
    [recipeId]
  );
  return r.rows;
}

function vsechny(recept: Omit<Radek, "id" | "title" | "tags" | "user_id">, dalsi: RecipePhoto[]): RecipePhoto[] {
  const hlavni = recept.photo_placeholder
    ? []
    : [{ photo_key: recept.photo_key, photo_source: recept.photo_source, photo_credit: recept.photo_credit }];
  return [...hlavni, ...dalsi];
}

/** Fotky více receptů najednou, hlavní první. Recept jen se zástupným obrázkem má prázdný seznam. */
export async function listPhotosFor(ids: number[]): Promise<Map<number, RecipePhoto[]>> {
  const out = new Map<number, RecipePhoto[]>();
  if (ids.length === 0) return out;
  const r = await pool.query<RecipePhoto & { recipe_id: number }>(
    `SELECT recipe_id, photo_key, photo_source, photo_credit FROM (
       SELECT id AS recipe_id, photo_key, photo_source, photo_credit, 0 AS skupina, 0 AS sort_order, 0 AS radek
       FROM recipes WHERE id = ANY($1::int[]) AND NOT photo_placeholder AND photo_key <> ''
       UNION ALL
       SELECT recipe_id, photo_key, photo_source, photo_credit, 1, sort_order, id
       FROM recipe_photos WHERE recipe_id = ANY($1::int[])
     ) f ORDER BY recipe_id, skupina, sort_order, radek`,
    [ids]
  );
  for (const { recipe_id, ...foto } of r.rows) {
    const list = out.get(recipe_id) ?? [];
    list.push(foto);
    out.set(recipe_id, list);
  }
  return out;
}

export async function listPhotos(recipeId: number): Promise<RecipePhoto[]> {
  return (await listPhotosFor([recipeId])).get(recipeId) ?? [];
}

async function seZamkem<T>(recipeId: number, fn: (c: PoolClient, recept: Radek) => Promise<T>): Promise<T | null> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const r = await c.query<Radek>(
      `SELECT id, title, tags, user_id, photo_key, photo_placeholder, photo_source, photo_credit
       FROM recipes WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
      [recipeId]
    );
    const vysledek = r.rows[0] ? await fn(c, r.rows[0]) : null;
    await c.query("COMMIT");
    return vysledek;
  } catch (err) {
    await c.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    c.release();
  }
}

/**
 * Přidá už uloženou fotku: k receptu se zástupným obrázkem jako hlavní, jinak na konec.
 * "full" = recept jich má nejvýš povolený počet; null = recept není. V obou případech soubor smaže volající.
 */
export async function addPhoto(recipeId: number, key: string): Promise<"ok" | "full" | null> {
  let nahrazena: string | null = null;
  const vysledek = await seZamkem(recipeId, async (c, recept) => {
    const dalsi = await dalsiFotky(c, recipeId);
    if (vsechny(recept, dalsi).length >= MAX_FOTEK) return "full" as const;
    if (recept.photo_placeholder) {
      await c.query(
        `UPDATE recipes SET photo_key = $2, photo_placeholder = false, photo_source = NULL, photo_credit = NULL, updated_at = now() WHERE id = $1`,
        [recipeId, key]
      );
      nahrazena = recept.photo_key;
    } else {
      await c.query(
        `INSERT INTO recipe_photos (recipe_id, photo_key, sort_order)
         SELECT $1, $2, COALESCE(MAX(sort_order), 0) + 1 FROM recipe_photos WHERE recipe_id = $1`,
        [recipeId, key]
      );
      await c.query(`UPDATE recipes SET updated_at = now() WHERE id = $1`, [recipeId]);
    }
    return "ok" as const;
  });
  if (nahrazena) await deleteUnreferencedPhotos([nahrazena]);
  return vysledek;
}

export interface UpravaFotek {
  /** klíče v novém pořadí, první bude hlavní; neuvedené zůstanou za nimi v dosavadním pořadí */
  order: string[];
  /** klíče k odebrání */
  remove: string[];
}

/** `photos` / `remove_photos` z požadavku (pole nebo JSON řetězec). undefined = neposláno, null = neplatný tvar. */
export function parseUpravaFotek(photos: unknown, remove: unknown): UpravaFotek | null | undefined {
  const seznam = (raw: unknown): string[] | null => {
    if (raw === undefined || raw === null) return [];
    let v = raw;
    if (typeof v === "string") {
      try {
        v = JSON.parse(v);
      } catch {
        return null;
      }
    }
    if (!Array.isArray(v) || v.length > MAX_FOTEK) return null;
    if (!v.every((k) => typeof k === "string" && k.length > 0) || new Set(v).size !== v.length) return null;
    return v as string[];
  };
  if ((photos === undefined || photos === null) && (remove === undefined || remove === null)) return undefined;
  const order = seznam(photos);
  const odebrat = seznam(remove);
  if (!order || !odebrat || order.some((k) => odebrat.includes(k))) return null;
  return { order, remove: odebrat };
}

/** Jsou všechny klíče z požadavku mezi `fotky`? */
export function patriVsechny(uprava: UpravaFotek, fotky: RecipePhoto[]): boolean {
  const klice = new Set(fotky.map((f) => f.photo_key));
  return [...uprava.order, ...uprava.remove].every((k) => klice.has(k));
}

/**
 * Přeskládá a odebere fotky. Autor a licence jdou s fotkou. Po odebrání všech dostane recept zástupný obrázek.
 * false = některý klíč k receptu nepatří (nic se nezmění); null = recept není.
 */
export async function arrangePhotos(recipeId: number, uprava: UpravaFotek): Promise<boolean | null> {
  const smazat: string[] = [];
  let zastupny: string | null = null;
  try {
    const vysledek = await seZamkem(recipeId, async (c, recept) => {
      const ted = vsechny(recept, await dalsiFotky(c, recipeId));
      if (!patriVsechny(uprava, ted)) return false;
      const podle = new Map(ted.map((f) => [f.photo_key, f]));
      const nove = [
        ...uprava.order.map((k) => podle.get(k)!),
        ...ted.filter((f) => !uprava.order.includes(f.photo_key) && !uprava.remove.includes(f.photo_key)),
      ];
      if (nove.length === ted.length && nove.every((f, i) => f.photo_key === ted[i].photo_key)) return true;

      const hlavni = nove[0];
      if (hlavni) {
        await c.query(
          `UPDATE recipes SET photo_key = $2, photo_placeholder = false, photo_source = $3, photo_credit = $4, updated_at = now() WHERE id = $1`,
          [recipeId, hlavni.photo_key, hlavni.photo_source, hlavni.photo_credit]
        );
        if (recept.photo_placeholder) smazat.push(recept.photo_key);
      } else {
        const tags = recept.tags ?? [];
        zastupny = await processAndSavePhoto(
          await placeholderPhoto(recept.title, placeholderIndex(recept.title), placeholderLabel(tags)),
          { userId: recept.user_id ?? undefined, placeholder: true }
        );
        await c.query(
          `UPDATE recipes SET photo_key = $2, photo_placeholder = true, photo_source = NULL, photo_credit = NULL, updated_at = now() WHERE id = $1`,
          [recipeId, zastupny]
        );
      }
      await c.query(`DELETE FROM recipe_photos WHERE recipe_id = $1`, [recipeId]);
      for (const [i, f] of nove.slice(1).entries()) {
        await c.query(
          `INSERT INTO recipe_photos (recipe_id, photo_key, photo_source, photo_credit, sort_order) VALUES ($1, $2, $3, $4, $5)`,
          [recipeId, f.photo_key, f.photo_source, f.photo_credit, i + 1]
        );
      }
      smazat.push(...uprava.remove);
      return true;
    });
    if (vysledek) await deleteUnreferencedPhotos(smazat);
    return vysledek;
  } catch (err) {
    if (zastupny) await deleteUnreferencedPhotos([zastupny]);
    throw err;
  }
}
