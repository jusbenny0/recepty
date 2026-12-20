/**
 * D2 přístup přes skupiny (docs/PRODUKCE.md kap. 2.3, 2.4 „D2“, 10) proti testovací DB a běžícímu `next dev`
 * (scripts/test-server.sh start; adresa TEST_BASE_URL z .env.test).
 *   node --env-file=.env.test --import tsx scripts/test-skupiny-pristup.ts
 *
 * 1) Migrace D2 v transakci s ROLLBACK (testovací DB zůstane, jak byla): stav jako produkce před D2 (všechno 'public',
 *    starý CHECK, Rodina z D1) → převod public → group / private, CHECK s 'group', zámek D1 kroků, idempotence,
 *    pojistka pro 'public' ze starého buildu během nasazení, návratové SQL z PRODUKCE.md.
 * 2) Přes API (fixture sada „pristup“: skupina a, b, c, zmena; cizí účet mimo skupinu; admin aplikace):
 *    cizí účet nevidí recept, fotku, historii ani se neobjeví v /api/users; člen vidí; editor jen spolučlen;
 *    'public' z dnešní APK → skupina autora; admin vidí cizí soukromý recept se štítkem „Soukromé“.
 * 3) Smazání účtu (O2, src/lib/ucet-smazani.ts): skupinové recepty zůstanou skupině, soukromé i s fotkou pryč.
 */
import "./test-guard";
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { randomUUID, randomBytes } from "crypto";
import type { PoolClient } from "pg";
import { hashPassword } from "@better-auth/utils/password";
import { pool } from "../src/db";
import { migrateAppka, MIGRACE_D2, MIGRACE_RODINA } from "../src/scripts/migrate-appka";
import { deleteAccountWithRecipes } from "../src/lib/ucet-smazani";
import { processAndSavePhoto } from "../src/lib/photos";

const BASE = process.env.TEST_BASE_URL || `http://localhost:${process.env.TEST_PORT || 3011}`;
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(BASE)) {
  console.error(`ODMÍTNUTO: TEST_BASE_URL musí být lokální (${BASE}).`);
  process.exit(2);
}
const SET = "pristup";

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    pass++;
    console.log(`  ok   ${name}`);
  } else {
    fail++;
    console.log(`  FAIL ${name}${detail ? ` · ${detail}` : ""}`);
  }
}
const eq = (name: string, got: unknown, want: unknown) =>
  check(`${name} (${JSON.stringify(got)})`, JSON.stringify(got) === JSON.stringify(want), `čekáno ${JSON.stringify(want)}`);

async function one<T = Record<string, unknown>>(c: PoolClient | typeof pool, q: string, p: unknown[] = []): Promise<T> {
  return (await c.query(q, p)).rows[0] as T;
}
const n = async (c: PoolClient | typeof pool, q: string, p: unknown[] = []) => Number((await one<{ n: string }>(c, q, p)).n);

const VIS_CHECK = `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'recipes_visibility_check'`;
/** Otisk receptů bez visibility (převod smí měnit jen visibility). */
const RECIPES_MD5_BEZ_VIS = `SELECT md5(string_agg(t::text, '|' ORDER BY (t).id)) AS h
  FROM (SELECT r.id, r.title, r.user_id, r.group_id, r.updated_at, r.deleted_at, r.photo_key, r.copied_from FROM recipes r) t`;
/** Návrat D2 z docs/PRODUKCE.md (kap. 2.4 a 2.7): musí zůstat stejný jako v dokumentu. */
const NAVRAT_D2 = `
  UPDATE recipes SET visibility = 'public'
    WHERE visibility = 'group' AND group_id = (SELECT id FROM groups WHERE legacy_family);
  DELETE FROM app_migrations WHERE name = 'd2-viditelnost-skupina';`;

// ───────────────────────── 1) migrace D2 ─────────────────────────

