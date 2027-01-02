/**
 * Editoři receptu a kopie receptu (oprávnění v recipe-access.ts).
 */
import { asc, eq, sql } from "drizzle-orm";
import type { PoolClient } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { db, pool } from "@/db";
import * as schema from "@/db/schema";
import { recipePhotos, recipes, recipeVariations, user as userTable } from "@/db/schema";
import { uklidFotky } from "@/lib/trash";
import { vejdeSeDoKvoty } from "@/lib/kvoty";
import type { RecipePhoto } from "@/lib/photo-utils";
import { copyPhotoFile, deletePhotoFile, processAndSavePhoto } from "@/lib/photos";
import { defaultGroupIdFor } from "@/lib/skupiny";
import { placeholderIndex, placeholderLabel, placeholderPhoto } from "@/lib/placeholder-photo";
import { getRecipeAccess, type AccessViewer } from "@/lib/recipe-access";
import { normalizeTags } from "@/lib/recipe-input";

export interface RecipeEditorInfo {
  id: string;
  name?: string | null;
  username: string | null;
  displayUsername: string | null;
  added_at: string;
}

export interface CopiedFromInfo {
  /** id originálu; null, když originál zmizel nebo ho divák nevidí (pak bez odkazu) */
  id: number | null;
  title: string;
  owner: string | null;
}

export async function listEditors(recipeId: number, client: Pick<typeof pool, "query"> = pool): Promise<RecipeEditorInfo[]> {
  const res = await client.query(
    `SELECT u.id, u.name, u.username, u.display_username, e.created_at
     FROM recipe_editors e JOIN "user" u ON u.id = e.user_id
     WHERE e.recipe_id = $1
     ORDER BY e.created_at, e.id`,
    [recipeId]
  );
  return res.rows.map((r) => ({
    id: r.id,
    name: r.name,
    username: r.username,
    displayUsername: r.display_username,
    added_at: new Date(r.created_at).toISOString(),
  }));
}

export type AddEditorResult = "ok" | "user_not_found" | "is_owner";

/**
 * D2 (PRODUKCE.md 2.3): editorem může být jen účet, se kterým je ten, kdo přidává, v nějaké skupině.
 * Cizí účet = "user_not_found" (stejná odpověď jako neexistující, ať se nedá zjišťovat, kdo má účet).
 */
export async function addEditor(recipeId: number, ownerId: string | null, userId: string, addedBy: string): Promise<AddEditorResult> {
  const u = await pool.query(
    `SELECT 1 FROM "user" u WHERE u.id = $1 AND EXISTS (
       SELECT 1 FROM group_members a JOIN group_members b ON b.group_id = a.group_id
       WHERE a.user_id = $2 AND b.user_id = u.id)`,
    [userId, addedBy]
  );
  if ((u.rowCount ?? 0) === 0) return "user_not_found";
  if (ownerId && ownerId === userId) return "is_owner";
  await pool.query(
    `INSERT INTO recipe_editors (recipe_id, user_id, added_by) VALUES ($1, $2, $3)
     ON CONFLICT (recipe_id, user_id) DO NOTHING`,
    [recipeId, userId, addedBy]
  );
  return "ok";
}

/** true = účet byl editorem a už není */
export async function removeEditor(recipeId: number, userId: string): Promise<boolean> {
  const res = await pool.query(`WITH locked AS (SELECT id FROM recipes WHERE id=$1 FOR UPDATE)
    DELETE FROM recipe_editors USING locked WHERE recipe_id=locked.id AND user_id=$2`, [recipeId, userId]);
  return (res.rowCount ?? 0) > 0;
}

function ownerLabel(u: { name?: string | null; username: string | null; display_username?: string | null; displayUsername?: string | null } | undefined) {
  if (!u) return null;
  return u.displayUsername || u.display_username || u.username || u.name || null;
}

/**
 * Věta „Podle receptu …“: když originál existuje a divák ho vidí, aktuální název a autor s id;
 * jinak snímek uložený při kopii bez id. null = recept není kopie.
 */
