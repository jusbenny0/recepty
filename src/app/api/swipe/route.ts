import { NextResponse } from "next/server";
import { pool } from "@/db";
import { NO_STORE, badRequest, loadApiRecipes, parseIdList, parseIntParam, requireApiUser, serverError } from "@/lib/appka-api";
import { notCopiedByUserSql, visibleRecipeSql } from "@/lib/recipe-access";

export const dynamic = "force-dynamic";

const SCOPES = ["new", "nope", "all"] as const;

/**
 * GET /api/swipe — karty „Líbí se“ (plán 6.7).
 * Parametry: limit (1–50, výchozí 20), scope (new | nope | all), exclude (už načtené).
 * Všechny viditelné recepty včetně polévek, náhodné pořadí; bez originálů, ke kterým má účet kopii (E1).
 */
export async function GET(request: Request) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const sp = new URL(request.url).searchParams;
  const limit = parseIntParam(sp.get("limit"), 20, 1, 50);
  if (limit === null) return badRequest("Neplatný počet karet.");
  const scope = (sp.get("scope") ?? "new").trim() as (typeof SCOPES)[number];
  if (!SCOPES.includes(scope)) return badRequest("Neplatný výběr karet.");
  const exclude = parseIdList(sp.get("exclude"), 500);
  if (exclude === null) return badRequest("Neplatný seznam vynechaných receptů.");

  const scopeSql =
    scope === "new" ? "AND p.decision IS NULL" : scope === "nope" ? "AND p.decision = 'nope'" : "";

  try {
    const base = `
      WITH pref AS (
        SELECT DISTINCT ON (recipe_id) recipe_id, decision
        FROM recipe_decisions
        WHERE user_id = $1 AND decision IN ('like', 'nope')
        ORDER BY recipe_id, created_at DESC, id DESC
      )
      SELECT r.id
      FROM recipes r
      LEFT JOIN pref p ON p.recipe_id = r.id
      WHERE ${visibleRecipeSql("r", "$1")}
        AND ${notCopiedByUserSql("r", "$1")}
        AND NOT (r.id = ANY($2::int[]))
        ${scopeSql}`;
    const [picked, inScope, total] = await Promise.all([
      pool.query(`${base} ORDER BY random() LIMIT $3`, [user.id, exclude, limit]),
      pool.query(`SELECT count(*)::int AS n FROM (${base}) x`, [user.id, exclude]),
      pool.query(`SELECT count(*)::int AS n FROM recipes r WHERE ${visibleRecipeSql("r", "$1")} AND ${notCopiedByUserSql("r", "$1")}`, [user.id]),
    ]);
    const ids: number[] = picked.rows.map((r) => r.id);
    const items = await loadApiRecipes(ids, user.id, new Date());
    return NextResponse.json(
      { items, remaining: Math.max(0, inScope.rows[0].n - items.length), total: total.rows[0].n },
      { headers: NO_STORE }
    );
  } catch (err) {
    console.error("GET /api/swipe error:", err);
    return serverError();
  }
}
