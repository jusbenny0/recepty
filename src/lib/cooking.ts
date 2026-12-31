import { ulozeneSuroviny } from "./suroviny-vstup";
/**
 * Vaření a losování obědu pro mobilní appku (plán kap. 5.3, 5.4, 6.1, 6.5).
 *
 * - Ochranná lhůta: recept uvařený (cook) se COOLDOWN_DAYS kalendářních dní
 *   v pražském čase nelosuje. Dny se počítají v SQL (`AT TIME ZONE 'Europe/Prague'`),
 *   data se vrací jako text "YYYY-MM-DD", aby nezáleželo na časové zóně procesu.
 * - Všechny funkce berou `now` jako parametr (testy posouvají čas).
 * - Žádný import z next/* ani auth: soubor jde spustit i z tsx skriptů.
 * - SQL jde přes `pool.query` s pozičními parametry (pole jako `text[]`).
 */
import { pool } from "@/db";
import type { DecisionKind, Ingredient } from "@/db/schema";
import { householdDecisionSql, notCopiedByUserSql, visibleRecipeSql } from "@/lib/recipe-access";

export const COOKING = {
  COOLDOWN_DAYS: 14, // RA3: 7 nebo 14
  COOLDOWN_SCOPE: "household" as "household" | "user", // RA3: celá domácnost / jen ten, kdo vařil
  COOLDOWN_TRIGGERS: ["cook"] as DecisionKind[], // RA5: ['cook', 'like'], když má lhůtu spouštět i „Líbí se“
  SKIP_DAYS: 3, // odklad po „Jiný recept“
  SKIP_CLEANUP_DAYS: 30, // vlastní skip starší než tohle se při novém skip smaže
  WEIGHT_CAP_DAYS: 60, // strop váhy; nikdy nevařené mají váhu jako po 60 dnech
  LIKE_FACTOR: 1.5,
  NOPE_FACTOR: 0.2,
  SUNDAY_TAG: "nedele", // nedělní obědy
  SUNDAY_FACTOR: 2, // v neděli dvojnásobná váha
  WEEKDAY_SUNDAY_FACTOR: 0.5, // ve všední den poloviční
  DEFAULT_TAG: "obed",
  TIMEZONE: "Europe/Prague",
} as const;

/** Nastavení, která jdou v testech přepsat (výchozí z COOKING). */
export interface CookingOptions {
  scope?: "household" | "user";
  triggers?: DecisionKind[];
  cooldownDays?: number;
}

function resolveOptions(opts?: CookingOptions) {
  return {
    scope: opts?.scope ?? COOKING.COOLDOWN_SCOPE,
    triggers: opts?.triggers ?? COOKING.COOLDOWN_TRIGGERS,
    cooldownDays: opts?.cooldownDays ?? COOKING.COOLDOWN_DAYS,
  };
}

// ───────────────────────── čas ─────────────────────────