export async function getCopiedFrom(
  recipe: { copied_from: number | null; copied_from_title: string | null; copied_from_owner: string | null },
  viewer: AccessViewer,
  client: Pick<typeof pool, "query"> = pool
): Promise<CopiedFromInfo | null> {
  if (recipe.copied_from) {
    const res = await client.query(
      `SELECT r.id, r.user_id, r.visibility, r.group_id, r.deleted_at, r.title, r.author_name, u.name, u.username, u.display_username
       FROM recipes r LEFT JOIN "user" u ON u.id = r.user_id WHERE r.id = $1`,
      [recipe.copied_from]
    );
    const orig = res.rows[0];
    if (orig) {
      const access = await getRecipeAccess(
        { id: orig.id, user_id: orig.user_id, visibility: orig.visibility, group_id: orig.group_id, deleted_at: orig.deleted_at },
        viewer, client
      );
      if (access.canView) return { id: orig.id, title: orig.title, owner: ownerLabel(orig) ?? orig.author_name ?? null };
    }
  }
  if (!recipe.copied_from && !recipe.copied_from_title) return null;
  return { id: null, title: recipe.copied_from_title ?? "jiného receptu", owner: recipe.copied_from_owner };
}

/**
 * Kopie receptu, kterou si divák už uložil (E3: místo „Uložit kopii“ odkaz „Vaše kopie“).
 * Víc kopií → nejnovější. null = žádná. Kopie v Koši se nepočítá.
 */
export async function getMyCopyId(recipeId: number, viewerId: string, client: Pick<typeof pool, "query"> = pool): Promise<number | null> {
  const res = await client.query(
    `SELECT id FROM recipes WHERE copied_from = $1 AND user_id = $2 AND deleted_at IS NULL
     ORDER BY created_at DESC, id DESC LIMIT 1`,
    [recipeId, viewerId]
  );
  return res.rows[0]?.id ?? null;
}

export async function zeSnimku<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const vysledek = await fn(c);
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
 * Uloží kopii receptu pro diváka: vlastník = divák, soukromá, s copied_from.
 * Fotky (receptu i variací) se zkopírují jako nové soubory. null = divák recept nevidí / neexistuje.
 * Skupinový recept smí zkopírovat člen skupiny; soukromý jen vlastník nebo admin ("forbidden"): editor by kopii
 * mohl dát skupině a obejít tak, že viditelnost originálu mění jen vlastník (access.canCopy).
 */