async function insertUser(c: PoolClient, uname: string, isAdmin = false): Promise<string> {
  const id = randomUUID();
  await c.query(
    `INSERT INTO "user" (id, name, email, email_verified, username, display_username, is_admin)
     VALUES ($1, $2, $3, true, $2, $2, $4)`,
    [id, uname, `${uname}@recepty.local`, isAdmin]
  );
  return id;
}
async function insertRecipe(c: PoolClient, title: string, userId: string, visibility: string, groupId: number | null) {
  const r = await c.query<{ id: number }>(
    `INSERT INTO recipes (title, ingredients, instructions, photo_key, user_id, visibility, group_id)
     VALUES ($1, '[]'::jsonb, 'x', $2, $3, $4, $5) RETURNING id`,
    [title, `${randomUUID()}.webp`, userId, visibility, groupId]
  );
  return r.rows[0].id;
}

async function testMigrace() {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    console.log("== Migrace D2 (v transakci, na konci ROLLBACK)");
    await migrateAppka(c); // pojistka: D1 a D2 na testovací DB
    // Stav jako na produkci po D1, před D2: Rodina existuje, všechny recepty členů 'public', starý CHECK, bez zámku D2.
    const fam = await one<{ id: number }>(c, `SELECT id FROM groups WHERE legacy_family`);
    check("Rodina v testovací DB existuje (D1)", Boolean(fam?.id));
    await c.query(`DELETE FROM app_migrations WHERE name = $1`, [MIGRACE_D2]);
    await c.query(`UPDATE recipes SET visibility = 'public' WHERE visibility = 'group'`);
    await c.query(`ALTER TABLE recipes DROP CONSTRAINT recipes_visibility_check`);
    await c.query(`ALTER TABLE recipes ADD CONSTRAINT recipes_visibility_check CHECK (visibility IN ('private', 'public'))`);
    const owner = await insertUser(c, `t_pristupm_vlastnik_${Date.now()}`);
    await c.query(`INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, 'member')`, [fam.id, owner]);
    const pubFam = await insertRecipe(c, "Test D2: veřejný v Rodině", owner, "public", fam.id);
    // recept účtu mimo Rodinu bez skupiny (D1 doplněk group_id ho nechytí, převod ho musí udělat soukromým)
    const outsider = await insertUser(c, `t_pristupm_mimo_${Date.now()}`);
    const pubNoGroup = await insertRecipe(c, "Test D2: veřejný bez skupiny", outsider, "public", null);
    const priv = await insertRecipe(c, "Test D2: soukromý", owner, "private", fam.id);

    const before = {
      pubWithGroup: await n(c, `SELECT count(*) n FROM recipes WHERE visibility = 'public' AND group_id IS NOT NULL`),
      pubNoGroup: await n(c, `SELECT count(*) n FROM recipes WHERE visibility = 'public' AND group_id IS NULL`),
      private: await n(c, `SELECT count(*) n FROM recipes WHERE visibility = 'private'`),
      famPublic: await n(c, `SELECT count(*) n FROM recipes WHERE visibility = 'public' AND group_id = $1`, [fam.id]),
    };
    const md5Before = (await one<{ h: string }>(c, RECIPES_MD5_BEZ_VIS)).h;
    // id:visibility receptů Rodiny: návratové SQL je musí vrátit přesně
    const famVisMd5 = `SELECT md5(string_agg(id || ':' || visibility, ',' ORDER BY id)) h FROM recipes WHERE group_id = ${Number(fam.id)}`;
    const famVisBefore = (await one<{ h: string }>(c, famVisMd5)).h;
    const groupsBefore = await one(c, `SELECT (SELECT count(*) FROM groups)::int g, (SELECT count(*) FROM group_members)::int m`);

    const s1 = await migrateAppka(c);
    eq("D2: krok proběhl", s1.d2?.d2, "hotovo");
    eq("D2: CHECK rozšířen", s1.d2?.checkRozsiren, true);
    eq("public se skupinou → group", s1.d2?.naSkupinu, before.pubWithGroup);
    eq("public bez skupiny → private", s1.d2?.naSoukrome, before.pubNoGroup);
    eq("žádný recept 'public'", await n(c, `SELECT count(*) n FROM recipes WHERE visibility = 'public'`), 0);
    eq("soukromé zůstaly + převedené bez skupiny", await n(c, `SELECT count(*) n FROM recipes WHERE visibility = 'private'`), before.private + before.pubNoGroup);
    eq("konkrétní recepty", [
      (await one<{ v: string }>(c, `SELECT visibility v FROM recipes WHERE id = $1`, [pubFam])).v,
      (await one<{ v: string }>(c, `SELECT visibility v FROM recipes WHERE id = $1`, [pubNoGroup])).v,
      (await one<{ v: string }>(c, `SELECT visibility v FROM recipes WHERE id = $1`, [priv])).v,
    ], ["group", "private", "private"]);
    check("CHECK obsahuje private, group, public", /'private'.*'group'.*'public'/.test((await one<{ def: string }>(c, VIS_CHECK)).def));
    eq("recepty beze změny kromě visibility (md5)", (await one<{ h: string }>(c, RECIPES_MD5_BEZ_VIS)).h, md5Before);
    eq("skupiny a členové beze změny", await one(c, `SELECT (SELECT count(*) FROM groups)::int g, (SELECT count(*) FROM group_members)::int m`), groupsBefore);
    eq("app_migrations: zámek D2", await n(c, `SELECT count(*) n FROM app_migrations WHERE name = $1`, [MIGRACE_D2]), 1);
    let bad = "";
    await c.query("SAVEPOINT spatna");
    try {
      await c.query(`UPDATE recipes SET visibility = 'svet' WHERE id = $1`, [priv]);
    } catch (e) {
      bad = e instanceof Error ? e.message : String(e);
    }
    await c.query("ROLLBACK TO SAVEPOINT spatna");
    check("CHECK dál odmítne neznámou hodnotu", /recipes_visibility_check/.test(bad), bad || "prošlo");

    console.log("== Migrace D2 2× (idempotence, zámek D1 kroků)");
    const strayMember = await insertRecipe(c, "Test D2: člen Rodiny bez skupiny", owner, "private", null);
    const s2 = await migrateAppka(c);
    eq("D2: už bylo, CHECK beze změny, nic k převodu", [s2.d2?.d2, s2.d2?.checkRozsiren, s2.d2?.naSkupinu, s2.d2?.naSoukrome], ["uz-bylo", false, 0, 0]);
    eq("D1 opakovaný krok zamčený: recept člena bez skupiny zůstal bez group_id", [s2.doplnenoReceptu, (await one<{ g: number | null }>(c, `SELECT group_id g FROM recipes WHERE id = $1`, [strayMember])).g], [0, null]);
    await c.query("SAVEPOINT d1_zamek");
    await c.query(`DELETE FROM app_migrations WHERE name = $1`, [MIGRACE_RODINA]);
    const novy = await insertUser(c, `t_pristupm_novy_${Date.now()}`);
    const s3 = await migrateAppka(c);
    eq("D1 jednorázový krok po D2 neběží (nový účet nepřidán do Rodiny)", [s3.rodina, await n(c, `SELECT count(*) n FROM group_members WHERE user_id = $1`, [novy])], ["uz-bylo", 0]);
    await c.query("ROLLBACK TO SAVEPOINT d1_zamek");

    console.log("== Čistá DB: migrace před založením účtů (migrate.ts před seed-admin)");
    await c.query("SAVEPOINT prazdna");
    await c.query(`DELETE FROM app_migrations`);
    await c.query(`DELETE FROM groups`);
    await c.query(`DELETE FROM "user"`);
    const e1 = await migrateAppka(c);
    eq("bez účtů: D1 přeskočeno, D2 čeká, nic nezapsáno", [e1.rodina, e1.d2?.d2, await n(c, `SELECT count(*) n FROM app_migrations`)], ["preskoceno", "ceka-na-d1", 0]);
    const prvni = await insertUser(c, `t_pristupm_prvni_${Date.now()}`, true);
    const e2 = await migrateAppka(c);
    eq("po založení účtu: Rodina i D2 proběhnou", [e2.rodina, e2.d2?.d2, await n(c, `SELECT count(*) n FROM group_members m JOIN groups g ON g.id = m.group_id WHERE g.legacy_family AND m.user_id = $1`, [prvni])], ["hotovo", "hotovo", 1]);
    await c.query("ROLLBACK TO SAVEPOINT prazdna");

    console.log("== Návrat D2 (SQL z PRODUKCE.md)");
    await c.query("SAVEPOINT navrat");
    await c.query(NAVRAT_D2);
    eq("Rodina: id:visibility přesně jako před D2", (await one<{ h: string }>(c, famVisMd5)).h, famVisBefore);
    eq("Rodina: 'public' jako před D2, žádný 'group'", [
      await n(c, `SELECT count(*) n FROM recipes WHERE visibility = 'public' AND group_id = $1`, [fam.id]),
      await n(c, `SELECT count(*) n FROM recipes WHERE visibility = 'group' AND group_id = $1`, [fam.id]),
    ], [before.famPublic, 0]);
    eq("zámek D2 smazán", await n(c, `SELECT count(*) n FROM app_migrations WHERE name = $1`, [MIGRACE_D2]), 0);
    const s5 = await migrateAppka(c);
    eq("nové nasazení D2 po návratu převede znovu", [s5.d2?.d2, s5.d2?.naSkupinu], ["hotovo", before.famPublic]);
    await c.query("ROLLBACK TO SAVEPOINT navrat");

    console.log("== Starý build během nasazení uloží 'public'");
    const late = await insertRecipe(c, "Test D2: ze starého buildu", owner, "public", fam.id);
    const s4 = await migrateAppka(c);
    eq("další běh převede i pozdní 'public'", [s4.d2?.naSkupinu, (await one<{ v: string }>(c, `SELECT visibility v FROM recipes WHERE id = $1`, [late])).v], [1, "group"]);
  } finally {
    await c.query("ROLLBACK").catch(() => {});
    c.release();
  }
}