/** Pražské datum "YYYY-MM-DD" pro okamžik `now`. */
export function pragueDate(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: COOKING.TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Je `now` v Praze neděle? */
export function isPragueSunday(now: Date): boolean {
  return new Intl.DateTimeFormat("en-US", { timeZone: COOKING.TIMEZONE, weekday: "short" }).format(now) === "Sun";
}

/** "YYYY-MM-DD" + n dní (kalendářně, bez časové zóny). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// ───────────────────────── typy ─────────────────────────

export interface LunchCandidate {
  id: number;
  days_since_block: number | null; // null = nikdy
  days_since_skip: number | null; // null = nikdy
  last_block_date: string | null; // "YYYY-MM-DD"
  last_cooked_at: Date | null;
  cook_count: number;
  preference: "like" | "nope" | null;
  tags: string[];
  ingredients: Ingredient[];
}

export interface CookingInfo {
  last_cooked_at: string | null;
  last_cooked_by: string | null;
  last_cooked_by_me: boolean;
  cook_count: number;
  cooldown_until: string | null;
  in_cooldown: boolean;
}

export const EMPTY_COOKING: CookingInfo = {
  last_cooked_at: null,
  last_cooked_by: null,
  last_cooked_by_me: false,
  cook_count: 0,
  cooldown_until: null,
  in_cooldown: false,
};

// ───────────────────────── kandidáti ─────────────────────────

/**
 * Stav všech viditelných receptů se štítkem `tag` (plán 5.4).
 * E1: originál, ke kterému má účet vlastní kopii, se vynechá (losuje se kopie)
 * a kopie přebírá historii vaření originálu.
 */
export async function getLunchCandidates(
  userId: string,
  tag: string,
  now: Date,
  opts?: CookingOptions
): Promise<LunchCandidate[]> {
  const o = resolveOptions(opts);
  // domácnost (D2): moje záznamy + spolučlenů skupiny receptu, cizí účty ne
  const scope = o.scope === "user" ? "AND rd.user_id = $1" : `AND ${householdDecisionSql("rd", "$1")}`;
  const res = await pool.query(
    `
    WITH today AS (
      SELECT ($3::timestamptz AT TIME ZONE 'Europe/Prague')::date AS d
    ),
    vis AS (
      SELECT r.id, r.tags, r.ingredients, r.copied_from
      FROM recipes r
      WHERE ${visibleRecipeSql("r", "$1")}
        AND EXISTS (SELECT 1 FROM unnest(r.tags) AS t WHERE lower(t) = lower($2))
        AND ${notCopiedByUserSql("r", "$1")}
    ),
    block AS (
      SELECT rd.recipe_id, max((rd.created_at AT TIME ZONE 'Europe/Prague')::date) AS last_block_date
      FROM recipe_decisions rd
      WHERE rd.decision = ANY($4::text[]) ${scope}
      GROUP BY rd.recipe_id
    ),
    cook AS (
      SELECT rd.recipe_id, max(rd.created_at) AS last_cooked_at, count(*)::int AS cook_count
      FROM recipe_decisions rd
      WHERE rd.decision = 'cook' ${scope}
      GROUP BY rd.recipe_id
    ),
    skip AS (
      SELECT recipe_id, max((created_at AT TIME ZONE 'Europe/Prague')::date) AS last_skip_date
      FROM recipe_decisions
      WHERE decision = 'skip' AND user_id = $1
      GROUP BY recipe_id
    ),
    pref AS (
      SELECT DISTINCT ON (recipe_id) recipe_id, decision
      FROM recipe_decisions
      WHERE user_id = $1 AND decision IN ('like', 'nope')
      ORDER BY recipe_id, created_at DESC, id DESC
    )
    SELECT v.id,
           (SELECT d FROM today) - greatest(b.last_block_date, bo.last_block_date) AS days_since_block,
           (SELECT d FROM today) - s.last_skip_date  AS days_since_skip,
           to_char(greatest(b.last_block_date, bo.last_block_date), 'YYYY-MM-DD') AS last_block_date,
           greatest(c.last_cooked_at, co.last_cooked_at) AS last_cooked_at,
           coalesce(c.cook_count, 0) + coalesce(co.cook_count, 0) AS cook_count,
           p.decision AS preference,
           v.tags,
           v.ingredients
    FROM vis v
    LEFT JOIN block b ON b.recipe_id = v.id
    LEFT JOIN cook  c ON c.recipe_id = v.id
    -- E1: kopie přebírá historii vaření originálu (lhůta i váha), ať nevařená kopie nemá hned nejvyšší váhu
    LEFT JOIN block bo ON bo.recipe_id = v.copied_from
    LEFT JOIN cook  co ON co.recipe_id = v.copied_from
    LEFT JOIN skip  s ON s.recipe_id = v.id
    LEFT JOIN pref  p ON p.recipe_id = v.id
    ORDER BY v.id
    `,
    [userId, tag, now.toISOString(), o.triggers]
  );
  return res.rows.map((r) => ({
    id: r.id,
    days_since_block: r.days_since_block === null ? null : Number(r.days_since_block),
    days_since_skip: r.days_since_skip === null ? null : Number(r.days_since_skip),
    last_block_date: r.last_block_date,
    last_cooked_at: r.last_cooked_at,
    cook_count: Number(r.cook_count),
    preference: r.preference,
    tags: r.tags ?? [],
    ingredients: ulozeneSuroviny(r.ingredients),
  }));
}

// ───────────────────────── výběr (čistá funkce) ─────────────────────────

export type Fallback = null | "dokola" | "lhuta";

export type PickResult =
  | { kind: "none"; pool: { total: number; available: number } }
  | {
      kind: "pick";
      candidate: LunchCandidate;
      fallback: Fallback;
      pool: { total: number; available: number };
    };

export interface PickOptions {
  exclude?: Iterable<number>;
  prefer?: number | null;
  rng: () => number;
  isSunday: boolean;
  cooldownDays?: number;
}

export function inCooldown(c: LunchCandidate, cooldownDays: number = COOKING.COOLDOWN_DAYS): boolean {
  return c.days_since_block !== null && c.days_since_block < cooldownDays;
}

export function isSkipped(c: LunchCandidate): boolean {
  return c.days_since_skip !== null && c.days_since_skip < COOKING.SKIP_DAYS;
}

export function lunchWeight(c: LunchCandidate, isSunday: boolean): number {
  const days = Math.max(1, Math.min(c.days_since_block ?? COOKING.WEIGHT_CAP_DAYS, COOKING.WEIGHT_CAP_DAYS));
  const pref = c.preference === "like" ? COOKING.LIKE_FACTOR : c.preference === "nope" ? COOKING.NOPE_FACTOR : 1;
  const sunday = c.tags.some((t) => t.toLowerCase() === COOKING.SUNDAY_TAG)
    ? isSunday
      ? COOKING.SUNDAY_FACTOR
      : COOKING.WEEKDAY_SUNDAY_FACTOR
    : 1;
  return days * pref * sunday;
}

function weightedPick(items: LunchCandidate[], isSunday: boolean, rng: () => number): LunchCandidate {
  const weights = items.map((c) => lunchWeight(c, isSunday));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r < 0) return items[i];
  }
  return items[items.length - 1];
}

