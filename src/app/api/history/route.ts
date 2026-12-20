import { NextResponse } from "next/server";
import { pool } from "@/db";
import { NO_STORE, badRequest, parseIntParam, requireApiUser, serverError } from "@/lib/appka-api";
import { COOKING, pragueDate } from "@/lib/cooking";
import { householdDecisionSql, visibleRecipeSql } from "@/lib/recipe-access";

export const dynamic = "force-dynamic";

/**
 * GET /api/history — co se vařilo (plán 6.8). Jen decision = 'cook'.
 * Parametry: limit (1–100, výchozí 30), before (ISO čas; vrátí starší).
 * Rozsah podle COOLDOWN_SCOPE: domácnost = moje záznamy a záznamy spolučlenů skupiny receptu (D2), u receptů, které vidím.
 */
export async function GET(request: Request) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const sp = new URL(request.url).searchParams;
  const limit = parseIntParam(sp.get("limit"), 30, 1, 100);
  if (limit === null) return badRequest("Neplatný počet záznamů.");
  const rawBefore = sp.get("before");
  let before: Date | null = null;
  if (rawBefore) {
    before = new Date(rawBefore);
    if (Number.isNaN(before.getTime())) return badRequest("Neplatný čas.");
  }

  const scopeSql = COOKING.COOLDOWN_SCOPE === "user" ? "AND d.user_id = $1" : `AND ${householdDecisionSql("d", "$1")}`;

  try {
    const res = await pool.query(
      `SELECT d.id AS decision_id, d.created_at, d.user_id,
              coalesce(u.display_username, u.username, u.name) AS by_name,
              r.id AS recipe_id, r.title, r.photo_key, r.photo_placeholder
       FROM recipe_decisions d
       JOIN recipes r ON r.id = d.recipe_id
       JOIN "user" u ON u.id = d.user_id
       WHERE d.decision = 'cook'
         AND ${visibleRecipeSql("r", "$1")}
         ${scopeSql}
         AND ($2::timestamptz IS NULL OR d.created_at < $2::timestamptz)
       ORDER BY d.created_at DESC, d.id DESC
       LIMIT $3`,
      [user.id, before ? before.toISOString() : null, limit + 1]
    );
    const rows = res.rows.slice(0, limit);
    const items = rows.map((r) => {
      const at = new Date(r.created_at);
      return {
        decision_id: r.decision_id,
        cooked_at: at.toISOString(),
        date: pragueDate(at),
        by: r.by_name,
        by_me: r.user_id === user.id,
        recipe: { id: r.recipe_id, title: r.title, photo_key: r.photo_key, photo_placeholder: Boolean(r.photo_placeholder) },
      };
    });
    const nextBefore = res.rows.length > limit && items.length > 0 ? items[items.length - 1].cooked_at : null;
    return NextResponse.json({ items, next_before: nextBefore }, { headers: NO_STORE });
  } catch (err) {
    console.error("GET /api/history error:", err);
    return serverError();
  }
}
