/**
 * Hledání receptů podle surovin, které má uživatelka doma (plán 5.7).
 * Čisté funkce bez DB a bez DOM: testuje je scripts/test-ingredients.ts,
 * používají je GET /api/recipes/random?have= a GET /api/recipes/match.
 *
 * Postup: text → suroviny → slova (bez diakritiky, čísel, jednotek a výplně)
 * → kanonický klíč (slovník INGREDIENT_GROUPS, jinak stemmer stemCs).
 * Klíče receptu se berou jen ze surovin receptu, ne z názvu ani postupu.
 */
import { normalizeText } from "@/lib/utils";
import { UNITS, jeNadpis } from "@/lib/ingredients";
import {
  FILLER_WORDS,
  GENERIC_WORDS,
  INGREDIENT_GROUPS,
  MEAT_KEYS,
  OFFAL_WORDS,
  SPICE_PAPRIKA,
  SPICE_QUALIFIERS,
  STAPLES,
  TAG_FALLBACK,
  type IngredientGroup,
} from "@/lib/ingredient-aliases";

// ───────────────────────── tabulky ─────────────────────────

const FORM_TO_GROUP = new Map<string, IngredientGroup>();
for (const g of INGREDIENT_GROUPS) for (const f of g.forms) FORM_TO_GROUP.set(f, g);
const GROUP_BY_KEY = new Map<string, IngredientGroup>(INGREDIENT_GROUPS.map((g) => [g.key, g]));

const UNIT_WORDS = new Set(UNITS.map((u) => normalizeText(u)));
const FILLERS = new Set(FILLER_WORDS);
const GENERIC = new Set(GENERIC_WORDS);
const SPICE_Q = new Set(SPICE_QUALIFIERS);
const OFFAL = new Set(OFFAL_WORDS);
const MEAT = new Set(MEAT_KEYS);

const ENDINGS = [
  "ovych", "ovymi", "ovemu", "oveho", "ovou", "ovym", "ovem", "ove", "ovy", "ova",
  "ami", "emi", "ych", "ymi", "iho", "imu", "ich", "imi", "eho", "emu", "ech", "ach",
  "ou", "em", "im", "ym", "um",
  "y", "a", "e", "i", "u", "o",
].sort((a, b) => b.length - a.length);

// ───────────────────────── slova a klíče ─────────────────────────

/** Jednoduchý český stemmer (vstup bez diakritiky): odtrhne nejdelší koncovku, zbudou aspoň 3 znaky. */
export function stemCs(w: string): string {
  if (w.length <= 3) return w;
  for (const end of ENDINGS) {
    if (w.endsWith(end) && w.length - end.length >= 3) return w.slice(0, w.length - end.length);
  }
  return w;
}

/** Kanonický klíč slova: klíč skupiny ze slovníku, jinak stemCs. */
export function canon(word: string): string {
  return FORM_TO_GROUP.get(word)?.key ?? stemCs(word);
}

/**
 * Klíče slov jedné suroviny se slovními spojeními (F9), stejně pro zadání i pro recept:
 * „sladká / uzená / mletá paprika“ → jen klíč koření (SPICE_PAPRIKA), ne zelenina paprika;
 * „hovězí játra / kosti / dršťky“, „vepřová plíce“ → bez klíče masa („bez kosti“ maso nechá).
 */
export function phraseKeys(ws: string[]): string[] {
  const keys = ws.map(canon);
  const spice = keys.includes("paprika") && ws.some((w) => SPICE_Q.has(w));
  const offal = ws.some((w, i) => OFFAL.has(w) && ws[i - 1] !== "bez");
  const out: string[] = [];
  ws.forEach((w, i) => {
    if (spice && (keys[i] === "paprika" || SPICE_Q.has(w))) out.push(SPICE_PAPRIKA.key);
    else if (!(offal && MEAT.has(keys[i]))) out.push(keys[i]);
  });
  return [...new Set(out)];
}