/** Vybere oběd podle plánu 5.4 (kroky 0–4). */
export function pickLunch(candidates: LunchCandidate[], opts: PickOptions): PickResult {
  const cooldownDays = opts.cooldownDays ?? COOKING.COOLDOWN_DAYS;
  const exclude = new Set(opts.exclude ?? []);
  const free = candidates.filter((c) => !inCooldown(c, cooldownDays));
  const pool = { total: candidates.length, available: free.length };

  // 0. nic
  if (candidates.length === 0) return { kind: "none", pool };

  // 1. stabilní dnešní návrh
  if (opts.prefer != null && !exclude.has(opts.prefer)) {
    const p = free.find((c) => c.id === opts.prefer);
    if (p) return { kind: "pick", candidate: p, fallback: null, pool };
  }

  // 2. volné, neodložené, neukázané
  const a = free.filter((c) => !isSkipped(c) && !exclude.has(c.id));
  if (a.length > 0) return { kind: "pick", candidate: weightedPick(a, opts.isSunday, opts.rng), fallback: null, pool };

  // 3. volné, ale všechno odmítnuto nebo už ukázáno → dokola
  if (free.length > 0) {
    let b = free.filter((c) => !exclude.has(c.id));
    if (b.length === 0) b = free;
    return { kind: "pick", candidate: weightedPick(b, opts.isSunday, opts.rng), fallback: "dokola", pool };
  }

  // 4. všechno v lhůtě → nejdéle nevařený
  let cands = candidates.filter((c) => !exclude.has(c.id));
  if (cands.length === 0) cands = candidates;
  const oldest = [...cands].sort((x, y) => {
    const dx = x.last_block_date ?? "";
    const dy = y.last_block_date ?? "";
    if (dx !== dy) return dx < dy ? -1 : 1;
    return x.id - y.id;
  })[0];
  return { kind: "pick", candidate: oldest, fallback: "lhuta", pool };
}

/** Generátor náhody se seedem (mulberry32) pro testy. */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ───────────────────────── údaje o vaření ─────────────────────────

