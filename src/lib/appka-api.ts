import { ulozeneSuroviny } from "./suroviny-vstup";
import { ulozeneVazby } from "./vazby-kroku";
import { validTag } from "@/lib/tag-labels";
/**
 * Společné kousky nových API rout pro mobilní appku (plán kap. 6.1):
 * chyby `{ error, code }`, přihlášení, kontrola parametrů a tvar receptu (6.4 „recipe“).
 */
import type { VazbyKroku } from "@/lib/vazby-kroku";
import { NextResponse } from "next/server";
import { pool } from "@/db";
import type { Ingredient } from "@/db/schema";
import { requireAuthorizedSession } from "@/lib/auth-access";
import { visibleRecipeSql } from "@/lib/recipe-access";
import { getCookingInfo, getPreferences, EMPTY_COOKING, type CookingInfo } from "@/lib/cooking";
import { SkupinaChyba } from "@/lib/skupiny";
import { listPhotosFor } from "@/lib/recipe-photos";
import type { RecipePhoto } from "@/lib/photo-utils";

export const NO_STORE = { "Cache-Control": "no-store" };

export function apiError(status: number, code: string, error: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error, code, ...extra }, { status, headers: NO_STORE });
}

export const badRequest = (error = "Neplatný požadavek.") => apiError(400, "bad_request", error);
export const notFound = (error = "Recept nebyl nalezen.") => apiError(404, "not_found", error);
export const serverError = (error = "Na serveru se něco pokazilo. Zkuste to prosím znovu.") =>
  apiError(500, "server_error", error);

export interface ApiUser {
  id: string;
  isAdmin: boolean;
  displayUsername: string | null;
  username: string | null;
}

/** Přihlášený účet (cookie i Bearer), nebo hotová chybová odpověď 401 / 403. */
export async function requireApiUser(): Promise<{ user: ApiUser } | { response: NextResponse }> {
  try {
    const { user } = await requireAuthorizedSession();
    return { user: { id: user.id, isAdmin: user.isAdmin, displayUsername: user.displayUsername, username: user.username } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "Nejprve si musíte nastavit heslo.") {
      return { response: NextResponse.json({ error: "Vyžadována změna hesla" }, { status: 403, headers: NO_STORE }) };
    }
    return { response: NextResponse.json({ error: "Vyžadováno přihlášení (Unauthorized)" }, { status: 401, headers: NO_STORE }) };
  }
}

// ───────────────────────── parametry ─────────────────────────

export function parseId(raw: string | null | undefined): number | null {
  if (!raw || !/^\d{1,9}$/.test(raw)) return null;
  const n = Number(raw);
  return n > 0 ? n : null;
}

/** "1,2,3" → [1,2,3]; neplatné nebo víc než `max` → null. Prázdné → []. */
export function parseIdList(raw: string | null, max: number): number[] | null {
  if (!raw || !raw.trim()) return [];
  const parts = raw.split(",").map((s) => s.trim()).filter((s) => s.length > 0);
  if (parts.length > max) return null;
  const ids: number[] = [];
  for (const p of parts) {
    const id = parseId(p);
    if (id === null) return null;
    ids.push(id);
  }
  return ids;
}

export const HAVE_MAX_ITEMS = 10;
export const HAVE_MAX_LEN = 40;

/** Parametr `have` (čárkami oddělené suroviny): nejvýš 10 položek po 40 znacích; null = neplatné. */
export function parseHaveParam(sp: URLSearchParams): string[] | null {
  const raw = sp.getAll("have").join(",");
  const items = raw.split(",").map((s) => s.trim()).filter((s) => s.length > 0);
  if (items.length > HAVE_MAX_ITEMS) return null;
  if (items.some((s) => s.length > HAVE_MAX_LEN)) return null;
  return items;
}

export function parseTag(sp: URLSearchParams, fallback: string): string | null {
  const tag = (sp.get("tag") ?? "").trim() || fallback;
  return validTag(tag) ? tag : null;
}

/** Celé číslo v rozsahu, chybějící → výchozí, neplatné → null. */
export function parseIntParam(raw: string | null, def: number, min: number, max: number): number | null {
  if (raw === null || raw.trim() === "") return def;
  if (!/^\d+$/.test(raw.trim())) return null;
  const n = Number(raw.trim());
  return n >= min && n <= max ? n : null;
}