export async function copyRecipe(
  sourceId: number,
  viewer: AccessViewer,
): Promise<{ id: number } | "forbidden" | "quota" | null> {
  // Práva i obsah z jednoho snímku: co autor změní po ověření práv (zneveřejní a přidá fotku), se do kopie nedostane.
  const nacteno = await zeSnimku(async (c) => {
    const d = drizzle(c, { schema });
    const [source] = await d.select().from(recipes).where(eq(recipes.id, sourceId)).limit(1);
    if (!source) return null;
    const access = await getRecipeAccess(source, viewer, c);
    if (!access.canView) return null;
    if (!access.canCopy) return "forbidden" as const;

    const [owner] = source.user_id
      ? await d
          .select({ name: userTable.name, username: userTable.username, displayUsername: userTable.displayUsername })
          .from(userTable)
          .where(eq(userTable.id, source.user_id))
          .limit(1)
      : [];
    const variations = await d
      .select()
      .from(recipeVariations)
      .where(eq(recipeVariations.recipe_id, sourceId))
      .orderBy(asc(recipeVariations.sort_order), asc(recipeVariations.created_at), asc(recipeVariations.id));
    const fotky = await c.query<RecipePhoto>(
      `SELECT photo_key, photo_source, photo_credit FROM recipe_photos WHERE recipe_id = $1 ORDER BY sort_order, id`,
      [sourceId]
    );
    return { source, owner, variations, extras: fotky.rows.filter((f) => f.photo_key !== source.photo_key) };
  });
  if (nacteno === null || nacteno === "forbidden") return nacteno;
  const { source, owner, variations, extras } = nacteno;

  const created: string[] = [];
  try {
    let photoKey = await copyPhotoFile(source.photo_key, { userId: viewer.id, placeholder: source.photo_placeholder });
    let placeholder = source.photo_placeholder;
    let credit = { photo_source: source.photo_source, photo_credit: source.photo_credit };
    if (photoKey) created.push(photoKey);
    const extraCopies: RecipePhoto[] = [];
    for (const extra of extras) {
      const key = await copyPhotoFile(extra.photo_key, { userId: viewer.id });
      if (!key) continue;
      created.push(key);
      extraCopies.push({ ...extra, photo_key: key });
    }
    // chybí-li soubor hlavní fotky, povýší se první další
    const promoted = photoKey ? undefined : extraCopies.shift();
    if (promoted) {
      photoKey = promoted.photo_key;
      placeholder = false;
      credit = { photo_source: promoted.photo_source, photo_credit: promoted.photo_credit };
    }
    if (!photoKey) {
      // zdrojový soubor chybí: kopie dostane zástupnou fotku
      photoKey = await processAndSavePhoto(
        await placeholderPhoto(source.title, placeholderIndex(source.title), placeholderLabel(source.tags ?? [])),
        { userId: viewer.id, placeholder: true }
      );
      placeholder = true;
      created.push(photoKey);
    }
    const variationPhotos = new Map<number, string | null>();
    for (const v of variations) {
      const key = v.photo_key ? await copyPhotoFile(v.photo_key, { userId: viewer.id }) : null;
      if (key) created.push(key);
      variationPhotos.set(v.id, key);
    }

    // před transakcí: uvnitř se nesmí brát další spojení z fondu
    const domovska = await defaultGroupIdFor(viewer.id);
    const newId = await db.transaction(async (tx) => {
      // zámek účtu a kvóta i s právě zkopírovanými soubory
      await tx.execute(sql`SELECT 1 FROM "user" WHERE id = ${viewer.id} FOR NO KEY UPDATE`);
      if (!(await vejdeSeDoKvoty(tx, viewer.id))) return null;
      const [row] = await tx
        .insert(recipes)
        .values({
          title: source.title,
          description: source.description,
          ingredients: source.ingredients,
          instructions: source.instructions,
          step_ingredients: source.step_ingredients,
          photo_key: photoKey,
          photo_placeholder: placeholder,
          photo_source: placeholder ? null : credit.photo_source,
          photo_credit: placeholder ? null : credit.photo_credit,
          tags: normalizeTags(source.tags ?? []),
          servings: source.servings,
          prep_minutes: source.prep_minutes,
          user_id: viewer.id,
          visibility: "private",
          copied_from: source.id,
          copied_from_title: source.title,
          copied_from_owner: ownerLabel(owner) ?? source.author_name ?? null,
          // domovská skupina kopírujícího (kopie zůstává soukromá, group_id říká, kam by šla při přepnutí na skupinu)
          group_id: domovska,
        })
        .returning({ id: recipes.id });
      if (extraCopies.length > 0) {
        await tx.insert(recipePhotos).values(extraCopies.map((f, i) => ({ recipe_id: row.id, ...f, sort_order: i + 1 })));
      }
      if (variations.length > 0) {
        await tx.insert(recipeVariations).values(
          variations.map((v) => ({
            recipe_id: row.id,
            name: v.name,
            description: v.description,
            changes: v.changes,
            instructions_override: v.instructions_override,
            photo_key: variationPhotos.get(v.id) ?? null,
            sort_order: v.sort_order,
            created_by: viewer.id,
          }))
        );
      }
      return row.id;
    });
    if (newId === null) {
      for (const key of created) await deletePhotoFile(key);
      return "quota";
    }
    return { id: newId };
  } catch (err) {
    await uklidFotky(created);
    throw err;
  }
}