/** Údaje o vaření (6.1) pro dané recepty. Recept bez vaření dostane EMPTY_COOKING. */
export async function getCookingInfo(
  recipeIds: number[],
  userId: string,
  now: Date,
  opts?: CookingOptions,
  client: Pick<typeof pool, "query"> = pool
): Promise<Map<number, CookingInfo>> {
  const out = new Map<number, CookingInfo>();
  const ids = [...new Set(recipeIds)].filter((n) => Number.isInteger(n));
  for (const id of ids) out.set(id, { ...EMPTY_COOKING });
  if (ids.length === 0) return out;
  const o = resolveOptions(opts);
  // domácnost (D2): moje záznamy + spolučlenů skupiny receptu záznamu (i u originálu kopie), cizí účty ne
  const scope = o.scope === "user" ? "AND d.user_id = $2" : `AND ${householdDecisionSql("d", "$2")}`;
  const res = await client.query(
    `
    WITH today AS (
      SELECT ($3::timestamptz AT TIME ZONE 'Europe/Prague')::date AS d
    ),
    -- E1: kopie přebírá historii vaření originálu
    src AS (
      SELECT ids.id, r.copied_from
      FROM unnest($1::int[]) AS ids(id)
      LEFT JOIN recipes r ON r.id = ids.id
    ),
    dec AS (
      SELECT s.id AS recipe_id, d.id, d.created_at, d.user_id, d.decision
      FROM src s
      JOIN recipe_decisions d ON d.recipe_id = s.id OR d.recipe_id = s.copied_from
      WHERE true ${scope}
    ),
    last_cook AS (
      SELECT DISTINCT ON (d.recipe_id) d.recipe_id, d.created_at, d.user_id,
             coalesce(u.display_username, u.username, u.name) AS by_name
      FROM dec d
      JOIN "user" u ON u.id = d.user_id
      WHERE d.decision = 'cook'
      ORDER BY d.recipe_id, d.created_at DESC, d.id DESC
    ),
    cnt AS (
      SELECT d.recipe_id, count(*)::int AS cook_count
      FROM dec d
      WHERE d.decision = 'cook'
      GROUP BY d.recipe_id
    ),
    block AS (
      SELECT d.recipe_id, max((d.created_at AT TIME ZONE 'Europe/Prague')::date) AS last_block_date
      FROM dec d
      WHERE d.decision = ANY($4::text[])
      GROUP BY d.recipe_id
    )
    SELECT ids.id AS recipe_id,
           lc.created_at AS last_cooked_at,
           lc.by_name AS last_cooked_by,
           (lc.user_id = $2) AS by_me,
           coalesce(cnt.cook_count, 0) AS cook_count,
           to_char(b.last_block_date + $5::int, 'YYYY-MM-DD') AS cooldown_until,
           (b.last_block_date IS NOT NULL AND (SELECT d FROM today) < b.last_block_date + $5::int) AS in_cooldown
    FROM unnest($1::int[]) AS ids(id)
    LEFT JOIN last_cook lc ON lc.recipe_id = ids.id
    LEFT JOIN cnt ON cnt.recipe_id = ids.id
    LEFT JOIN block b ON b.recipe_id = ids.id
    `,
    [ids, userId, now.toISOString(), o.triggers, o.cooldownDays]
  );
  for (const r of res.rows) {
    out.set(r.recipe_id, {
      last_cooked_at: r.last_cooked_at ? new Date(r.last_cooked_at).toISOString() : null,
      last_cooked_by: r.last_cooked_by ?? null,
      last_cooked_by_me: Boolean(r.by_me),
      cook_count: Number(r.cook_count),
      cooldown_until: r.cooldown_until ?? null,
      in_cooldown: Boolean(r.in_cooldown),
    });
  }
  return out;
}

/** Moje poslední volba Líbí se (like / nope) pro dané recepty. */
export async function getPreferences(recipeIds: number[], userId: string, client: Pick<typeof pool, "query"> = pool): Promise<Map<number, "like" | "nope">> {
  const out = new Map<number, "like" | "nope">();
  if (recipeIds.length === 0) return out;
  const res = await client.query(
    `SELECT DISTINCT ON (recipe_id) recipe_id, decision
     FROM recipe_decisions
     WHERE user_id = $1 AND recipe_id = ANY($2::int[]) AND decision IN ('like', 'nope')
     ORDER BY recipe_id, created_at DESC, id DESC`,
    [userId, recipeIds]
  );
  for (const r of res.rows) out.set(r.recipe_id, r.decision);
  return out;
}

/** „Dnes už vaříte“: dnešní (pražský den) cook tohoto účtu u receptu se štítkem `tag`. */
export async function getTodayCook(
  userId: string,
  tag: string,
  now: Date
): Promise<{ decision_id: number; recipe_id: number } | null> {
  const res = await pool.query(
    `SELECT d.id AS decision_id, d.recipe_id
     FROM recipe_decisions d
     JOIN recipes r ON r.id = d.recipe_id
     WHERE d.user_id = $1 AND d.decision = 'cook'
       AND (d.created_at AT TIME ZONE 'Europe/Prague')::date = ($3::timestamptz AT TIME ZONE 'Europe/Prague')::date
       AND ${visibleRecipeSql("r", "$1")}
       AND EXISTS (SELECT 1 FROM unnest(r.tags) AS t WHERE lower(t) = lower($2))
     ORDER BY d.created_at DESC, d.id DESC
     LIMIT 1`,
    [userId, tag, now.toISOString()]
  );
  return res.rows[0] ?? null;
}

