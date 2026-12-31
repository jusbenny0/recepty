import { ulozeneSuroviny } from "./suroviny-vstup";
import { ulozeneVazby } from "./vazby-kroku";
/**
 * Fotky receptu. Hlavní fotka je `recipes.photo_key`, další jsou v `recipe_photos` v pořadí `sort_order`
 * (hlavní fotka v té tabulce není). Zástupný obrázek (photo_placeholder) se mezi fotky nepočítá.
 * Zápisy zamykají řádek receptu (seZamkem), takže dvě souběžná nahrání neobejdou limit ani si nepřepíšou pořadí.
 */
import type { VazbyKroku } from "@/lib/vazby-kroku";
import type { Ingredient } from "@/db/schema";
import type { PoolClient } from "pg";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { pool } from "@/db";
import { vejdeSeDoKvoty } from "@/lib/kvoty";
import { MAX_FOTEK, type RecipePhoto } from "@/lib/photo-utils";
import { processAndSavePhoto } from "@/lib/photos";
import { placeholderIndex, placeholderLabel, placeholderPhoto } from "@/lib/placeholder-photo";
import { getRecipeAccess, type AccessViewer, type RecipeAccess } from "@/lib/recipe-access";
import { uklidFotky } from "@/lib/trash";

/** Zápisy pod receptem se řadí se změnami editorů. */
export async function writeRecipePart(id: number, viewer: AccessViewer,
  write: (db: NodePgDatabase) => Promise<Response>): Promise<Response> {
  const result = await seZamkem(id, viewer, c => write(drizzle(c)));
  if (!result) return Response.json({ error: "Recept nebyl nalezen" }, { status: 404 });
  if (result === "zakazano") return Response.json({ error: "Nemáte oprávnění upravit recept" }, { status: 403 });
  return result;
}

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
export async function listPhotosFor(ids: number[], client: Pick<typeof pool, "query"> = pool): Promise<Map<number, RecipePhoto[]>> {
  const out = new Map<number, RecipePhoto[]>();
  if (ids.length === 0) return out;
  const r = await client.query<RecipePhoto & { recipe_id: number }>(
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

export async function listPhotos(recipeId: number, client: Pick<typeof pool, "query"> = pool): Promise<RecipePhoto[]> {
  return (await listPhotosFor([recipeId], client)).get(recipeId) ?? [];
}

type Zamceny = Radek & { visibility: string; group_id: number | null; deleted_at: Date | null; ingredients: Ingredient[]; instructions: string; step_ingredients: VazbyKroku | null };

/** Účet, na který se zrovna zapisuje, se zamkne: smazání účtu (FOR UPDATE) i jiné nahrání téhož účtu počká. */
export async function zamkniUcet(c: Db, userId: string): Promise<boolean> {
  const r = await c.query(`SELECT 1 FROM "user" WHERE id = $1 FOR NO KEY UPDATE`, [userId]);
  return (r.rowCount ?? 0) > 0;
}

/**
 * Transakce se zamčeným receptem a právy ověřenými až pod zámkem. Pořadí zámků: účet upravujícího, účet autora, skupina,
 * recept (stejně jako smazání účtu a úpravy skupin). Uvnitř se používá jen spojení `c`, žádné další z fondu.
 * null = recept (nebo účet) není; "zakazano" = smí jen číst.
 */
export async function seZamkem<T>(
  recipeId: number,
  viewer: AccessViewer,
  fn: (c: PoolClient, recept: Zamceny, access: RecipeAccess) => Promise<T>
): Promise<T | "zakazano" | null> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const vysledek = await (async () => {
      if (!(await zamkniUcet(c, viewer.id))) return null;
      // autor a skupina: zápis do receptu si je může vyžádat přes cizí klíč, a to už by bylo v opačném pořadí
      await c.query(`SELECT 1 FROM "user" WHERE id = (SELECT user_id FROM recipes WHERE id = $1) FOR KEY SHARE`, [recipeId]);
      await c.query(`SELECT 1 FROM groups WHERE id = (SELECT group_id FROM recipes WHERE id = $1) FOR KEY SHARE`, [recipeId]);
      const r = await c.query<Zamceny>(
        `SELECT id, title, tags, user_id, visibility, group_id, deleted_at, photo_key, photo_placeholder, photo_source, photo_credit, ingredients, instructions, step_ingredients
         FROM recipes WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
        [recipeId]
      );
      const recept = r.rows[0];
      if (!recept) return null;
      recept.ingredients = ulozeneSuroviny(recept.ingredients);
      recept.step_ingredients = ulozeneVazby(recept.step_ingredients);
      const access = await getRecipeAccess(recept, viewer, c);
      if (!access.canView) return null;
      if (!access.canEdit) return "zakazano" as const;
      return fn(c, recept, access);
    })();
    await c.query("COMMIT");
    return vysledek;
  } catch (err) {
    await c.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    c.release();
  }
}

/** Fotka, kterou už tenhle pokus k receptu uložil (odpověď se cestou ztratila a klient to zkouší znovu). */
export async function fotkaZPokusu(db: Db, userId: string, recipeId: number, pokus: string): Promise<string | null> {
  const r = await db.query<{ key: string }>(
    `SELECT u.key FROM uploads u WHERE u.user_id = $1 AND u.pokus = $2
       AND (EXISTS (SELECT 1 FROM recipes WHERE id = $3 AND photo_key = u.key)
         OR EXISTS (SELECT 1 FROM recipe_photos WHERE recipe_id = $3 AND photo_key = u.key))
     LIMIT 1`,
    [userId, pokus, recipeId]
  );
  return r.rows[0]?.key ?? null;
}

/** Identifikátor pokusu z požadavku; cokoli jiného se ignoruje. */
export const parsePokus = (raw: unknown): string | null =>
  typeof raw === "string" && /^[A-Za-z0-9-]{8,80}$/.test(raw) ? raw : null;

/**
 * Přidá už uloženou fotku: k receptu se zástupným obrázkem jako hlavní, jinak na konec. S `replace` ji vymění
 * za uvedenou na jejím místě (tak jde vyměnit fotku i v plném receptu a původní zmizí až s uloženou náhradou).
 * Vrací klíč uložené fotky (jiný než `key`, když ji tentýž pokus už uložil), jinak důvod; soubor `key` pak smaže volající.
 */
export async function addPhoto(
  recipeId: number,
  viewer: AccessViewer,
  key: string,
  opts: { replace?: string | null; pokus?: string | null } = {}
): Promise<{ key: string } | "full" | "cizi" | "misto" | "zakazano" | null> {
  const nahrazene: string[] = [];
  const vysledek = await seZamkem(recipeId, viewer, async (c, recept) => {
    const { replace, pokus } = opts;
    if (pokus) {
      const uz = await fotkaZPokusu(c, viewer.id, recipeId, pokus);
      if (uz) return { key: uz };
    }
    const dalsi = await dalsiFotky(c, recipeId);
    const ted = vsechny(recept, dalsi);
    if (replace && !ted.some((f) => f.photo_key === replace)) return "cizi" as const;
    if (!replace && ted.length >= MAX_FOTEK) return "full" as const;
    if (!(await vejdeSeDoKvoty(drizzle(c), viewer.id, replace ? [replace] : []))) {
      // ať souběžné nahrání po nás už odmítnutý soubor nepočítá
      await c.query(`DELETE FROM uploads WHERE key = $1`, [key]);
      return "misto" as const;
    }

    if (recept.photo_placeholder || replace === recept.photo_key) {
      await c.query(
        `UPDATE recipes SET photo_key = $2, photo_placeholder = false, photo_source = NULL, photo_credit = NULL, updated_at = now() WHERE id = $1`,
        [recipeId, key]
      );
      nahrazene.push(recept.photo_key);
    } else {
      if (replace) {
        await c.query(
          `UPDATE recipe_photos SET photo_key = $3, photo_source = NULL, photo_credit = NULL WHERE recipe_id = $1 AND photo_key = $2`,
          [recipeId, replace, key]
        );
        nahrazene.push(replace);
      } else {
        await c.query(
          `INSERT INTO recipe_photos (recipe_id, photo_key, sort_order)
           SELECT $1, $2, COALESCE(MAX(sort_order), 0) + 1 FROM recipe_photos WHERE recipe_id = $1`,
          [recipeId, key]
        );
      }
      await c.query(`UPDATE recipes SET updated_at = now() WHERE id = $1`, [recipeId]);
    }
    if (pokus) await c.query(`UPDATE uploads SET pokus = $2 WHERE key = $1`, [key, pokus]);
    return { key };
  });
  await uklidFotky(nahrazene);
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
 * Přeskládá a odebere fotky v otevřené transakci se zamčeným receptem. Autor a licence jdou s fotkou.
 * Po odebrání všech dostane recept `zastupny` obrázek, vyrobený volajícím před transakcí (nepoužitý ať uklidí).
 * false = některý klíč k receptu nepatří (nic se nezmění). Jinak vrací klíče k úklidu po COMMIT.
 */
export async function usporadejFotky(
  c: PoolClient,
  recipeId: number,
  uprava: UpravaFotek,
  zastupny: string | null
): Promise<string[] | false> {
  const smazat: string[] = [];
  const recept = (
    await c.query<Radek>(
      `SELECT id, title, tags, user_id, photo_key, photo_placeholder, photo_source, photo_credit FROM recipes WHERE id = $1`,
      [recipeId]
    )
  ).rows[0];
  const ted = vsechny(recept, await dalsiFotky(c, recipeId));
  if (!patriVsechny(uprava, ted)) return false;
  const podle = new Map(ted.map((f) => [f.photo_key, f]));
  const nove = [
    ...uprava.order.map((k) => podle.get(k)!),
    ...ted.filter((f) => !uprava.order.includes(f.photo_key) && !uprava.remove.includes(f.photo_key)),
  ];
  if (nove.length === ted.length && nove.every((f, i) => f.photo_key === ted[i].photo_key)) return smazat;

  const hlavni = nove[0];
  if (hlavni) {
    await c.query(
      `UPDATE recipes SET photo_key = $2, photo_placeholder = false, photo_source = $3, photo_credit = $4, updated_at = now() WHERE id = $1`,
      [recipeId, hlavni.photo_key, hlavni.photo_source, hlavni.photo_credit]
    );
    if (recept.photo_placeholder) smazat.push(recept.photo_key);
  } else {
    if (!zastupny) throw new Error("chybí zástupný obrázek");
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
  return smazat;
}

/** Zástupný obrázek receptu; vyrábí se mimo transakci (zápis do uploads bere spojení z fondu). */
export async function zastupnyObrazek(title: string, tags: string[], userId: string | null): Promise<string> {
  return processAndSavePhoto(await placeholderPhoto(title, placeholderIndex(title), placeholderLabel(tags)), {
    userId: userId ?? undefined,
    placeholder: true,
  });
}
