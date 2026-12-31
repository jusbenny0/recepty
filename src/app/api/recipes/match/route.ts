import { NextResponse } from "next/server";
import { visibleRecipeSql } from "@/lib/recipe-access";
import { pool } from "@/db";
import { NO_STORE, badRequest, parseHaveParam, parseTag, requireApiUser, serverError } from "@/lib/appka-api";
import { COOKING, EMPTY_COOKING, getCookingInfo, getLunchCandidates, inCooldown, type LunchCandidate } from "@/lib/cooking";
import {
  commonIngredients,
  completions,
  indexRecipes,
  matchRecipes,
  parseHave,
  type RecipeMatch,
} from "@/lib/ingredient-match";
import { compareRecipeTitles } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * GET /api/recipes/match — obrazovka „Co máte doma“ (plán 6.6, 5.7).
 * Parametry: have (suroviny oddělené čárkou), q (rozepsané slovo), tag (výchozí obed).
 */
export async function GET(request: Request) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const sp = new URL(request.url).searchParams;
  const tag = parseTag(sp, COOKING.DEFAULT_TAG);
  if (tag === null) return badRequest("Neplatný štítek.");
  const haveItems = parseHaveParam(sp);
  if (haveItems === null) return badRequest("Surovin je moc nebo jsou moc dlouhé (nejvýš 10 po 40 znacích).");
  const q = (sp.get("q") ?? "").trim();
  if (q.length > 40) return badRequest("Hledané slovo je moc dlouhé.");

  try {
    const now = new Date();
    const candidates = await getLunchCandidates(user.id, tag, now);
    const index = indexRecipes(candidates);
    const terms = parseHave(haveItems);
    const match = terms.length > 0 ? matchRecipes<LunchCandidate>(terms, index) : null;
    if (match) for (const t of match.terms) if (!t.known) console.info(`[doma] bez shody: "${t.input}"`);

    const matching = match?.matching ?? [];
    const nearestMatches = match?.nearest?.recipes ?? [];

    // názvy a fotky jen pro recepty, které se vrací
    const ids = [...new Set([...matching, ...nearestMatches].map((m) => m.recipe.id))];
    const meta = new Map<number, { title: string; photo_key: string; photo_placeholder: boolean }>();
    if (ids.length > 0) {
      const res = await pool.query(
        `SELECT id, title, photo_key, photo_placeholder FROM recipes r WHERE r.id = ANY($1::int[]) AND ${visibleRecipeSql("r", "$2")}`,
        [ids, user.id]
      );
      for (const r of res.rows) meta.set(r.id, { title: r.title, photo_key: r.photo_key, photo_placeholder: Boolean(r.photo_placeholder) });
    }
    const cooking = await getCookingInfo(ids, user.id, now);

    const shape = (list: RecipeMatch<LunchCandidate>[]) =>
      list
        .filter((m) => meta.has(m.recipe.id))
        .map((m) => ({
          id: m.recipe.id,
          title: meta.get(m.recipe.id)?.title ?? "",
          photo_key: meta.get(m.recipe.id)?.photo_key ?? "",
          photo_placeholder: meta.get(m.recipe.id)?.photo_placeholder ?? false,
          matched: m.matched,
          missing: m.missing,
          cooking: cooking.get(m.recipe.id) ?? { ...EMPTY_COOKING },
          _cool: inCooldown(m.recipe),
        }))
        // mimo lhůtu první, v lhůtě na konci; uvnitř podle abecedy
        .sort((a, b) => Number(a._cool) - Number(b._cool) || compareRecipeTitles(a.title, b.title))
        .map(({ _cool, ...rest }) => {
          void _cool;
          return rest;
        });

    const counted = match ? matching.map((m) => m.recipe) : candidates;
    const counts = {
      matching: counted.length,
      available: counted.filter((c) => !inCooldown(c)).length,
    };

    // často používané: z vyhovujících receptů (společný výskyt), jinak ze všech
    const selectedKeys = (match?.terms ?? []).filter((t) => t.known).flatMap((t) => t.keys);
    const commonSource = match && matching.length > 0 ? index.filter((r) => matching.some((m) => m.recipe.id === r.recipe.id)) : index;
    const common = commonIngredients(commonSource, selectedKeys, 6);

    return NextResponse.json(
      {
        terms: (match?.terms ?? []).map((t) => ({ input: t.input, key: t.key, label: t.label, known: t.known })),
        recipes: shape(matching),
        counts,
        nearest: match && matching.length === 0 && match.nearest ? { matched: match.nearest.matched, recipes: shape(nearestMatches) } : null,
        common,
        completions: q ? completions(q, index, 6) : [],
      },
      { headers: NO_STORE }
    );
  } catch (err) {
    console.error("GET /api/recipes/match error:", err);
    return serverError();
  }
}