/** Vidí účet recept? (vlastní, editované, skupinové jako člen; stejně jako GET /api/recipes) */
export async function isRecipeVisible(recipeId: number, userId: string): Promise<boolean> {
  const res = await pool.query(
    `SELECT 1 FROM recipes r WHERE r.id = $1 AND ${visibleRecipeSql("r", "$2")}`,
    [recipeId, userId]
  );
  return (res.rowCount ?? 0) > 0;
}

// ───────────────────────── zápis ─────────────────────────

export type RecordResult =
  | { kind: "not_found" }
  | { kind: "ok"; id: number; decision: DecisionKind; created: boolean; favorite_added: boolean };

/**
 * Zapíše rozhodnutí (6.5). `cook` týž pražský den u téhož účtu a receptu
 * vrátí existující záznam; `like` přidá oblíbené; `skip` uklidí staré skipy.
 */
export async function recordDecision(
  userId: string,
  recipeId: number,
  decision: DecisionKind,
  now: Date
): Promise<RecordResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Souběžné požadavky téhož účtu na tentýž recept se seřadí (dvojí klepnutí na „Vařím“).
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1), $2)`, [userId, recipeId]);

    const vis = await client.query(
      `SELECT 1 FROM recipes r WHERE r.id = $1 AND ${visibleRecipeSql("r", "$2").replaceAll("now()", "statement_timestamp()")}`,
      [recipeId, userId]
    );
    if ((vis.rowCount ?? 0) === 0) {
      await client.query("ROLLBACK");
      return { kind: "not_found" };
    }
    if (decision === "cook") {
      const existing = await client.query(
        `SELECT id FROM recipe_decisions
         WHERE user_id = $1 AND recipe_id = $2 AND decision = 'cook'
           AND (created_at AT TIME ZONE 'Europe/Prague')::date = ($3::timestamptz AT TIME ZONE 'Europe/Prague')::date
         ORDER BY created_at DESC, id DESC LIMIT 1`,
        [userId, recipeId, now.toISOString()]
      );
      if (existing.rows[0]) {
        await client.query("COMMIT");
        return { kind: "ok", id: existing.rows[0].id, decision, created: false, favorite_added: false };
      }
    }

    if (decision === "skip") {
      await client.query(
        `DELETE FROM recipe_decisions
         WHERE user_id = $1 AND decision = 'skip' AND created_at < $2::timestamptz - make_interval(days => $3::int)`,
        [userId, now.toISOString(), COOKING.SKIP_CLEANUP_DAYS]
      );
    }

    const ins = await client.query(
      `INSERT INTO recipe_decisions (user_id, recipe_id, decision, created_at)
       SELECT $1, r.id, $3, $4::timestamptz FROM recipes r
       WHERE r.id=$2 AND ${visibleRecipeSql("r", "$1").replaceAll("now()", "statement_timestamp()")} RETURNING id`,
      [userId, recipeId, decision, now.toISOString()]
    );

    if (!ins.rowCount) {
      await client.query("ROLLBACK");
      return { kind: "not_found" };
    }
    let favoriteAdded = false;
    if (decision === "like") {
      const fav = await client.query(
        `INSERT INTO user_favorites (user_id, recipe_id) VALUES ($1, $2)
         ON CONFLICT DO NOTHING RETURNING id`,
        [userId, recipeId]
      );
      favoriteAdded = (fav.rowCount ?? 0) > 0;
    }

    await client.query("COMMIT");
    return { kind: "ok", id: ins.rows[0].id, decision, created: true, favorite_added: favoriteAdded };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Smaže jeden vlastní záznam (6.5 DELETE). Cizí i neexistující → null.
 * `unfavorite` zároveň odebere recept z oblíbených.
 */
export async function deleteDecision(
  userId: string,
  decisionId: number,
  opts?: { unfavorite?: boolean }
): Promise<{ recipe_id: number; decision: DecisionKind } | null> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const del = await client.query(
      `DELETE FROM recipe_decisions d USING recipes r
       WHERE d.id = $1 AND d.user_id = $2 AND r.id = d.recipe_id AND ${visibleRecipeSql("r", "$2")}
       RETURNING d.recipe_id, d.decision`,
      [decisionId, userId]
    );
    const row = del.rows[0];
    if (!row) {
      await client.query("ROLLBACK");
      return null;
    }
    if (opts?.unfavorite) {
      await client.query(`DELETE FROM user_favorites WHERE user_id = $1 AND recipe_id = $2`, [userId, row.recipe_id]);
    }
    await client.query("COMMIT");
    return { recipe_id: row.recipe_id, decision: row.decision };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
