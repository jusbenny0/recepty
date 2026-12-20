/**
 * S2: losování, ochranná lhůta a rozhodnutí (src/lib/cooking.ts) nad testovací DB.
 *
 *   node --env-file=.env.test --import tsx scripts/test-decisions.ts
 *   TZ=UTC node --env-file=.env.test --import tsx scripts/test-decisions.ts
 *
 * Založí si vlastní účty (t_dec_*) a recepty se štítkem `tdecobed`, po sobě uklidí.
 */
import "./test-guard";
import { randomUUID } from "crypto";
import { execFileSync } from "child_process";
import { pool } from "../src/db";
import {
  COOKING,
  addDays,
  deleteDecision,
  getCookingInfo,
  getLunchCandidates,
  getTodayCook,
  inCooldown,
  isSkipped,
  pickLunch,
  pragueDate,
  recordDecision,
  seededRng,
  type LunchCandidate,
} from "../src/lib/cooking";

const TAG = "tdecobed";
// Středa 13. 1. 2027 12:00 v Praze (11:00 UTC); neděle 17. 1. 2027.
const WED = new Date("2027-01-13T11:00:00Z");
const SUN = new Date("2027-01-17T11:00:00Z");
const DAY = 24 * 3600 * 1000;

let A = "";
let B = "";
const R: Record<string, number> = {};

const results: { name: string; ok: boolean; detail?: string }[] = [];
function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg);
}
async function test(name: string, fn: () => Promise<void>) {
  await resetDecisions();
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`  ok   ${name}`);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    results.push({ name, ok: false, detail });
    console.log(`  FAIL ${name}: ${detail}`);
  }
}

async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  return (await pool.query(text, params)).rows as T[];
}

async function createUser(name: string) {
  const id = randomUUID();
  await q(
    `INSERT INTO "user" (id, name, email, email_verified, username, display_username, is_admin, must_change_password)
     VALUES ($1, $2, $3, true, $2, $2, false, false)`,
    [id, name, `${name}@recepty.local`]
  );
  return id;
}

// D2: A a B jsou ve skupině (domácnost); recepty A jsou skupinové ('group'), B má soukromý
let G: number | null = null;
async function createRecipe(title: string, tags: string[], owner: string, visibility = "group", copiedFrom: number | null = null) {
  const [row] = await q<{ id: number }>(
    `INSERT INTO recipes (title, ingredients, instructions, photo_key, tags, user_id, visibility, copied_from, group_id)
     VALUES ($1, '[]'::jsonb, 'Uvařit.', $2, $3::text[], $4, $5, $6, $7) RETURNING id`,
    [title, `test-dec-${randomUUID()}.webp`, tags, owner, visibility, copiedFrom, G]
  );
  return row.id;
}

async function cleanupAll() {
  await q(`DELETE FROM groups WHERE name = 'Test t_dec' AND NOT legacy_family`);
  const users = await q<{ id: string }>(`SELECT id FROM "user" WHERE username LIKE 't_dec_%'`);
  const ids = users.map((u) => u.id);
  if (ids.length) {
    await q(`DELETE FROM recipes WHERE user_id = ANY($1::text[])`, [ids]);
    await q(`DELETE FROM "user" WHERE id = ANY($1::text[])`, [ids]);
  }
}

async function resetDecisions() {
  if (!A) return;
  await q(`DELETE FROM recipe_decisions WHERE user_id = ANY($1::text[])`, [[A, B]]);
  await q(`DELETE FROM user_favorites WHERE user_id = ANY($1::text[])`, [[A, B]]);
}

/** Pražský čas "YYYY-MM-DD HH:MM" → Date (zima, UTC+1). */
function prague(dateTime: string) {
  return new Date(`${dateTime.replace(" ", "T")}:00+01:00`);
}