// ───────────────────────── 2) API ─────────────────────────

interface FixUser { id: string; username: string; password: string }
interface Fix {
  users: Record<"a" | "b" | "c" | "zmena" | "cizi", FixUser>;
  recipes: Record<string, { id: number; photo_key: string }>;
  group_id: number;
}

function fixture(...args: string[]): string {
  return execFileSync("node", ["--env-file=.env.test", "--import", "tsx", "scripts/test-fixtures.ts", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
}

/** Přihlášení přes web (cookie relace) pro stránky /recepty/… (proxy pustí stránky jen s cookie). */
async function cookieLogin(username: string, password: string): Promise<string> {
  const res = await fetch(`${BASE}/api/auth/sign-in/username`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE },
    body: JSON.stringify({ username, password }),
  });
  const cookies = res.headers.getSetCookie().map((c) => c.split(";")[0]);
  if (cookies.length === 0) throw new Error(`Přihlášení (cookie) ${username} selhalo (${res.status}).`);
  return cookies.join("; ");
}
async function page(cookie: string, url: string): Promise<{ status: number; text: string }> {
  const res = await fetch(`${BASE}${url}`, { headers: { Cookie: cookie }, redirect: "manual" });
  return { status: res.status, text: await res.text() };
}

async function login(username: string, password: string): Promise<string> {
  const res = await fetch(`${BASE}/api/auth/sign-in/username`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  const token = res.headers.get("set-auth-token");
  if (!token) throw new Error(`Přihlášení ${username} selhalo (${res.status}).`);
  return token;
}

type Resp = { status: number; json: any; text: string }; // eslint-disable-line @typescript-eslint/no-explicit-any
async function api(token: string, method: string, url: string, body?: unknown): Promise<Resp> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${url}`, { method, headers, body: payload, redirect: "manual" });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}
const ids = (list: unknown): number[] => {
  const arr = Array.isArray(list) ? list : ((list as { recipes?: unknown[]; items?: unknown[] })?.recipes ?? (list as { items?: unknown[] })?.items ?? []);
  return (arr as { id: number }[]).map((r) => r.id);
};
function form(fields: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  return f;
}

async function createAdmin(): Promise<FixUser> {
  const username = `t_${SET}_admin`;
  const id = randomUUID();
  const password = `t-${randomBytes(9).toString("base64url")}`;
  await pool.query(
    `INSERT INTO "user" (id, name, email, email_verified, username, display_username, is_admin, must_change_password)
     VALUES ($1, $2, $3, true, $2, $2, true, false)`,
    [id, username, `${username}@recepty.local`]
  );
  await pool.query(
    `INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at)
     VALUES ($1, $2, 'credential', $2, $3, now(), now())`,
    [randomUUID(), id, await hashPassword(password)]
  );
  return { id, username, password };
}

async function testApi() {
  console.log("== API: příprava (fixture sada pristup)");
  const fix = JSON.parse(fixture("setup", SET)) as Fix;
  const admin = await createAdmin();
  const { a, b, c, cizi } = fix.users;
  const G = fix.group_id;
  const SV = fix.recipes.svickova;
  const PRIV_B = fix.recipes.soukromy_b;
  const [TA, TB, TC, TX, TADM] = [
    await login(a.username, a.password),
    await login(b.username, b.password),
    await login(c.username, c.password),
    await login(cizi.username, cizi.password),
    await login(admin.username, admin.password),
  ];
  eq("fixture: recept A je skupinový ve skupině sady", (await one<{ v: string; g: number }>(pool, `SELECT visibility v, group_id g FROM recipes WHERE id = $1`, [SV.id])), { v: "group", g: G });

  console.log("== Recept a fotka");
  eq("člen C: detail 200", (await api(TC, "GET", `/api/recipes/${SV.id}`)).status, 200);
  eq("cizí: detail 404", (await api(TX, "GET", `/api/recipes/${SV.id}`)).status, 404);
  check("člen C: seznam obsahuje recepty skupiny", ids((await api(TC, "GET", `/api/recipes?tag=tfix`)).json).includes(SV.id));
  eq("cizí: seznam tfix bez receptů skupiny", ids((await api(TX, "GET", `/api/recipes?tag=tfix`)).json).filter((x) => Object.values(fix.recipes).some((r) => r.id === x)), []);
  eq("člen C: fotka 200", (await api(TC, "GET", `/api/photos/${SV.photo_key}`)).status, 200);
  eq("člen C: náhled 200", (await api(TC, "GET", `/api/photos/${SV.photo_key}?thumb`)).status, 200);
  eq("cizí: fotka 404", (await api(TX, "GET", `/api/photos/${SV.photo_key}`)).status, 404);
  eq("cizí: náhled 404", (await api(TX, "GET", `/api/photos/${SV.photo_key}?thumb`)).status, 404);
  eq("cizí: oblíbené 404", (await api(TX, "POST", `/api/recipes/${SV.id}/favorite`)).status, 404);
  eq("cizí: kopie 404", (await api(TX, "POST", `/api/recipes/${SV.id}/copy`)).status, 404);
  eq("cizí: sdílecí odkaz 404", (await api(TX, "POST", `/api/recipes/${SV.id}/share`)).status, 404);
  eq("cizí: vařím 404", (await api(TX, "POST", `/api/recipes/${SV.id}/decision`, { decision: "cook" })).status, 404);
  eq("člen C: PATCH 403 (jen čte)", (await api(TC, "PATCH", `/api/recipes/${SV.id}`, { title: "x" })).status, 403);
  eq("člen C: kopie 201", (await api(TC, "POST", `/api/recipes/${SV.id}/copy`)).status, 201);
  eq("člen C: sdílecí odkaz 200", (await api(TC, "POST", `/api/recipes/${SV.id}/share`)).status, 200);

  console.log("== Historie a vaření jen v rámci skupiny");
  eq("B (člen) vaří svíčkovou", (await api(TB, "POST", `/api/recipes/${SV.id}/decision`, { decision: "cook" })).status, 200);
  const histC = await api(TC, "GET", `/api/history?limit=100`);
  check("člen C: historie obsahuje vaření B", histC.json?.items?.some((i: { recipe: { id: number }; by_me: boolean }) => i.recipe.id === SV.id && !i.by_me));
  const histX = await api(TX, "GET", `/api/history?limit=100`);
  check("cizí: historie bez receptů skupiny", histX.status === 200 && !histX.json.items.some((i: { recipe: { id: number } }) => i.recipe.id === SV.id));
  check("cizí: v historii žádné cizí vaření", histX.json.items.every((i: { by_me: boolean }) => i.by_me));
  await pool.query(`DELETE FROM group_members WHERE group_id = $1 AND user_id = $2`, [G, b.id]);
  const histC2 = await api(TC, "GET", `/api/history?limit=100`);
  check("B odešel ze skupiny: C už jeho vaření nevidí", !histC2.json.items.some((i: { recipe: { id: number }; by_me: boolean }) => i.recipe.id === SV.id && !i.by_me));
  const cookC = (await api(TC, "GET", `/api/recipes/${SV.id}`)).json?.cooking;
  eq("B odešel: lhůta vaření u C se nepočítá", [cookC?.cook_count, cookC?.in_cooldown], [0, false]);
  await pool.query(`INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, 'member')`, [G, b.id]);
  const cookC2 = (await api(TC, "GET", `/api/recipes/${SV.id}`)).json?.cooking;
  eq("B zpět: domácnost počítá jeho vaření", [cookC2?.cook_count, cookC2?.in_cooldown, cookC2?.last_cooked_by], [1, true, b.username]);

  console.log("== /api/users a editoři");
  const usersC = await api(TC, "GET", `/api/users`);
  const uidsC = (usersC.json?.users ?? []).map((u: { id: string }) => u.id);
  check("člen C: /api/users obsahuje spolučleny a, b", uidsC.includes(a.id) && uidsC.includes(b.id));
  check("člen C: /api/users neobsahuje cizí účet ani admina mimo skupinu", !uidsC.includes(cizi.id) && !uidsC.includes(admin.id));
  const usersX = await api(TX, "GET", `/api/users`);
  eq("cizí (bez skupiny): /api/users prázdné", [usersX.status, usersX.json?.users], [200, []]);
  eq("A přidá cizí účet jako editora → 404", (await api(TA, "POST", `/api/recipes/${SV.id}/editors`, { user_id: cizi.id })).status, 404);
  eq("A přidá cizí účet podle jména → 404", (await api(TA, "POST", `/api/recipes/${SV.id}/editors`, { username: cizi.username })).status, 404);
  eq("A přidá spolučlena C → 200", (await api(TA, "POST", `/api/recipes/${SV.id}/editors`, { user_id: c.id })).status, 200);
  eq("editor C: PATCH 200", (await api(TC, "PATCH", `/api/recipes/${SV.id}`, { title: "Test: svíčková (C)" })).status, 200);
  eq("cizí: editory nevidí (404)", (await api(TX, "GET", `/api/recipes/${SV.id}/editors`)).status, 404);

  console.log("== Viditelnost: 'public' z dnešní APK, přepínání");
  const pa = await api(TA, "POST", `/api/recipes`, form({ title: "Test: z APK", instructions: "Uvařit.", ingredients: "1 ks cibule", visibility: "public" }));
  eq("A: POST public → group ve skupině autora", [pa.status, pa.json?.visibility, pa.json?.group_id], [201, "group", G]);
  eq("člen B vidí recept z APK", (await api(TB, "GET", `/api/recipes/${pa.json?.id}`)).status, 200);
  const px = await api(TX, "POST", `/api/recipes`, form({ title: "Test: cizí z APK", instructions: "Uvařit.", ingredients: "1 ks cibule", visibility: "public" }));
  eq("cizí bez skupiny: POST public → private, bez skupiny", [px.status, px.json?.visibility, px.json?.group_id], [201, "private", null]);
  eq("cizí: přepnout na skupinu → 400 (není ve skupině)", (await api(TX, "PATCH", `/api/recipes/${px.json?.id}`, { visibility: "group" })).status, 400);
  eq("člen A nevidí soukromý recept cizího", (await api(TA, "GET", `/api/recipes/${px.json?.id}`)).status, 404);
  eq("A: přepne svůj recept na soukromý", (await api(TA, "PATCH", `/api/recipes/${pa.json?.id}`, { visibility: "private" })).json?.visibility, "private");
  eq("člen B ho už nevidí", (await api(TB, "GET", `/api/recipes/${pa.json?.id}`)).status, 404);
  const back = await api(TA, "PATCH", `/api/recipes/${pa.json?.id}`, form({ visibility: "group" }));
  eq("A: zpět na skupinu (multipart)", [back.status, back.json?.visibility, back.json?.group_id], [200, "group", G]);
  eq("člen B ho zase vidí", (await api(TB, "GET", `/api/recipes/${pa.json?.id}`)).status, 200);
  eq("PATCH bez visibility nic nemění", (await api(TA, "PATCH", `/api/recipes/${pa.json?.id}`, { title: "Test: z APK 2" })).json?.visibility, "group");
  // starý řádek 'public' (uložený buildem před D2) se čte jako skupina, ne „všichni“
  const legacy = (await pool.query<{ id: number }>(
    `INSERT INTO recipes (title, ingredients, instructions, photo_key, user_id, visibility, group_id)
     VALUES ('Test: starý public', '[]'::jsonb, 'x', $1, $2, 'public', $3) RETURNING id`,
    [`${randomUUID()}.webp`, a.id, G]
  )).rows[0].id;
  eq("starý 'public': člen vidí, cizí ne", [(await api(TB, "GET", `/api/recipes/${legacy}`)).status, (await api(TX, "GET", `/api/recipes/${legacy}`)).status], [200, 404]);

  console.log("== Admin aplikace (O3)");
  const admPriv = await api(TADM, "GET", `/api/recipes/${PRIV_B.id}`);
  eq("admin: cizí soukromý recept 200", [admPriv.status, admPriv.json?.visibility], [200, "private"]);
  check("admin: v seznamu cizí soukromé recepty nejsou", !ids((await api(TADM, "GET", `/api/recipes?tag=tfix`)).json).includes(PRIV_B.id));
  eq("admin: fotka cizího soukromého 200", (await api(TADM, "GET", `/api/photos/${PRIV_B.photo_key}`)).status, 200);
  const CADM = await cookieLogin(admin.username, admin.password);
  const CB = await cookieLogin(b.username, b.password);
  const pageAdm = await page(CADM, `/recepty/${PRIV_B.id}`);
  check("admin: detail cizího soukromého má štítek „Soukromé“", pageAdm.status === 200 && pageAdm.text.includes(">Soukromé<"), `status ${pageAdm.status}`);
  const pageB = await page(CB, `/recepty/${PRIV_B.id}`);
  check("vlastník B: u svého soukromého štítek nemá", pageB.status === 200 && !pageB.text.includes(">Soukromé<"), `status ${pageB.status}`);
  const pageGroup = await page(CADM, `/recepty/${SV.id}`);
  check("admin: skupinový recept bez štítku „Soukromé“", pageGroup.status === 200 && !pageGroup.text.includes(">Soukromé<"), `status ${pageGroup.status}`);
  eq("cizí: detail cizího soukromého 404", (await api(TX, "GET", `/api/recipes/${PRIV_B.id}`)).status, 404);
  // stránky (cookie): cizí účet nesmí dostat název receptu ani v <head> (generateMetadata)
  const CX = await cookieLogin(cizi.username, cizi.password);
  const svTitle = (await one<{ t: string }>(pool, `SELECT title t FROM recipes WHERE id = $1`, [SV.id])).t;
  for (const url of [`/recepty/${SV.id}`, `/recepty/${SV.id}/upravit`, `/recepty/${PRIV_B.id}`]) {
    const pg = await page(CX, url);
    const title = url.includes(String(PRIV_B.id)) ? "Test: soukromý oběd B" : svTitle;
    check(`cizí: stránka ${url.replace(/\d+/, "<id>")} neprozradí název`, !pg.text.includes(title), `status ${pg.status}`);
  }
  const pgC = await page(await cookieLogin(c.username, c.password), `/recepty/${SV.id}`);
  check("člen C: stránka receptu s názvem", pgC.status === 200 && pgC.text.includes(svTitle), `status ${pgC.status}`);

  console.log("== Smazání účtu (O2)");
  const leaver = await createLeaver(G);
  const st = await deleteAccountWithRecipes(leaver.id);
  eq("smazáno 1 soukromý, 1 skupinový ponechán", [st.smazanoReceptu, st.ponechanoSkupine], [1, 1]);
  eq("skupinový recept zůstal skupině bez autora", await one(pool, `SELECT user_id, visibility, group_id FROM recipes WHERE id = $1`, [leaver.groupRecipe]), { user_id: null, visibility: "group", group_id: G });
  eq("soukromý recept pryč", await n(pool, `SELECT count(*) n FROM recipes WHERE id = $1`, [leaver.privRecipe]), 0);
  eq("soubor fotky soukromého receptu pryč", fs.existsSync(path.join("data", "uploads", leaver.privKey)), false);
  eq("uploads řádek fotky pryč", await n(pool, `SELECT count(*) n FROM uploads WHERE key = $1`, [leaver.privKey]), 0);
  eq("členové skupiny recept bez autora dál vidí", (await api(TC, "GET", `/api/recipes/${leaver.groupRecipe}`)).status, 200);
  eq("cizí ho nevidí", (await api(TX, "GET", `/api/recipes/${leaver.groupRecipe}`)).status, 404);
  await pool.query(`DELETE FROM recipes WHERE id = ANY($1::int[])`, [[leaver.groupRecipe, legacy]]);
}

async function createLeaver(groupId: number) {
  const id = randomUUID();
  const uname = `t_${SET}_odchazi`;
  await pool.query(
    `INSERT INTO "user" (id, name, email, email_verified, username, display_username, is_admin)
     VALUES ($1, $2, $3, true, $2, $2, false)`,
    [id, uname, `${uname}@recepty.local`]
  );
  await pool.query(`INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, 'member')`, [groupId, id]);
  const sharp = (await import("sharp")).default;
  const img = await sharp({ create: { width: 64, height: 48, channels: 3, background: { r: 10, g: 20, b: 30 } } }).jpeg().toBuffer();
  const privKey = await processAndSavePhoto(img, { userId: id });
  const ins = async (title: string, visibility: string, key: string) =>
    (await pool.query<{ id: number }>(
      `INSERT INTO recipes (title, ingredients, instructions, photo_key, user_id, visibility, group_id)
       VALUES ($1, '[]'::jsonb, 'x', $2, $3, $4, $5) RETURNING id`,
      [title, key, id, visibility, groupId]
    )).rows[0].id;
  return {
    id,
    privKey,
    privRecipe: await ins("Test: soukromý odcházejícího", "private", privKey),
    groupRecipe: await ins("Test: skupinový odcházejícího", "group", `${randomUUID()}.webp`),
  };
}

async function main() {
  try {
    await testMigrace();
    await testApi();
  } finally {
    try {
      fixture("cleanup", SET);
    } catch {
      /* úklid nesmí zakrýt výsledek */
    }
    await pool.end();
  }
  console.log(`\n${pass} ok, ${fail} chyb`);
  if (fail > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
