import { NextResponse } from "next/server";
import {
  NO_STORE,
  apiError,
  badRequest,
  loadApiRecipe,
  parseHaveParam,
  parseId,
  parseIdList,
  parseTag,
  requireApiUser,
  serverError,
} from "@/lib/appka-api";
import { COOKING, getLunchCandidates, getTodayCook, inCooldown, isPragueSunday, pickLunch, type LunchCandidate } from "@/lib/cooking";
import { matchRecipes, parseHave } from "@/lib/ingredient-match";

export const dynamic = "force-dynamic";

/**
 * GET /api/recipes/random — „Dnes vařím“: jeden oběd mimo ochrannou lhůtu (plán 6.4, 5.4, 5.7).
 * Parametry: tag, exclude, prefer, have, skip_today.
 */
export async function GET(request: Request) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const sp = new URL(request.url).searchParams;
  const tag = parseTag(sp, COOKING.DEFAULT_TAG);
  if (tag === null) return badRequest("Neplatný štítek.");
  const exclude = parseIdList(sp.get("exclude"), 200);
  if (exclude === null) return badRequest("Neplatný seznam vynechaných receptů.");
  const rawPrefer = sp.get("prefer");
  const prefer = rawPrefer ? parseId(rawPrefer) : null;
  if (rawPrefer && prefer === null) return badRequest("Neplatné číslo receptu.");
  const haveItems = parseHaveParam(sp);
  if (haveItems === null) return badRequest("Surovin je moc nebo jsou moc dlouhé (nejvýš 10 po 40 znacích).");
  const skipToday = sp.get("skip_today") === "1";

  try {
    const now = new Date();

    if (!skipToday) {
      const today = await getTodayCook(user.id, tag, now);
      if (today) {
        const recipe = await loadApiRecipe(today.recipe_id, user.id, now);
        if (recipe) {
          const all = await getLunchCandidates(user.id, tag, now);
          const pool = { total: all.length, available: all.filter((c) => !inCooldown(c)).length };
          return NextResponse.json(
            { state: "cooking_today", decision_id: today.decision_id, fallback: null, pool, have: null, recipe },
            { headers: NO_STORE }
          );
        }
      }
    }

    let candidates: LunchCandidate[] = await getLunchCandidates(user.id, tag, now);
    let have: null | {
      terms: { input: string; key: string; label: string; known: boolean }[];
      matching: number;
      available: number;
      relaxed: null | { kind: "partial"; missing: string[] };
    } = null;
    let nearestMissing: Map<number, string[]> | null = null;

    if (haveItems.length > 0) {
      const terms = parseHave(haveItems);
      const match = matchRecipes(terms, candidates);
      const termsOut = match.terms.map((t) => ({ input: t.input, key: t.key, label: t.label, known: t.known }));
      for (const t of match.terms) if (!t.known) console.info(`[doma] bez shody: "${t.input}"`);
      const pool = match.matching.length > 0 ? match.matching : (match.nearest?.recipes ?? []);
      if (pool.length === 0) {
        return apiError(404, "no_match", "S tím, co máte doma, žádný recept nemáme.", { have: { terms: termsOut } });
      }
      candidates = pool.map((m) => m.recipe);
      if (match.matching.length === 0) nearestMissing = new Map(pool.map((m) => [m.recipe.id, m.missing]));
      have = {
        terms: termsOut,
        matching: match.matching.length,
        available: 0,
        relaxed: null,
      };
    }

    const pick = pickLunch(candidates, {
      exclude,
      prefer,
      rng: Math.random,
      isSunday: isPragueSunday(now),
    });
    if (pick.kind === "none") {
      return apiError(404, "no_recipes", "Zatím tu není žádný oběd.");
    }

    if (have) {
      have.available = pick.pool.available;
      if (nearestMissing) have.relaxed = { kind: "partial", missing: nearestMissing.get(pick.candidate.id) ?? [] };
    }

    const recipe = await loadApiRecipe(pick.candidate.id, user.id, now);
    if (!recipe) return apiError(404, "not_found", "Recept nebyl nalezen.");

    return NextResponse.json(
      { state: "suggestion", decision_id: null, fallback: pick.fallback, pool: pick.pool, have, recipe },
      { headers: NO_STORE }
    );
  } catch (err) {
    console.error("GET /api/recipes/random error:", err);
    return serverError();
  }
}
