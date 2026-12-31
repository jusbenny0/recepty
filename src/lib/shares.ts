import { ulozeneSuroviny } from "./suroviny-vstup";
import { ulozeneVazby } from "./vazby-kroku";
/**
 * Sdílecí odkazy /s/<token> (plán 5.8, 6.13).
 * Nejvýš jeden platný odkaz na recept; zrušení = revoked_at, nic se nemaže.
 */
import { randomBytes } from "crypto";
import { pool } from "@/db";
import { resolveAuthBaseUrl } from "@/lib/auth-origins";

export interface ShareInfo {
  url: string;
  can_revoke: boolean;
}

export function shareUrl(token: string): string {
  return `${resolveAuthBaseUrl()}/s/${token}`;
}

export function newShareToken(): string {
  return randomBytes(16).toString("base64url"); // 128 bitů, 22 znaků
}

interface Viewer {
  userId: string;
  isAdmin: boolean;
  isOwner: boolean;
}

// Stejná práva jako canShare. Autor odkazu i členství se hodnotí při každém čtení.
const platny = `s.revoked_at IS NULL AND r.deleted_at IS NULL AND r.visibility IN ('group','public')
  AND EXISTS (SELECT 1 FROM "user" u WHERE u.id = s.created_by AND
    (u.is_admin OR u.id = r.user_id OR EXISTS (
      SELECT 1 FROM group_members m WHERE m.group_id = r.group_id AND m.user_id = u.id)))`;

/** Platný odkaz receptu, nebo null. */
export async function getActiveShare(recipeId: number, client: Pick<typeof pool, "query"> = pool): Promise<{ id: number; token: string; created_by: string | null } | null> {
  const res = await client.query(
    `SELECT s.id, s.token, s.created_by FROM recipe_shares s JOIN recipes r ON r.id = s.recipe_id WHERE s.recipe_id = $1 AND ${platny} LIMIT 1`,
    [recipeId]
  );
  return res.rows[0] ?? null;
}

/** Pro detail receptu (6.10): { url, can_revoke } nebo null. */
export async function getShareInfo(recipeId: number, viewer: Viewer, client: Pick<typeof pool, "query"> = pool): Promise<ShareInfo | null> {
  const s = await getActiveShare(recipeId, client);
  if (!s) return null;
  return {
    url: shareUrl(s.token),
    can_revoke: viewer.isAdmin || viewer.isOwner || s.created_by === viewer.userId,
  };
}

/**
 * Vytvoří odkaz, nebo vrátí existující platný (created: false).
 * Souběh dvou vytvoření řeší částečný unikátní index (druhý vrátí vítěze).
 */
export async function createShare(recipeId: number, userId: string): Promise<{ token: string; created: boolean }> {
  const existing = await getActiveShare(recipeId);
  if (existing) return { token: existing.token, created: false };
  await pool.query(`UPDATE recipe_shares s SET revoked_at = now() FROM recipes r
    WHERE s.recipe_id = $1 AND r.id = s.recipe_id AND s.revoked_at IS NULL AND NOT (${platny})`, [recipeId]);
  const token = newShareToken();
  const ins = await pool.query(
    `INSERT INTO recipe_shares (recipe_id, token, created_by) VALUES ($1, $2, $3)
     ON CONFLICT DO NOTHING RETURNING token`,
    [recipeId, token, userId]
  );
  if (ins.rows[0]) return { token: ins.rows[0].token, created: true };
  const again = await getActiveShare(recipeId);
  if (!again) throw new Error("Sdílecí odkaz se nepodařilo vytvořit.");
  return { token: again.token, created: false };
}

/** Nezrušený odkaz, i když zrovna neplatí (autor odešel ze skupiny): i ten musí jít zrušit. */
export async function getUnrevokedShare(recipeId: number): Promise<{ created_by: string | null } | null> {
  const res = await pool.query(`SELECT created_by FROM recipe_shares WHERE recipe_id = $1 AND revoked_at IS NULL LIMIT 1`, [recipeId]);
  return res.rows[0] ?? null;
}

/** Zruší odkaz (nastaví revoked_at). Vrací, jestli nějaký byl. */
export async function revokeShare(recipeId: number, client: Pick<typeof pool, "query"> = pool): Promise<boolean> {
  const res = await client.query(
    `UPDATE recipe_shares SET revoked_at = now() WHERE recipe_id = $1 AND revoked_at IS NULL`,
    [recipeId]
  );
  return (res.rowCount ?? 0) > 0;
}

/** Recept pro veřejnou stránku podle platného tokenu (neznámý, zrušený i recept v Koši → null). */
export async function getSharedRecipe(token: string) {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  const res = await pool.query(
    `SELECT r.id, r.title, r.description, r.ingredients, r.instructions, r.step_ingredients, r.servings, r.prep_minutes,
            r.photo_key, r.photo_placeholder, r.photo_source, r.photo_credit, r.visibility, r.tags
     FROM recipe_shares s
     JOIN recipes r ON r.id = s.recipe_id
     WHERE s.token = $1 AND ${platny}
     LIMIT 1`,
    [token]
  );
  const row = res.rows[0];
  return row ? { ...row, ingredients: ulozeneSuroviny(row.ingredients), step_ingredients: ulozeneVazby(row.step_ingredients) } : null;
}