/** Rozdělí volný text na jednotlivé suroviny (čárka, středník, nový řádek, „a“, „i“, „nebo“, „plus“). */
export function splitTerms(text: string): string[] {
  return text
    .split(/[,;\n]+|\s+(?:a|i|nebo|plus)\s+/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Slova jedné suroviny bez diakritiky, čísel, jednotek a výplňových slov. */
export function words(text: string): string[] {
  return normalizeText(text)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 0)
    .filter((w) => !/\d/.test(w))
    .filter((w) => !UNIT_WORDS.has(w) && !FILLERS.has(w));
}

/** Rozdělí text na suroviny a ty na slova (plán 5.7 bod 1). */
export function tokenize(text: string): string[][] {
  return splitTerms(text)
    .map(words)
    .filter((ws) => ws.length > 0);
}

// ───────────────────────── zadané suroviny ─────────────────────────

export interface Term {
  input: string;
  /** Klíče slov po vyhození obecných slov (když by nezbylo nic, obecná zůstanou). */
  keys: string[];
  /** Štítek, se kterým se surovina porovná, když obsahuje jen obecné slovo („maso“ → maso). */
  tag: string | null;
  /** Klíč pro odpověď API (skupina ze slovníku, jinak klíče spojené mezerou). */
  key: string;
  label: string;
}

export function parseTerm(input: string): Term | null {
  const ws = words(input);
  if (ws.length === 0) return null;
  const specific = ws.filter((w) => !GENERIC.has(w));
  const used = specific.length > 0 ? specific : ws;
  const keys = phraseKeys(used);
  const tag = specific.length === 0 && ws.length === 1 ? (TAG_FALLBACK[ws[0]] ?? null) : null;
  const group = keys.length === 1 ? (GROUP_BY_KEY.get(keys[0]) ?? (keys[0] === SPICE_PAPRIKA.key ? SPICE_PAPRIKA : undefined)) : undefined;
  return {
    input: input.trim(),
    keys,
    tag,
    key: group?.key ?? keys.join(" "),
    label: group?.label ?? input.trim().toLowerCase(),
  };
}

/**
 * Zadání z `have` (pole položek z URL, nebo jeden volný text) → seznam surovin.
 * Duplicitní suroviny (stejné klíče) se sloučí.
 */
export function parseHave(input: string | string[]): Term[] {
  const parts = (Array.isArray(input) ? input : [input]).flatMap(splitTerms);
  const out: Term[] = [];
  const seen = new Set<string>();
  for (const p of parts) {
    const t = parseTerm(p);
    if (!t) continue;
    const id = `${t.tag ?? ""}|${t.keys.join(" ")}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(t);
  }
  return out;
}

// ───────────────────────── recepty ─────────────────────────

export interface MatchableRecipe {
  id: number;
  tags: string[];
  ingredients: { name: string }[];
}

export interface IndexedRecipe<R extends MatchableRecipe = MatchableRecipe> {
  recipe: R;
  keys: Set<string>;
  tags: Set<string>;
}

/** Klíče receptu: jen ze surovin (plán 5.7 bod 3). */
export function recipeKeys(recipe: { ingredients: { name: string }[] }): Set<string> {
  const keys = new Set<string>();
  for (const ing of recipe.ingredients ?? []) {
    if (jeNadpis(ing)) continue; // nadpis skupiny („Krém:“) není surovina
    for (const k of phraseKeys(words(ing?.name ?? ""))) keys.add(k);
  }
  return keys;
}

export function indexRecipes<R extends MatchableRecipe>(recipes: R[]): IndexedRecipe<R>[] {
  return recipes.map((recipe) => ({
    recipe,
    keys: recipeKeys(recipe),
    tags: new Set((recipe.tags ?? []).map((t) => normalizeText(t))),
  }));
}

/** Klíč k je v receptu: shoda, nebo oba aspoň 4 znaky a jeden je předponou druhého. */
export function keyInRecipe(k: string, keys: Set<string>): boolean {
  if (keys.has(k)) return true;
  if (k.length < 4) return false;
  for (const r of keys) {
    if (r.length >= 4 && (r.startsWith(k) || k.startsWith(r))) return true;
  }
  return false;
}

export function termMatches(term: Term, rec: IndexedRecipe): boolean {
  if (term.tag) return rec.tags.has(term.tag);
  return term.keys.every((k) => keyInRecipe(k, rec.keys));
}

export interface TermResult extends Term {
  known: boolean;
}

export interface RecipeMatch<R extends MatchableRecipe = MatchableRecipe> {
  recipe: R;
  /** klíče (Term.key) zadaných surovin, které recept má */
  matched: string[];
  /** popisky (Term.label) známých surovin, které recept nemá */
  missing: string[];
}

export interface MatchResult<R extends MatchableRecipe = MatchableRecipe> {
  terms: TermResult[];
  /** recepty, které mají všechny známé suroviny */
  matching: RecipeMatch<R>[];
  /** když matching je prázdné: recepty s největším počtem shod (> 0) */
  nearest: { matched: number; recipes: RecipeMatch<R>[] } | null;
}

/**
 * Průnik zadaných surovin nad recepty (plán 5.7 body 4–5).
 * Neznámé suroviny (neodpovídají žádnému receptu) se do průniku nepočítají.
 * Bez známé suroviny je matching i nearest prázdné.
 */
export function matchRecipes<R extends MatchableRecipe>(terms: Term[], recipes: R[] | IndexedRecipe<R>[]): MatchResult<R> {
  const index: IndexedRecipe<R>[] =
    recipes.length > 0 && "keys" in (recipes[0] as object) && (recipes[0] as IndexedRecipe<R>).keys instanceof Set
      ? (recipes as IndexedRecipe<R>[])
      : indexRecipes(recipes as R[]);
  const hits = index.map((rec) => terms.map((t) => termMatches(t, rec)));
  const termResults: TermResult[] = terms.map((t, i) => ({ ...t, known: hits.some((h) => h[i]) }));
  const knownIdx = termResults.map((t, i) => (t.known ? i : -1)).filter((i) => i >= 0);
  if (knownIdx.length === 0) return { terms: termResults, matching: [], nearest: null };

  const build = (j: number): RecipeMatch<R> => ({
    recipe: index[j].recipe,
    matched: knownIdx.filter((i) => hits[j][i]).map((i) => terms[i].key),
    missing: knownIdx.filter((i) => !hits[j][i]).map((i) => terms[i].label),
  });

  const matching: RecipeMatch<R>[] = [];
  for (let j = 0; j < index.length; j++) {
    if (knownIdx.every((i) => hits[j][i])) matching.push(build(j));
  }
  if (matching.length > 0) return { terms: termResults, matching, nearest: null };

  let best = 0;
  for (let j = 0; j < index.length; j++) best = Math.max(best, knownIdx.filter((i) => hits[j][i]).length);
  const nearest = best > 0
    ? { matched: best, recipes: index.map((_, j) => j).filter((j) => knownIdx.filter((i) => hits[j][i]).length === best).map(build) }
    : null;
  return { terms: termResults, matching, nearest };
}

// ───────────────────────── často používané a dokončování ─────────────────────────

export interface IngredientSuggestion {
  key: string;
  label: string;
  count: number;
}

const STAPLE_KEYS = new Set(STAPLES.map(canon));

/**
 * Nejčastější suroviny (jen skupiny ze slovníku, aby popisky byly čisté),
 * bez běžných zásob a bez už vybraných klíčů.
 */
export function commonIngredients(recipes: IndexedRecipe[], selectedKeys: string[] = [], limit = 6): IngredientSuggestion[] {
  const selected = new Set(selectedKeys);
  const counts = new Map<string, number>();
  for (const rec of recipes) {
    for (const k of rec.keys) {
      if (!GROUP_BY_KEY.has(k) || STAPLE_KEYS.has(k) || selected.has(k)) continue;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([key, count]) => ({ key, label: GROUP_BY_KEY.get(key)!.label, count }));
}

/**
 * Dokončení rozepsaného slova `q` (aspoň 2 znaky): skupiny a klíče, jejichž tvar
 * nebo název začíná na q; řazeno podle počtu receptů, nejvýš `limit`.
 */
export function completions(q: string, recipes: { recipe: MatchableRecipe; keys: Set<string> }[], limit = 6): IngredientSuggestion[] {
  const nq = normalizeText(q);
  if (nq.length < 2) return [];
  // počty receptů a nejčastější původní tvar slova pro klíče mimo slovník
  const counts = new Map<string, number>();
  const forms = new Map<string, Map<string, number>>();
  for (const rec of recipes) {
    for (const k of rec.keys) counts.set(k, (counts.get(k) ?? 0) + 1);
    for (const ing of rec.recipe.ingredients ?? []) {
      if (jeNadpis(ing)) continue;
      for (const raw of (ing?.name ?? "").toLowerCase().split(/[^\p{L}]+/u)) {
        const w = normalizeText(raw);
        if (!w || FILLERS.has(w) || UNIT_WORDS.has(w)) continue;
        const k = canon(w);
        const m = forms.get(k) ?? new Map<string, number>();
        m.set(raw, (m.get(raw) ?? 0) + 1);
        forms.set(k, m);
      }
    }
  }
  const out = new Map<string, IngredientSuggestion>();
  for (const g of INGREDIENT_GROUPS) {
    const hit = normalizeText(g.label).startsWith(nq) || g.forms.some((f) => f.startsWith(nq));
    const count = counts.get(g.key) ?? 0;
    if (hit && count > 0) out.set(g.key, { key: g.key, label: g.label, count });
  }
  for (const [k, m] of forms) {
    if (out.has(k) || GROUP_BY_KEY.has(k) || GENERIC.has(k)) continue;
    const top = [...m].sort((a, b) => b[1] - a[1])[0][0];
    if (k.startsWith(nq) || normalizeText(top).startsWith(nq)) {
      out.set(k, { key: k, label: top, count: counts.get(k) ?? 0 });
    }
  }
  return [...out.values()]
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "cs"))
    .slice(0, limit);
}