// ───────────────────────── tvar receptu ─────────────────────────

export interface ApiRecipe {
  id: number;
  title: string;
  description: string | null;
  ingredients: Ingredient[];
  instructions: string;
  /** ruční suroviny u kroků (lib/vazby-kroku.ts); null = automatický odhad */
  step_ingredients: VazbyKroku | null;
  photo_key: string;
  photo_placeholder: boolean;
  /** stránka zdroje fotky doplněné z webu a „autor, licence“; jinak null */
  photo_source: string | null;
  photo_credit: string | null;
  /** všechny fotky, hlavní první; recept se zástupným obrázkem má prázdný seznam */
  photos: RecipePhoto[];
  tags: string[];
  servings: number;
  prep_minutes: number | null;
  is_favorite: boolean;
  user_id: string | null;
  visibility: string;
  created_at: string;
  updated_at: string;
  my_preference: "like" | "nope" | null;
  cooking: CookingInfo;
}

/**
 * Celé recepty ve tvaru 6.4 „recipe“ (jen viditelné: public, vlastní a editované).
 * Pořadí odpovídá `ids`; neviditelné a neexistující vynechá.
 */
export async function loadApiRecipes(ids: number[], userId: string, now: Date): Promise<ApiRecipe[]> {
  if (ids.length === 0) return [];
  const res = await pool.query(
    `SELECT r.id, r.title, r.description, r.ingredients, r.instructions, r.step_ingredients, r.photo_key, r.photo_placeholder, r.photo_source, r.photo_credit,
            r.tags, r.servings, r.prep_minutes, r.user_id, r.visibility, r.created_at, r.updated_at,
            (f.id IS NOT NULL) AS is_favorite
     FROM recipes r
     LEFT JOIN user_favorites f ON f.recipe_id = r.id AND f.user_id = $2
     WHERE r.id = ANY($1::int[]) AND ${visibleRecipeSql("r", "$2")}`,
    [ids, userId]
  );
  const [cooking, prefs, photos] = await Promise.all([
    getCookingInfo(ids, userId, now),
    getPreferences(ids, userId),
    listPhotosFor(res.rows.map((r) => r.id)),
  ]);
  const byId = new Map<number, ApiRecipe>();
  for (const r of res.rows) {
    byId.set(r.id, {
      id: r.id,
      title: r.title,
      description: r.description,
      ingredients: ulozeneSuroviny(r.ingredients),
      instructions: r.instructions,
      step_ingredients: ulozeneVazby(r.step_ingredients),
      photo_key: r.photo_key,
      photo_placeholder: Boolean(r.photo_placeholder),
      photo_source: r.photo_source ?? null,
      photo_credit: r.photo_credit ?? null,
      photos: photos.get(r.id) ?? [],
      tags: r.tags ?? [],
      servings: r.servings,
      prep_minutes: r.prep_minutes,
      is_favorite: Boolean(r.is_favorite),
      user_id: r.user_id,
      visibility: r.visibility,
      created_at: new Date(r.created_at).toISOString(),
      updated_at: new Date(r.updated_at).toISOString(),
      my_preference: prefs.get(r.id) ?? null,
      cooking: cooking.get(r.id) ?? { ...EMPTY_COOKING },
    });
  }
  return ids.map((id) => byId.get(id)).filter((r): r is ApiRecipe => Boolean(r));
}

export async function loadApiRecipe(id: number, userId: string, now: Date): Promise<ApiRecipe | null> {
  return (await loadApiRecipes([id], userId, now))[0] ?? null;
}

// ───────────────────────── skupiny (D5) ─────────────────────────

/** Chyba ze src/lib/skupiny.ts → `{ error, code }` se správným stavem; cokoli jiného → 500 (zaloguje se). */
export function skupinaErrorResponse(err: unknown, kde: string) {
  if (err instanceof SkupinaChyba) return apiError(err.status, err.code, err.message);
  console.error(`${kde} error:`, err);
  return serverError();
}

/** Tělo požadavku jako JSON objekt (nevalidní / chybějící → {}). */
export async function jsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
