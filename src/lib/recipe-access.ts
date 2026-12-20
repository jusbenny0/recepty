/**
 * Oprávnění k receptu na jednom místě (vlastník, editor, admin, ostatní).
 *
 * - vidí:            veřejný recept, vlastník, editor, admin
 * - upravuje:        vlastník, editor, admin (název, suroviny, postup, štítky, porce, fotka, popis, variace, poznámky)
 * - maže, mění viditelnost a editory: vlastník a admin
 *
 * Konvence odpovědí: kdo recept nevidí, dostane 404; kdo ho vidí, ale nesmí akci, 403.
 *
 * Koš: recept s deleted_at mimo kód koše (src/lib/trash.ts) neexistuje: nikdo ho nevidí
 * ani neupravuje (404). Vlastník a admin ho smějí jen obnovit nebo smazat natrvalo (canRestore).
 */
import { sql, type SQL } from "drizzle-orm";
import { pool } from "@/db";
import { recipes } from "@/db/schema";

export interface RecipeAccess {
  isOwner: boolean;
  isEditor: boolean;
  isAdmin: boolean;
  canView: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canChangeVisibility: boolean;
  canManageEditors: boolean;
  /** seznam editorů vidí vlastník, editoři a admin */
  canSeeEditors: boolean;
  /** recept je v Koši */
  isDeleted: boolean;
  /** obnovit z Koše / smazat natrvalo smí vlastník a admin (jen u receptu v Koši) */
  canRestore: boolean;
}

export interface AccessRecipe {
  id: number;
  user_id: string | null;
  visibility: string;
  /** Koš: povinné, aby žádné volání nezapomnělo odstraněný recept skrýt */
  deleted_at: Date | string | null;
}

export interface AccessViewer {
  id: string;
  isAdmin?: boolean | null;
}

export const NO_ACCESS: RecipeAccess = {
  isOwner: false,
  isEditor: false,
  isAdmin: false,
  canView: false,
  canEdit: false,
  canDelete: false,
  canChangeVisibility: false,
  canManageEditors: false,
  canSeeEditors: false,
  isDeleted: false,
  canRestore: false,
};

/** Čistý výpočet z už známých údajů (bez dotazu do DB). */
export function computeRecipeAccess(
  recipe: Pick<AccessRecipe, "user_id" | "visibility" | "deleted_at">,
  viewer: AccessViewer | null,
  isEditor: boolean
): RecipeAccess {
  const isOwner = Boolean(viewer) && recipe.user_id !== null && recipe.user_id === viewer?.id;
  const isAdmin = Boolean(viewer?.isAdmin);
  const manage = isOwner || isAdmin;
  // Recept v Koši: nikdo ho nevidí; vlastník a admin ho smějí obnovit nebo smazat natrvalo.
  if (recipe.deleted_at) return { ...NO_ACCESS, isOwner, isAdmin, isDeleted: true, canRestore: manage };
  if (!viewer) return { ...NO_ACCESS, canView: recipe.visibility === "public" };
  const canEdit = manage || isEditor;
  return {
    isOwner,
    isEditor,
    isAdmin,
    canView: recipe.visibility === "public" || canEdit,
    canEdit,
    canDelete: manage,
    canChangeVisibility: manage,
    canManageEditors: manage,
    canSeeEditors: canEdit,
    isDeleted: false,
    canRestore: false,
  };
}

export async function isRecipeEditor(recipeId: number, userId: string): Promise<boolean> {
  const res = await pool.query(
    `SELECT 1 FROM recipe_editors WHERE recipe_id = $1 AND user_id = $2 LIMIT 1`,
    [recipeId, userId]
  );
  return (res.rowCount ?? 0) > 0;
}

/** Oprávnění diváka k receptu (jeden dotaz na editory). */
export async function getRecipeAccess(recipe: AccessRecipe, viewer: AccessViewer | null): Promise<RecipeAccess> {
  const isEditor = viewer && recipe.user_id !== viewer.id ? await isRecipeEditor(recipe.id, viewer.id) : false;
  return computeRecipeAccess(recipe, viewer, isEditor);
}

/** Je divák admin? (session nese jen id; příznak je v DB) */
export async function viewerFromUserId(userId: string): Promise<AccessViewer> {
  const res = await pool.query(`SELECT is_admin FROM "user" WHERE id = $1`, [userId]);
  return { id: userId, isAdmin: Boolean(res.rows[0]?.is_admin) };
}

/** Načte recept (id, user_id, visibility, deleted_at) a oprávnění diváka; null = recept neexistuje. Recept v Koši má canView false. */
export async function loadRecipeAccess(
  recipeId: number,
  viewer: AccessViewer
): Promise<{ recipe: AccessRecipe; access: RecipeAccess } | null> {
  const res = await pool.query(
    `SELECT r.id, r.user_id, r.visibility, r.deleted_at,
            EXISTS (SELECT 1 FROM recipe_editors e WHERE e.recipe_id = r.id AND e.user_id = $2) AS is_editor
     FROM recipes r WHERE r.id = $1`,
    [recipeId, viewer.id]
  );
  const row = res.rows[0];
  if (!row) return null;
  const recipe: AccessRecipe = { id: row.id, user_id: row.user_id, visibility: row.visibility, deleted_at: row.deleted_at };
  return { recipe, access: computeRecipeAccess(recipe, viewer, Boolean(row.is_editor)) };
}

/**
 * SQL podmínka „recept vidí účet“ pro syrové dotazy (pool.query).
 * `alias` je alias tabulky recipes, `userParam` zástupný parametr s id účtu, např. "$1".
 * Admin tu záměrně není: seznamy a losování mu cizí soukromé recepty nenabízejí (stejně jako dřív).
 * Recepty v Koši (deleted_at) nevidí nikdo.
 */
export function visibleRecipeSql(alias: string, userParam: string): string {
  return `(${alias}.deleted_at IS NULL AND (${alias}.visibility = 'public' OR ${alias}.user_id = ${userParam} OR EXISTS (SELECT 1 FROM recipe_editors re_vis WHERE re_vis.recipe_id = ${alias}.id AND re_vis.user_id = ${userParam})))`;
}

/** Totéž pro Drizzle dotazy nad tabulkou `recipes` (bez aliasu). */
export function visibleRecipeCondition(userId: string): SQL {
  return sql`(${recipes.deleted_at} IS NULL AND (${recipes.visibility} = 'public' OR ${recipes.user_id} = ${userId} OR EXISTS (SELECT 1 FROM recipe_editors re_vis WHERE re_vis.recipe_id = ${recipes.id} AND re_vis.user_id = ${userId})))`;
}

/**
 * E1: SQL podmínka „účet nemá vlastní kopii tohoto receptu“. Originál, ke kterému
 * má účet kopii, se mu nelosuje a v Líbí se / Dnes / Co máte doma nenabízí
 * (v seznamu receptů zůstává, jen označený). Kopie v Koši se nepočítá.
 */
export function notCopiedByUserSql(alias: string, userParam: string): string {
  return `NOT EXISTS (SELECT 1 FROM recipes cp_own WHERE cp_own.copied_from = ${alias}.id AND cp_own.user_id = ${userParam} AND cp_own.deleted_at IS NULL)`;
}