function draw(c: LunchCandidate[], n: number, seed: number, opts: Partial<Parameters<typeof pickLunch>[1]> = {}) {
  const rng = seededRng(seed);
  const counts = new Map<number, number>();
  const fallbacks = new Set<string | null>();
  for (let i = 0; i < n; i++) {
    const res = pickLunch(c, { rng, isSunday: false, ...opts });
    if (res.kind !== "pick") throw new Error("losování nic nevrátilo");
    counts.set(res.candidate.id, (counts.get(res.candidate.id) ?? 0) + 1);
    fallbacks.add(res.fallback);
  }
  return { counts, fallbacks };
}

async function cook(user: string, recipe: number, at: Date) {
  const r = await recordDecision(user, recipe, "cook", at);
  assert(r.kind === "ok", "cook se nezapsal");
  return r;
}

async function main() {
  await cleanupAll();
  A = await createUser("t_dec_a");
  B = await createUser("t_dec_b");
  G = (await q<{ id: number }>(`INSERT INTO groups (name, created_by) VALUES ('Test t_dec', $1) RETURNING id`, [A]))[0].id;
  await q(`INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'member')`, [G, A, B]);
  R.r1 = await createRecipe("T dec 1", [TAG], A);
  R.r2 = await createRecipe("T dec 2", [TAG], A);
  R.r3 = await createRecipe("T dec 3", [TAG], A);
  R.r4 = await createRecipe("T dec 4", [TAG], A);
  R.r5 = await createRecipe("T dec 5 nedělní", [TAG, "nedele"], A);
  R.priv = await createRecipe("T dec soukromý B", [TAG], B, "private");
  R.obed = await createRecipe("T dec oběd", ["obed"], A);
  R.soup = await createRecipe("T dec polévka", ["polevka"], A);
  const MINE = [R.r1, R.r2, R.r3, R.r4, R.r5];

  console.log(`TZ procesu: ${process.env.TZ ?? Intl.DateTimeFormat().resolvedOptions().timeZone}`);

  await test("1 bez rozhodnutí: 200 losování jen se štítkem obed, nikdy polevka", async () => {
    const c = await getLunchCandidates(A, "obed", WED);
    assert(c.some((x) => x.id === R.obed), "chybí testovací oběd");
    assert(!c.some((x) => x.id === R.soup), "polévka mezi kandidáty");
    assert(c.every((x) => x.tags.some((t) => t.toLowerCase() === "obed")), "kandidát bez štítku obed");
    const { counts } = draw(c, 200, 1);
    for (const id of counts.keys()) {
      const cand = c.find((x) => x.id === id)!;
      assert(cand.tags.includes("obed") && id !== R.soup, `losování vrátilo ${id}`);
    }
  });

  await test("2 cook dnes → ve 200 losováních se nevrátí; cooldown_until = dnes + 14", async () => {
    await cook(A, R.r1, WED);
    const c = await getLunchCandidates(A, TAG, WED);
    const { counts } = draw(c, 200, 2);
    assert(!counts.has(R.r1), "uvařený recept vylosován");
    const info = (await getCookingInfo([R.r1], A, WED)).get(R.r1)!;
    assert(info.cooldown_until === addDays(pragueDate(WED), 14), `cooldown_until ${info.cooldown_until}`);
    assert(info.cooldown_until === "2027-01-27", `cooldown_until ${info.cooldown_until}`);
    assert(info.in_cooldown && info.cook_count === 1 && info.last_cooked_by_me, "in_cooldown / cook_count / by_me");
    assert(info.last_cooked_by === "t_dec_a", `last_cooked_by ${info.last_cooked_by}`);
  });

  await test("3 cook před 13 dny blokuje, před 14 dny ne (pražské dny: vařeno 23:30, test 00:30)", async () => {
    const testAt = prague("2027-01-13 00:30");
    await cook(A, R.r1, prague("2026-12-31 23:30")); // 13 kalendářních dní (12 dní a 1 h)
    await cook(A, R.r2, prague("2026-12-30 23:30")); // 14 kalendářních dní (13 dní a 1 h)
    const c = await getLunchCandidates(A, TAG, testAt);
    const c1 = c.find((x) => x.id === R.r1)!;
    const c2 = c.find((x) => x.id === R.r2)!;
    assert(c1.days_since_block === 13 && inCooldown(c1), `r1 days ${c1.days_since_block}`);
    assert(c2.days_since_block === 14 && !inCooldown(c2), `r2 days ${c2.days_since_block}`);
    const info = await getCookingInfo([R.r1, R.r2], A, testAt);
    assert(info.get(R.r1)!.in_cooldown && info.get(R.r1)!.cooldown_until === "2027-01-14", "info r1");
    assert(!info.get(R.r2)!.in_cooldown && info.get(R.r2)!.cooldown_until === "2027-01-13", "info r2");
  });

  await test("4 domácnost: cook účtu B blokuje A; se scope 'user' ne", async () => {
    await cook(B, R.r2, WED);
    const house = (await getLunchCandidates(A, TAG, WED)).find((x) => x.id === R.r2)!;
    assert(inCooldown(house), "household: neblokováno");
    const user = (await getLunchCandidates(A, TAG, WED, { scope: "user" })).find((x) => x.id === R.r2)!;
    assert(!inCooldown(user), "user scope: blokováno");
    const info = (await getCookingInfo([R.r2], A, WED)).get(R.r2)!;
    assert(info.in_cooldown && !info.last_cooked_by_me && info.last_cooked_by === "t_dec_b", "info household");
    const infoU = (await getCookingInfo([R.r2], A, WED, { scope: "user" })).get(R.r2)!;
    assert(!infoU.in_cooldown && infoU.cook_count === 0, "info user scope");
  });

  await test("5 skip dnes → nevrací se; po 3 dnech ano", async () => {
    const r = await recordDecision(A, R.r3, "skip", WED);
    assert(r.kind === "ok", "skip");
    const c = await getLunchCandidates(A, TAG, WED);
    assert(isSkipped(c.find((x) => x.id === R.r3)!), "není odložen");
    assert(!draw(c, 200, 5).counts.has(R.r3), "odložený vylosován");
    const later = new Date(WED.getTime() + 3 * DAY);
    const c3 = await getLunchCandidates(A, TAG, later);
    assert(!isSkipped(c3.find((x) => x.id === R.r3)!), "po 3 dnech stále odložen");
    assert(draw(c3, 300, 6).counts.has(R.r3), "po 3 dnech se nevylosoval");
    // úklid skipů starších 30 dní při novém skip
    await recordDecision(A, R.r4, "skip", new Date(WED.getTime() - 40 * DAY));
    await recordDecision(A, R.r1, "skip", WED);
    const old = await q(`SELECT 1 FROM recipe_decisions WHERE user_id = $1 AND recipe_id = $2`, [A, R.r4]);
    assert(old.length === 0, "starý skip se nesmazal");
  });

  await test("6 všechno volné odmítnuto → fallback dokola", async () => {
    for (const id of MINE) await recordDecision(A, id, "skip", WED);
    const c = await getLunchCandidates(A, TAG, WED);
    const res = pickLunch(c, { rng: seededRng(7), isSunday: false });
    assert(res.kind === "pick" && res.fallback === "dokola", `fallback ${res.kind === "pick" ? res.fallback : res.kind}`);
  });

  await test("7 všechno v lhůtě → nejdéle nevařený, fallback lhuta", async () => {
    await cook(A, R.r1, new Date(WED.getTime() - 2 * DAY));
    await cook(A, R.r2, new Date(WED.getTime() - 9 * DAY)); // nejstarší
    await cook(A, R.r3, new Date(WED.getTime() - 5 * DAY));
    await cook(A, R.r4, new Date(WED.getTime() - 1 * DAY));
    await cook(A, R.r5, WED);
    const c = await getLunchCandidates(A, TAG, WED);
    const res = pickLunch(c, { rng: seededRng(8), isSunday: false });
    assert(res.kind === "pick" && res.fallback === "lhuta", "fallback");
    assert(res.kind === "pick" && res.candidate.id === R.r2, "není nejdéle nevařený");
    assert(res.pool.available === 0 && res.pool.total === 5, `pool ${JSON.stringify(res.pool)}`);
  });

  await test("8 váhy: like vychází ve 3000 losováních aspoň 4× častěji než nope", async () => {
    await recordDecision(A, R.r1, "like", WED);
    await recordDecision(A, R.r2, "nope", WED);
    const c = await getLunchCandidates(A, TAG, WED);
    const { counts } = draw(c, 3000, 9);
    const like = counts.get(R.r1) ?? 0;
    const nope = counts.get(R.r2) ?? 0;
    console.log(`       like ${like}×, nope ${nope}× (poměr ${(like / Math.max(1, nope)).toFixed(2)}, čekáno ~7,5)`);
    assert(nope > 0 ? like / nope >= 4 : like > 0, "poměr pod 4");
  });

  await test("9 prefer: vrátí se, když je volný; ignoruje se v lhůtě a v exclude", async () => {
    let c = await getLunchCandidates(A, TAG, WED);
    for (let s = 0; s < 20; s++) {
      const r = pickLunch(c, { rng: seededRng(s), isSunday: false, prefer: R.r4 });
      assert(r.kind === "pick" && r.candidate.id === R.r4 && r.fallback === null, "prefer nevrácen");
    }
    const ex = draw(c, 200, 10, { prefer: R.r4, exclude: [R.r4] });
    assert(!ex.counts.has(R.r4), "prefer v exclude vrácen");
    await cook(A, R.r4, WED);
    c = await getLunchCandidates(A, TAG, WED);
    assert(!draw(c, 200, 11, { prefer: R.r4 }).counts.has(R.r4), "prefer v lhůtě vrácen");
  });

  await test("10 exclude se respektuje; vše vyloučeno → losuje se ze všech volných (dokola)", async () => {
    const c = await getLunchCandidates(A, TAG, WED);
    const ex = draw(c, 300, 12, { exclude: [R.r1, R.r2] });
    assert(!ex.counts.has(R.r1) && !ex.counts.has(R.r2), "vyloučený vylosován");
    assert(ex.fallbacks.size === 1 && ex.fallbacks.has(null), "fallback při částečném exclude");
    const all = draw(c, 300, 13, { exclude: MINE });
    assert(all.fallbacks.size === 1 && all.fallbacks.has("dokola"), "fallback dokola");
    assert(all.counts.size >= 2, "nelosuje ze všech volných");
  });

  await test("11 dvojí cook týž den → jeden řádek, created: false", async () => {
    const first = await recordDecision(A, R.r1, "cook", prague("2027-01-13 08:00"));
    const second = await recordDecision(A, R.r1, "cook", prague("2027-01-13 21:00"));
    assert(first.kind === "ok" && first.created, "první cook");
    assert(second.kind === "ok" && !second.created && second.id === first.id, "druhý cook");
    const [{ n }] = await q<{ n: number }>(
      `SELECT count(*)::int AS n FROM recipe_decisions WHERE user_id = $1 AND recipe_id = $2 AND decision = 'cook'`,
      [A, R.r1]
    );
    assert(n === 1, `řádků ${n}`);
    // souběžně
    const par = await Promise.all([1, 2, 3].map(() => recordDecision(A, R.r2, "cook", WED)));
    assert(par.filter((p) => p.kind === "ok" && p.created).length === 1, "souběžný cook vytvořil víc řádků");
  });

  await test("12 like přidá oblíbené; u oblíbeného false; DELETE s unfavorite odebere, bez něj nechá", async () => {
    const fav = async (id: number) =>
      (await q(`SELECT 1 FROM user_favorites WHERE user_id = $1 AND recipe_id = $2`, [A, id])).length === 1;
    const l1 = await recordDecision(A, R.r1, "like", WED);
    assert(l1.kind === "ok" && l1.favorite_added && (await fav(R.r1)), "like nepřidal oblíbené");
    const l2 = await recordDecision(A, R.r1, "like", WED);
    assert(l2.kind === "ok" && !l2.favorite_added, "favorite_added u oblíbeného");
    assert(l2.kind === "ok" && (await deleteDecision(A, l2.id)) !== null, "smazání bez unfavorite");
    assert(await fav(R.r1), "bez unfavorite oblíbené zmizelo");
    assert(l1.kind === "ok" && (await deleteDecision(A, l1.id, { unfavorite: true })) !== null, "smazání s unfavorite");
    assert(!(await fav(R.r1)), "s unfavorite oblíbené zůstalo");
  });

  await test("13 cizí rozhodnutí nejde smazat; cizí soukromý recept se nelosuje ani nezapíše", async () => {
    const b = await recordDecision(B, R.r1, "cook", WED);
    assert(b.kind === "ok", "cook B");
    assert(b.kind === "ok" && (await deleteDecision(A, b.id)) === null, "A smazal záznam B");
    assert((await deleteDecision(A, 2147483000)) === null, "neexistující záznam");
    const c = await getLunchCandidates(A, TAG, WED);
    assert(!c.some((x) => x.id === R.priv), "cizí soukromý mezi kandidáty");
    const r = await recordDecision(A, R.priv, "cook", WED);
    assert(r.kind === "not_found", "zápis k cizímu soukromému");
    const cb = await getLunchCandidates(B, TAG, WED);
    assert(cb.some((x) => x.id === R.priv), "vlastník svůj soukromý nevidí");
  });

  await test("14 dnes vaříte: po cook vrací getTodayCook záznam, druhý den ne", async () => {
    assert((await getTodayCook(A, TAG, WED)) === null, "před cook");
    const r = await cook(A, R.r3, prague("2027-01-13 09:00"));
    const t = await getTodayCook(A, TAG, prague("2027-01-13 23:59"));
    assert(t !== null && t.recipe_id === R.r3 && r.kind === "ok" && t.decision_id === r.id, "dnes");
    assert((await getTodayCook(A, TAG, prague("2027-01-14 00:01"))) === null, "druhý den");
    assert((await getTodayCook(B, TAG, WED)) === null, "jiný účet");
    assert((await getTodayCook(A, "polevka", WED)) === null, "jiný štítek");
  });

  await test("15 neděle: nedělní recept vychází v neděli aspoň 2× častěji než ve středu", async () => {
    const cWed = await getLunchCandidates(A, TAG, WED);
    const cSun = await getLunchCandidates(A, TAG, SUN);
    const wed = draw(cWed, 3000, 15, { isSunday: false }).counts.get(R.r5) ?? 0;
    const sun = draw(cSun, 3000, 16, { isSunday: true }).counts.get(R.r5) ?? 0;
    console.log(`       středa ${wed}×, neděle ${sun}× (poměr ${(sun / Math.max(1, wed)).toFixed(2)})`);
    assert(wed > 0 && sun / wed >= 2, "poměr pod 2");
  });

  await test("17 kopie (E1): originál se tomu, kdo má kopii, nelosuje; kopie přebírá historii vaření originálu", async () => {
    const copy = await createRecipe("T dec 1 (kopie B)", [TAG], B, "private", R.r1);
    try {
      const cb = await getLunchCandidates(B, TAG, WED);
      assert(!cb.some((x) => x.id === R.r1), "B má kopii, a přesto se mu losuje originál");
      assert(cb.some((x) => x.id === copy), "B: kopie mezi kandidáty chybí");
      const ca = await getLunchCandidates(A, TAG, WED);
      assert(ca.some((x) => x.id === R.r1) && !ca.some((x) => x.id === copy), "A: originál ano, cizí soukromá kopie ne");
      const { counts } = draw(cb, 300, 17);
      assert(!counts.has(R.r1), "originál vylosován účtu s kopií");

      // nevařená kopie bez historie originálu: váha jako nikdy nevařené
      const fresh = cb.find((x) => x.id === copy)!;
      assert(fresh.days_since_block === null && fresh.cook_count === 0, "kopie bez vaření má historii");

      // originál uvařen (A) před 30 dny → kopie B má 30 dní, ne strop 60
      await cook(A, R.r1, new Date(WED.getTime() - 30 * DAY));
      const c30 = (await getLunchCandidates(B, TAG, WED)).find((x) => x.id === copy)!;
      assert(c30.days_since_block === 30, `kopie: days_since_block ${c30.days_since_block}, čekáno 30`);
      assert(c30.cook_count === 1 && c30.last_cooked_at !== null, "kopie: cook_count / last_cooked_at z originálu");
      const info30 = (await getCookingInfo([copy], B, WED)).get(copy)!;
      assert(info30.cook_count === 1 && info30.last_cooked_by === "t_dec_a" && !info30.in_cooldown, "getCookingInfo kopie: historie originálu");

      // originál uvařen před 5 dny → kopie je v ochranné lhůtě
      await cook(A, R.r1, new Date(WED.getTime() - 5 * DAY));
      const c5 = (await getLunchCandidates(B, TAG, WED)).find((x) => x.id === copy)!;
      assert(inCooldown(c5) && c5.cook_count === 2, `kopie po vaření originálu: days ${c5.days_since_block}, count ${c5.cook_count}`);
      assert((await getCookingInfo([copy], B, WED)).get(copy)!.in_cooldown, "getCookingInfo kopie: in_cooldown");

      // vlastní vaření kopie se počítá dál; originál (A) se z vaření kopie neblokuje
      await cook(B, copy, WED);
      const cc = (await getLunchCandidates(B, TAG, WED)).find((x) => x.id === copy)!;
      assert(cc.days_since_block === 0 && cc.cook_count === 3, `kopie po vlastním vaření: ${cc.days_since_block} / ${cc.cook_count}`);

      // scope 'user': B nevařil originál → kopie má jen vlastní vaření
      const cu = (await getLunchCandidates(B, TAG, WED, { scope: "user" })).find((x) => x.id === copy)!;
      assert(cu.cook_count === 1, `scope user: cook_count ${cu.cook_count}`);
    } finally {
      await q(`DELETE FROM recipe_decisions WHERE recipe_id = $1`, [copy]);
      await q(`DELETE FROM recipes WHERE id = $1`, [copy]);
    }
    const after = await getLunchCandidates(B, TAG, WED);
    assert(after.some((x) => x.id === R.r1), "po smazání kopie se originál B zase losuje");
  });

  await test("16 migrace: db:migrate:appka dvakrát po sobě, počty řádků beze změny", async () => {
    const tables = ["recipes", "user", "session", "account", "user_favorites", "sticky_notes", "recipe_variations", "recipe_decisions", "recipe_shares"];
    // trochu dat v nových tabulkách, ať je co počítat
    await cook(A, R.r1, WED);
    const count = async () => {
      const out: Record<string, number> = {};
      for (const t of tables) out[t] = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "${t}"`))[0].n;
      return out;
    };
    const before = await count();
    for (let i = 0; i < 2; i++) {
      execFileSync(process.execPath, ["--import", "tsx", "src/scripts/migrate-appka.ts"], {
        env: process.env,
        stdio: "pipe",
      });
    }
    const after = await count();
    assert(JSON.stringify(before) === JSON.stringify(after), `počty se změnily: ${JSON.stringify(before)} → ${JSON.stringify(after)}`);
  });

  const failed = results.filter((r) => !r.ok);
  console.log(`\nVýsledek: ${results.length - failed.length}/${results.length} ok`);
  return failed.length === 0;
}

main()
  .then(async (ok) => {
    await resetDecisions();
    await cleanupAll();
    await pool.end();
    process.exit(ok ? 0 : 1);
  })
  .catch(async (err) => {
    console.error(err);
    await cleanupAll().catch(() => {});
    await pool.end();
    process.exit(1);
  });

void COOKING;
