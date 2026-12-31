/**
 * D5 skupiny a pozvánky (docs/PRODUKCE.md kap. 4, 5.2, 10) proti testovací DB a běžícímu `next dev`
 * (scripts/test-server.sh start; adresa TEST_BASE_URL z .env.test).
 *   node --env-file=.env.test --import tsx scripts/test-skupiny.ts
 *
 * 1) Migrace D5 v transakci s ROLLBACK: stav jako produkce (Rodina: vlastník receptů = owner, admin aplikace = admin, 164 receptů 'group'),
 *    migrace 2× nic nezmění (md5 receptů, členů, app_migrations), oba vidí 164 (stejná SQL jako seznamy), cizí 0;
 *    kdo z Rodiny odešel, toho migrace zpátky nepřidá.
 * 2) Přes API (účty t_skd5_*): stav jako produkce v obyčejné skupině („lenka“ 164 receptů, „adam“ admin aplikace a správce skupiny),
 *    vytvoření, pozvání, přijetí (max_uses, expirace, zrušení, cizí e-mail, už člen), role a oprávnění, odchod (recepty → private, editoři),
 *    předání vlastnictví, smazání, poslední člen, limity, cizí účet bez přístupu (IDOR), stránky, výchozí skupina nového receptu.
 *    Na konci Lenka i Adam dál vidí všech 164 receptů.
 * 3) Rodina (legacy_family) v testovací DB nejde smazat ani opustit posledním členem; smazání účtu předá vlastnictví skupiny.
 */
import "./test-guard";
import { createHash, randomUUID, randomBytes } from "crypto";
import type { PoolClient } from "pg";
import { hashPassword } from "@better-auth/utils/password";
import { pool } from "../src/db";
import { migrateAppka } from "../src/scripts/migrate-appka";
import { visibleRecipeSql } from "../src/lib/recipe-access";
import { defaultGroupIdFor, deleteGroup, leaveOrRemove, SkupinaChyba } from "../src/lib/skupiny";
import { deleteAccountWithRecipes } from "../src/lib/ucet-smazani";
import { pozvanka } from "../src/lib/email-sablony";
import { bezpecnyNavrat } from "../src/lib/navrat";
import { deletePhotoFile } from "../src/lib/photos";

const BASE = process.env.TEST_BASE_URL || `http://localhost:${process.env.TEST_PORT || 3011}`;
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(BASE)) {
  console.error(`ODMÍTNUTO: TEST_BASE_URL musí být lokální (${BASE}).`);
  process.exit(2);
}
const PFX = "t_skd5_";
const TAG = "tfixd5";
const RODINA_RECEPTU = 164;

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

// ───────────────────────── 1) migrace D5 (transakce, ROLLBACK) ─────────────────────────

async function insertUserTx(c: PoolClient, uname: string, isAdmin = false): Promise<string> {
  const id = randomUUID();
  await c.query(
    `INSERT INTO "user" (id, name, email, email_verified, username, display_username, is_admin)
     VALUES ($1, $2, $3, true, $2, $2, $4)`,
    [id, uname, `${uname}@recepty.local`, isAdmin]
  );
  return id;
}

async function testMigrace() {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    console.log("== Migrace D5 (v transakci, na konci ROLLBACK): stav jako produkce");
    await migrateAppka(c);
    const fam = await one<{ id: number }>(c, `SELECT id FROM groups WHERE legacy_family`);
    check("Rodina v testovací DB existuje", Boolean(fam?.id));
    // stav jako produkce: Lenka (ne admin) = owner a vlastník všech receptů, Adam (admin aplikace) = admin Rodiny, 164 receptů 'group'
    const lenka = await insertUserTx(c, `${PFX}m_lenka_${Date.now()}`);
    const adam = await insertUserTx(c, `${PFX}m_adam_${Date.now()}`, true);
    const cizi = await insertUserTx(c, `${PFX}m_cizi_${Date.now()}`);
    await c.query(`DELETE FROM group_members WHERE group_id = $1`, [fam.id]);
    await c.query(`INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'admin')`, [fam.id, lenka, adam]);
    await c.query(`UPDATE recipes SET user_id = $1, group_id = $2, visibility = 'group', deleted_at = NULL`, [lenka, fam.id]);
    const chybi = RODINA_RECEPTU - (await n(c, `SELECT count(*) n FROM recipes`));
    for (let i = 0; i < chybi; i++) {
      await c.query(
        `INSERT INTO recipes (title, ingredients, instructions, photo_key, user_id, visibility, group_id)
         VALUES ($1, '[]'::jsonb, 'x', $2, $3, 'group', $4)`,
        [`Test D5 migrace ${i}`, `${randomUUID()}.webp`, lenka, fam.id]
      );
    }
    if (chybi < 0) await c.query(`DELETE FROM recipes WHERE id IN (SELECT id FROM recipes ORDER BY id DESC LIMIT $1)`, [-chybi]);
    eq("recepty jako na produkci", await n(c, `SELECT count(*) n FROM recipes WHERE group_id = $1 AND visibility = 'group'`, [fam.id]), RODINA_RECEPTU);

    // jako před D5: sloupec last_group_id ještě není
    await c.query(`ALTER TABLE "user" DROP COLUMN IF EXISTS last_group_id`);
    const md5 = async () => ({
      r: (await one<{ h: string }>(c, `SELECT md5(string_agg(t::text, '|' ORDER BY (t).id)) h FROM (SELECT * FROM recipes) t`)).h,
      m: (await one<{ h: string }>(c, `SELECT md5(string_agg(group_id || ':' || user_id || ':' || role, ',' ORDER BY group_id, user_id)) h FROM group_members`)).h,
      a: (await one<{ h: string }>(c, `SELECT string_agg(name, ',' ORDER BY name) h FROM app_migrations`)).h,
      g: (await one<{ h: string }>(c, `SELECT md5(string_agg(t::text, '|' ORDER BY (t).id)) h FROM (SELECT id, name, legacy_family, created_by FROM groups) t`)).h,
    });
    const before = await md5();
    const s1 = await migrateAppka(c);
    eq("D5: sloupec last_group_id přidán", s1.d5?.lastGroupIdPridan, true);
    const s2 = await migrateAppka(c);
    eq("D5: 2. běh nic nepřidá", s2.d5?.lastGroupIdPridan, false);
    eq("recepty, členové, skupiny a app_migrations beze změny (md5)", await md5(), before);
    eq("last_group_id všech účtů NULL", await n(c, `SELECT count(*) n FROM "user" WHERE last_group_id IS NOT NULL`), 0);

    const vidi = (u: string) => n(c, `SELECT count(*) n FROM recipes r WHERE ${visibleRecipeSql("r", "$1")}`, [u]);
    eq("Lenka vidí všech 164", await vidi(lenka), RODINA_RECEPTU);
    eq("Adam vidí všech 164", await vidi(adam), RODINA_RECEPTU);
    eq("cizí účet nevidí nic", await vidi(cizi), 0);
    eq("výchozí skupina Lenky = Rodina", await defaultGroupIdFor(lenka, c), fam.id);
    eq("výchozí skupina Adama = Rodina", await defaultGroupIdFor(adam, c), fam.id);

    // odchod z Rodiny (tak, jak ho dělá D5) a další migrace: nikoho nevrací, nic nepřesouvá
    await c.query(`DELETE FROM group_members WHERE group_id = $1 AND user_id = $2`, [fam.id, adam]);
    const adamRecept = await c.query<{ id: number }>(
      `INSERT INTO recipes (title, ingredients, instructions, photo_key, user_id, visibility, group_id)
       VALUES ('Test D5 bývalý člen', '[]'::jsonb, 'x', $1, $2, 'private', NULL) RETURNING id`,
      [`${randomUUID()}.webp`, adam]
    );
    await migrateAppka(c);
    eq("bývalý člen se do Rodiny nevrátil", await n(c, `SELECT count(*) n FROM group_members WHERE group_id = $1 AND user_id = $2`, [fam.id, adam]), 0);
    eq("jeho soukromý recept zůstal bez skupiny", (await one(c, `SELECT visibility, group_id FROM recipes WHERE id = $1`, [adamRecept.rows[0].id])), { visibility: "private", group_id: null });
  } finally {
    await c.query("ROLLBACK").catch(() => {});
    c.release();
  }
}

// ───────────────────────── 2) API ─────────────────────────

interface U {
  id: string;
  username: string;
  password: string;
  token: string;
}
interface Resp {
  status: number;
  json: Record<string, unknown> | null;
  text: string;
  headers: Headers;
}

async function createUser(suffix: string, opts: { isAdmin?: boolean; email?: string } = {}): Promise<Omit<U, "token">> {
  const id = randomUUID();
  const username = `${PFX}${suffix}`;
  const password = `t-${randomBytes(9).toString("base64url")}`;
  await pool.query(
    `INSERT INTO "user" (id, name, email, email_verified, username, display_username, is_admin, must_change_password)
     VALUES ($1, $2, $3, true, $2, $2, $4, false)`,
    [id, username, opts.email ?? `${username}@recepty.local`, Boolean(opts.isAdmin)]
  );
  await pool.query(
    `INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at)
     VALUES ($1, $2, 'credential', $2, $3, now(), now())`,
    [randomUUID(), id, await hashPassword(password)]
  );
  return { id, username, password };
}

async function login(u: Omit<U, "token">): Promise<U> {
  const res = await fetch(`${BASE}/api/auth/sign-in/username`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: u.username, password: u.password }),
  });
  const token = res.headers.get("set-auth-token");
  if (!token) throw new Error(`Přihlášení ${u.username} selhalo (${res.status}).`);
  return { ...u, token };
}
async function cookieLogin(u: Omit<U, "token">): Promise<string> {
  const res = await fetch(`${BASE}/api/auth/sign-in/username`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE },
    body: JSON.stringify({ username: u.username, password: u.password }),
  });
  const cookies = res.headers.getSetCookie().map((c) => c.split(";")[0]);
  if (cookies.length === 0) throw new Error(`Přihlášení (cookie) ${u.username} selhalo (${res.status}).`);
  return cookies.join("; ");
}

async function api(u: U | null, method: string, url: string, body?: unknown): Promise<Resp> {
  const headers: Record<string, string> = u ? { Authorization: `Bearer ${u.token}` } : {};
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${url}`, { method, headers, body: payload, redirect: "manual" });
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text, headers: res.headers };
}
async function page(cookie: string | null, url: string): Promise<Resp> {
  const res = await fetch(`${BASE}${url}`, { headers: cookie ? { Cookie: cookie } : {}, redirect: "manual" });
  return { status: res.status, json: null, text: await res.text(), headers: res.headers };
}

const tokenZ = (odkaz: unknown) => String(odkaz ?? "").split("/pozvanka/")[1] ?? "";
const sha = (t: string) => createHash("sha256").update(t).digest("hex");

async function countTag(u: U): Promise<number> {
  const r = await api(u, "GET", `/api/recipes?tag=${TAG}`);
  return Array.isArray(r.json) ? (r.json as unknown[]).length : -1;
}
async function newRecipe(u: U, title: string, fields: Record<string, string>): Promise<Resp> {
  const fd = new FormData();
  fd.append("title", title);
  fd.append("instructions", "Uvařit.");
  fd.append("ingredients", "1 ks cibule");
  fd.append("tags", JSON.stringify(["tfixd5x"]));
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return api(u, "POST", "/api/recipes", fd);
}
const recipeRow = (id: unknown) =>
  one<{ visibility: string; group_id: number | null; user_id: string | null }>(pool, `SELECT visibility, group_id, user_id FROM recipes WHERE id = $1`, [id]);
const lastGroup = async (userId: string) => (await one<{ g: number | null }>(pool, `SELECT last_group_id g FROM "user" WHERE id = $1`, [userId])).g;

async function cleanup() {
  const ids = (await pool.query<{ id: string }>(`SELECT id FROM "user" WHERE username LIKE $1`, [`${PFX}%`])).rows.map((r) => r.id);
  if (ids.length > 0) {
    await pool.query(`DELETE FROM groups WHERE NOT legacy_family AND (created_by = ANY($1::text[]) OR id IN (SELECT group_id FROM group_members WHERE user_id = ANY($1::text[])))`, [ids]);
    const del = await pool.query<{ photo_key: string | null }>(`DELETE FROM recipes WHERE user_id = ANY($1::text[]) RETURNING photo_key`, [ids]);
    for (const r of del.rows) if (r.photo_key) await deletePhotoFile(r.photo_key).catch(() => {});
    await pool.query(`DELETE FROM "user" WHERE id = ANY($1::text[])`, [ids]);
  }
  await pool.query(`DELETE FROM groups WHERE name LIKE 'T5 %' AND NOT legacy_family`);
}

async function testApi() {
  console.log("== API: stav jako produkce v obyčejné skupině");
  await cleanup();
  const lenka = await login(await createUser("lenka"));
  const adam = await login(await createUser("adam", { isAdmin: true }));
  const a = await login(await createUser("a"));
  const b = await login(await createUser("b"));
  const c = await login(await createUser("c"));
  const cizi = await login(await createUser("cizi"));
  const lim = await login(await createUser("limit"));
  const mailUser = await login(await createUser("mail", { email: "t_skd5_mail@example.test" }));
  const rod = await one<{ id: number }>(pool, `INSERT INTO groups (name, created_by) VALUES ('T5 Rodina', $1) RETURNING id`, [lenka.id]);
  await pool.query(`INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES ($1, $2, 'owner', now() - interval '1 day'), ($1, $3, 'admin', now() - interval '1 day')`, [rod.id, lenka.id, adam.id]);
  await pool.query(
    `INSERT INTO recipes (title, ingredients, instructions, photo_key, user_id, visibility, group_id, tags)
     SELECT 'Test D5 rodinný ' || i, '[]'::jsonb, 'x', gen_random_uuid() || '.webp', $1, 'group', $2, ARRAY[$3]
     FROM generate_series(1, $4) i`,
    [lenka.id, rod.id, TAG, RODINA_RECEPTU]
  );
  eq("Lenka vidí 164", await countTag(lenka), RODINA_RECEPTU);
  eq("Adam vidí 164", await countTag(adam), RODINA_RECEPTU);
  eq("cizí vidí 0", await countTag(cizi), 0);

  console.log("== Vytvoření skupiny");
  let r = await api(a, "POST", "/api/skupiny", { name: "  T5   Chata " });
  eq("POST /api/skupiny 201", r.status, 201);
  const chata = Number(r.json?.id);
  eq("název srovnaný, role owner", [r.json?.name, r.json?.role], ["T5 Chata", "owner"]);
  r = await api(a, "GET", "/api/skupiny");
  const moje = (r.json?.skupiny as { id: number; role: string; clenu: number }[]) ?? [];
  eq("GET /api/skupiny: Chata, owner, 1 člen", moje.filter((g) => g.id === chata).map((g) => [g.role, g.clenu]), [["owner", 1]]);
  eq("prázdný název 400", (await api(a, "POST", "/api/skupiny", { name: "  " })).status, 400);
  eq("81 znaků 400", (await api(a, "POST", "/api/skupiny", { name: "x".repeat(81) })).status, 400);
  eq("bez přihlášení 401", (await api(null, "GET", "/api/skupiny")).status, 401);
  for (let i = 0; i < 10; i++) await api(lim, "POST", "/api/skupiny", { name: `T5 limit ${i}` });
  r = await api(lim, "POST", "/api/skupiny", { name: "T5 limit 11" });
  eq("11. vlastněná skupina 409 limit", [r.status, r.json?.code], [409, "limit"]);

  console.log("== Pozvánka odkazem (max_uses 1)");
  r = await api(a, "POST", `/api/skupiny/${chata}/pozvanky`, {});
  eq("POST pozvánky 201", r.status, 201);
  let tok = tokenZ(r.json?.odkaz);
  check("odkaz /pozvanka/<43 znaků base64url>", /^[A-Za-z0-9_-]{43}$/.test(tok) && String(r.json?.odkaz).startsWith(BASE), String(r.json?.odkaz));
  eq("v DB jen sha256 tokenu", await n(pool, `SELECT count(*) n FROM group_invites WHERE token_hash = $1`, [sha(tok)]), 1);
  eq("token sám v DB není", await n(pool, `SELECT count(*) n FROM group_invites WHERE token_hash = $1 OR email = $1`, [tok]), 0);
  eq("platnost 7 dní, max 1, role member", await one(pool, `SELECT round(extract(epoch FROM expires_at - created_at) / 86400) AS dni, max_uses, role FROM group_invites WHERE token_hash = $1`, [sha(tok)]), { dni: "7", max_uses: 1, role: "member" });
  // stránka pozvánky bez přihlášení nic nespotřebuje
  let pg = await page(null, `/pozvanka/${tok}`);
  eq("stránka pozvánky bez přihlášení 200", pg.status, 200);
  check("stránka: název skupiny, Přihlásit se, návrat", pg.text.includes("T5 Chata") && pg.text.includes("Přihlásit se a přijmout") && pg.text.includes(`navrat=${encodeURIComponent(`/pozvanka/${tok}`)}`.replace(/&/g, "&amp;")));
  check("stránka: registrace zatím není", pg.text.includes("Zakládat si ho sami zatím nejde"));
  eq("stránka: Referrer-Policy no-referrer, no-store", [pg.headers.get("referrer-policy"), pg.headers.get("cache-control")?.includes("no-store")], ["no-referrer", true]);
  await pool.query("UPDATE group_members SET role = 'member' WHERE group_id = $1 AND user_id = $2", [chata, a.id]);
  try {
    eq("pozvánka po ztrátě role", (await api(b, "POST", `/api/pozvanky/${tok}/prijmout`)).status, 410);
  } finally {
    await pool.query("UPDATE group_members SET role = 'owner' WHERE group_id = $1 AND user_id = $2", [chata, a.id]);
  }
  eq("náhled nic nespotřeboval", await n(pool, `SELECT uses n FROM group_invites WHERE token_hash = $1`, [sha(tok)]), 0);
  r = await api(b, "POST", `/api/pozvanky/${tok}/prijmout`);
  eq("b přijme", [r.status, r.json?.groupId, r.json?.uzClenem], [200, chata, false]);
  r = await api(b, "POST", `/api/pozvanky/${tok}/prijmout`);
  eq("b znovu: už člen, nic se nespotřebuje", [r.status, r.json?.uzClenem], [200, true]);
  eq("uses = 1", await n(pool, `SELECT uses n FROM group_invites WHERE token_hash = $1`, [sha(tok)]), 1);
  r = await api(c, "POST", `/api/pozvanky/${tok}/prijmout`);
  eq("c: vyčerpaná 410", [r.status, r.json?.code], [410, "vycerpana"]);
  pg = await page(null, `/pozvanka/${tok}`);
  check("stránka vyčerpané pozvánky neukáže skupinu", pg.status === 200 && pg.text.includes("už byla použita") && !pg.text.includes("T5 Chata"));
  r = await api(a, "GET", `/api/skupiny/${chata}`);
  eq("členové: a owner, b member (bez e-mailů)", ((r.json?.clenove as { id: string; role: string }[]) ?? []).map((m) => [m.id === a.id ? "a" : m.id === b.id ? "b" : "?", m.role]), [["a", "owner"], ["b", "member"]]);
  check("odpověď členů bez e-mailů", !r.text.includes("@recepty.local"));

  console.log("== max_uses 2, expirace, zrušení, neplatný token");
  r = await api(a, "POST", `/api/skupiny/${chata}/pozvanky`, { maxUses: 2 });
  tok = tokenZ(r.json?.odkaz);
  eq("c přijme (1/2)", (await api(c, "POST", `/api/pozvanky/${tok}/prijmout`)).status, 200);
  eq("lenka přijme (2/2)", (await api(lenka, "POST", `/api/pozvanky/${tok}/prijmout`)).status, 200);
  eq("adam: vyčerpaná", (await api(adam, "POST", `/api/pozvanky/${tok}/prijmout`)).json?.code, "vycerpana");
  eq("maxUses 21 → 400", (await api(a, "POST", `/api/skupiny/${chata}/pozvanky`, { maxUses: 21 })).status, 400);
  eq("maxUses 0 → 400", (await api(a, "POST", `/api/skupiny/${chata}/pozvanky`, { maxUses: 0 })).status, 400);
  r = await api(a, "POST", `/api/skupiny/${chata}/pozvanky`, {});
  const tokExp = tokenZ(r.json?.odkaz);
  await pool.query(`UPDATE group_invites SET expires_at = now() - interval '1 minute' WHERE token_hash = $1`, [sha(tokExp)]);
  eq("prošlá pozvánka 410 vyprsela", (await api(adam, "POST", `/api/pozvanky/${tokExp}/prijmout`)).json?.code, "vyprsela");
  r = await api(a, "POST", `/api/skupiny/${chata}/pozvanky`, {});
  const tokZr = tokenZ(r.json?.odkaz);
  const zrId = Number(r.json?.id);
  r = await api(a, "GET", `/api/skupiny/${chata}/pozvanky`);
  check("GET pozvánky: aktivní je v seznamu, bez odkazu a otisku", ((r.json?.pozvanky as { id: number }[]) ?? []).some((p) => p.id === zrId) && !r.text.includes(tokZr) && !r.text.includes(sha(tokZr)));
  check("GET pozvánky: prošlá ani vyčerpaná v seznamu nejsou", ((r.json?.pozvanky as { id: number }[]) ?? []).length === 1);
  eq("zrušení 200", (await api(a, "DELETE", `/api/skupiny/${chata}/pozvanky/${zrId}`)).status, 200);
  eq("zrušená 410 zrusena", (await api(adam, "POST", `/api/pozvanky/${tokZr}/prijmout`)).json?.code, "zrusena");
  eq("neplatný token 404", (await api(adam, "POST", `/api/pozvanky/${"x".repeat(43)}/prijmout`)).status, 404);
  eq("nesmyslný token 404", (await api(adam, "POST", `/api/pozvanky/abc/prijmout`)).status, 404);
  eq("přijetí bez přihlášení 401", (await api(null, "POST", `/api/pozvanky/${tokZr}/prijmout`)).status, 401);
  check("adam není ve Chatě", (await n(pool, `SELECT count(*) n FROM group_members WHERE group_id = $1 AND user_id = $2`, [chata, adam.id])) === 0);

  console.log("== Pozvánka na e-mail");
  r = await api(a, "POST", `/api/skupiny/${chata}/pozvanky`, { email: " T_SKD5_Mail@Example.TEST ", maxUses: 5 });
  eq("e-mailová pozvánka 201, adresa malými, max 1, e-mail jen do logu", [r.status, r.json?.email, r.json?.maxUses, r.json?.emailVysledek], [201, "t_skd5_mail@example.test", 1, "jen-log"]);
  const tokMail = tokenZ(r.json?.odkaz);
  eq("špatná adresa 400", (await api(a, "POST", `/api/skupiny/${chata}/pozvanky`, { email: "neni-adresa" })).status, 400);
  r = await api(adam, "POST", `/api/pozvanky/${tokMail}/prijmout`);
  eq("cizí e-mail 403 jiny_email", [r.status, r.json?.code], [403, "jiny_email"]);
  check("chyba neprozradí adresu", !r.text.includes("example.test"));
  r = await api(mailUser, "POST", `/api/pozvanky/${tokMail}/prijmout`);
  eq("účet s tou adresou přijme", [r.status, r.json?.uzClenem], [200, false]);
  const mail = pozvanka("x@example.test", "https://x/pozvanka/t", { kdo: "<b>Eva</b>", skupina: "Chata & spol.", platnostDni: 7 });
  check("šablona pozvánky: escapované, 7 dní, bez emoji", mail.html.includes("&lt;b&gt;Eva&lt;/b&gt;") && mail.html.includes("Chata &amp; spol.") && mail.text.includes("7 dní") && !/\p{Extended_Pictographic}/u.test(mail.text + mail.html));

  console.log("== Role a oprávnění");
  eq("člen nezve 403", (await api(b, "POST", `/api/skupiny/${chata}/pozvanky`, {})).status, 403);
  eq("člen nevidí pozvánky 403", (await api(b, "GET", `/api/skupiny/${chata}/pozvanky`)).status, 403);
  eq("člen nepřejmenuje 403", (await api(b, "PATCH", `/api/skupiny/${chata}`, { name: "T5 X" })).status, 403);
  eq("člen nesmaže 403", (await api(b, "DELETE", `/api/skupiny/${chata}`)).status, 403);
  eq("člen neodebere 403", (await api(b, "DELETE", `/api/skupiny/${chata}/clenove/${c.id}`)).status, 403);
  eq("člen nemění role 403", (await api(b, "PATCH", `/api/skupiny/${chata}/clenove/${c.id}`, { role: "admin" })).status, 403);
  eq("vlastník: c → správce", (await api(a, "PATCH", `/api/skupiny/${chata}/clenove/${c.id}`, { role: "admin" })).json?.role, "admin");
  eq("neplatná role 400", (await api(a, "PATCH", `/api/skupiny/${chata}/clenove/${c.id}`, { role: "boss" })).status, 400);
  eq("správce zve 201", (await api(c, "POST", `/api/skupiny/${chata}/pozvanky`, {})).status, 201);
  eq("správce nezve správce 403", (await api(c, "POST", `/api/skupiny/${chata}/pozvanky`, { role: "admin" })).status, 403);
  eq("správce nemění role 403", (await api(c, "PATCH", `/api/skupiny/${chata}/clenove/${b.id}`, { role: "admin" })).status, 403);
  eq("správce neodebere vlastníka 403", (await api(c, "DELETE", `/api/skupiny/${chata}/clenove/${a.id}`)).status, 403);
  eq("správce přejmenuje", (await api(c, "PATCH", `/api/skupiny/${chata}`, { name: "T5 Chata u lesa" })).json?.name, "T5 Chata u lesa");
  eq("vlastník pozve správce", (await api(a, "POST", `/api/skupiny/${chata}/pozvanky`, { role: "admin" })).json?.role, "admin");
  eq("vlastník svou roli nemění 400", (await api(a, "PATCH", `/api/skupiny/${chata}/clenove/${a.id}`, { role: "member" })).status, 400);
  eq("nečlen jako cíl 404", (await api(a, "PATCH", `/api/skupiny/${chata}/clenove/${cizi.id}`, { role: "admin" })).status, 404);

  console.log("== Recepty ve více skupinách, výchozí skupina");
  // b je jen v Chatě; recept s group_id Chaty
  r = await newRecipe(b, "Test D5: recept b v Chatě", { visibility: "group", group_id: String(chata) });
  const bRecept = r.json?.id;
  eq("recept b: group v Chatě", [r.status, (await recipeRow(bRecept)).visibility, (await recipeRow(bRecept)).group_id], [201, "group", chata]);
  eq("last_group_id b = Chata", await lastGroup(b.id), chata);
  eq("a vidí recept b", (await api(a, "GET", `/api/recipes/${bRecept}`)).status, 200);
  eq("cizí group_id při založení 400", (await newRecipe(b, "Test D5: cizí skupina", { visibility: "group", group_id: String(rod.id) })).status, 400);
  eq("neplatné group_id 400", (await newRecipe(b, "Test D5: špatné id", { visibility: "group", group_id: "abc" })).status, 400);
  // Adam: Rodina + nová skupina; 'public' ze staré appky jde do výchozí (poslední použitá, jinak nejstarší)
  r = await api(adam, "POST", "/api/skupiny", { name: "T5 Adamova" });
  const adamova = Number(r.json?.id);
  r = await newRecipe(adam, "Test D5: APK před volbou", { visibility: "public" });
  eq("APK 'public' bez volby → T5 Rodina (nejstarší členství)", (await recipeRow(r.json?.id)).group_id, rod.id);
  r = await newRecipe(adam, "Test D5: do Adamovy", { visibility: "group", group_id: String(adamova) });
  eq("výslovná skupina → Adamova, last_group_id", [(await recipeRow(r.json?.id)).group_id, await lastGroup(adam.id)], [adamova, adamova]);
  const adamRecept = r.json?.id;
  r = await newRecipe(adam, "Test D5: APK po volbě", { visibility: "public" });
  eq("APK 'public' → poslední použitá (Adamova)", (await recipeRow(r.json?.id)).group_id, adamova);
  r = await newRecipe(adam, "Test D5: soukromý", {});
  eq("bez visibility soukromý", (await recipeRow(r.json?.id)).visibility, "private");
  // PATCH: přesun do jiné skupiny autora, cizí skupina 400, editor/člen nesmí
  r = await api(adam, "PATCH", `/api/recipes/${adamRecept}`, { visibility: "group", group_id: rod.id });
  eq("PATCH přesun Adamova → T5 Rodina", [r.status, (await recipeRow(adamRecept)).group_id], [200, rod.id]);
  eq("PATCH do skupiny, kde autor není, 400", (await api(adam, "PATCH", `/api/recipes/${adamRecept}`, { visibility: "group", group_id: chata })).status, 400);
  eq("PATCH stejná skupina nic nemění", (await api(adam, "PATCH", `/api/recipes/${adamRecept}`, { visibility: "group", group_id: rod.id })).status, 200);
  eq("Lenka (owner T5 Rodiny, ne autor) skupinu nepřesune 403", (await api(lenka, "PATCH", `/api/recipes/${adamRecept}`, { visibility: "group", group_id: adamova })).status, 403);
  pg = await page(await cookieLogin(adam), "/recepty/novy");
  check("formulář: víc skupin = výběr (radio) se Skupina T5 Adamova", pg.status === 200 && pg.text.includes('role="radiogroup"') && pg.text.includes("Skupina T5 Adamova"));
  pg = await page(await cookieLogin(mailUser), "/recepty/novy");
  check("formulář: jedna skupina = přepínač Jen já / T5 Chata", pg.status === 200 && !pg.text.includes('role="radiogroup"') && pg.text.includes("T5 Chata u lesa"));

  console.log("== Odchod: recepty → soukromé, editoři");
  // a: recept v Chatě, b editorem
  r = await newRecipe(a, "Test D5: recept a v Chatě", { visibility: "group", group_id: String(chata) });
  const aRecept = r.json?.id;
  eq("b editorem receptu a", (await api(a, "POST", `/api/recipes/${aRecept}/editors`, { user_id: b.id })).status < 300, true);
  // recept b v Koši ve skupině: po odchodu taky soukromý
  r = await newRecipe(b, "Test D5: b v Koši", { visibility: "group", group_id: String(chata) });
  const bKos = r.json?.id;
  await pool.query(`UPDATE recipes SET deleted_at = now() WHERE id = $1`, [bKos]);
  eq("odkaz na recept b", (await api(b, "POST", `/api/recipes/${bRecept}/share`)).status, 200);
  const zruseny = async (id: number) => n(pool, `SELECT count(*) n FROM recipe_shares WHERE recipe_id = $1 AND revoked_at IS NULL`, [id]);
  r = await api(b, "DELETE", `/api/skupiny/${chata}/clenove/${b.id}`);
  eq("po přechodu na soukromý je odkaz zrušený", await zruseny(bRecept), 0);
  eq("b odejde", [r.status, r.json?.stav], [200, "odesel"]);
  eq("recept b → private bez skupiny, zůstal b", await recipeRow(bRecept), { visibility: "private", group_id: null, user_id: b.id });
  eq("recept b v Koši → private bez skupiny", [(await recipeRow(bKos)).visibility, (await recipeRow(bKos)).group_id], ["private", null]);
  eq("a recept b už nevidí 404", (await api(a, "GET", `/api/recipes/${bRecept}`)).status, 404);
  eq("b recept a už nevidí (ani jako editor)", (await api(b, "GET", `/api/recipes/${aRecept}`)).status, 404);
  eq("editorství b zrušené", await n(pool, `SELECT count(*) n FROM recipe_editors WHERE user_id = $1`, [b.id]), 0);
  eq("last_group_id b vynulované", await lastGroup(b.id), null);
  eq("bývalý člen: skupina 404", (await api(b, "GET", `/api/skupiny/${chata}`)).status, 404);
  // odebrání správcem
  r = await api(a, "POST", `/api/skupiny/${chata}/pozvanky`, {});
  await api(b, "POST", `/api/pozvanky/${tokenZ(r.json?.odkaz)}/prijmout`);
  eq("správce c odebere b", (await api(c, "DELETE", `/api/skupiny/${chata}/clenove/${b.id}`)).status, 200);
  eq("odebraný není členem", await n(pool, `SELECT count(*) n FROM group_members WHERE group_id = $1 AND user_id = $2`, [chata, b.id]), 0);

  console.log("== Předání vlastnictví");
  r = await api(a, "DELETE", `/api/skupiny/${chata}/clenove/${a.id}`);
  eq("vlastník bez předání neodejde 409", [r.status, r.json?.code], [409, "owner"]);
  eq("a předá c", (await api(a, "PATCH", `/api/skupiny/${chata}/clenove/${c.id}`, { role: "owner" })).json?.role, "owner");
  eq("role po předání: a admin, c owner, jeden owner", await one(pool, `SELECT (SELECT role FROM group_members WHERE group_id = $1 AND user_id = $2) a, (SELECT role FROM group_members WHERE group_id = $1 AND user_id = $3) c, (SELECT count(*)::int FROM group_members WHERE group_id = $1 AND role = 'owner') n`, [chata, a.id, c.id]), { a: "admin", c: "owner", n: 1 });
  eq("bývalý vlastník nesmaže 403", (await api(a, "DELETE", `/api/skupiny/${chata}`)).status, 403);
  eq("bývalý vlastník nemění role 403", (await api(a, "PATCH", `/api/skupiny/${chata}/clenove/${lenka.id}`, { role: "admin" })).status, 403);

  console.log("== Cizí účet (IDOR)");
  const inv = await one<{ id: number }>(pool, `SELECT id FROM group_invites WHERE group_id = $1 AND revoked_at IS NULL ORDER BY id DESC LIMIT 1`, [chata]);
  for (const [m, url, body] of [
    ["GET", `/api/skupiny/${chata}`, undefined],
    ["GET", `/api/skupiny/${chata}/clenove`, undefined],
    ["GET", `/api/skupiny/${chata}/pozvanky`, undefined],
    ["POST", `/api/skupiny/${chata}/pozvanky`, {}],
    ["DELETE", `/api/skupiny/${chata}/pozvanky/${inv.id}`, undefined],
    ["PATCH", `/api/skupiny/${chata}`, { name: "T5 ukradená" }],
    ["DELETE", `/api/skupiny/${chata}`, undefined],
    ["DELETE", `/api/skupiny/${chata}/clenove/${a.id}`, undefined],
    ["PATCH", `/api/skupiny/${chata}/clenove/${cizi.id}`, { role: "owner" }],
    ["GET", `/api/skupiny/999999999`, undefined],
  ] as const) {
    eq(`cizí ${m} ${url.replace(String(chata), "<chata>")} → 404`, (await api(cizi, m, url, body)).status, 404);
  }
  // vlastník jiné skupiny nezruší pozvánku Chaty přes svou skupinu
  r = await api(cizi, "POST", "/api/skupiny", { name: "T5 Cizí" });
  const ciziG = Number(r.json?.id);
  eq("pozvánka Chaty přes cizí skupinu 404", (await api(cizi, "DELETE", `/api/skupiny/${ciziG}/pozvanky/${inv.id}`)).status, 404);
  eq("pozvánka Chaty dál platí", await n(pool, `SELECT count(*) n FROM group_invites WHERE id = $1 AND revoked_at IS NULL`, [inv.id]), 1);
  eq("člen cizí skupiny ve Chatě není", await n(pool, `SELECT count(*) n FROM group_members WHERE group_id = $1 AND user_id = $2`, [chata, cizi.id]), 0);
  eq("název Chaty beze změny", (await one<{ name: string }>(pool, `SELECT name FROM groups WHERE id = $1`, [chata])).name, "T5 Chata u lesa");
  const ck = await cookieLogin(cizi);
  eq("stránka /skupiny/<chata> pro cizího 404", (await page(ck, `/skupiny/${chata}`)).status, 404);
  check("cizí /skupiny neukáže Chatu", !(await page(ck, "/skupiny")).text.includes("T5 Chata"));
  eq("cizí recept do Chaty nedá 400", (await newRecipe(cizi, "Test D5: cizí do Chaty", { visibility: "group", group_id: String(chata) })).status, 400);

  console.log("== Poslední člen, smazání skupiny");
  r = await api(cizi, "DELETE", `/api/skupiny/${ciziG}/clenove/${cizi.id}`);
  eq("sám odejde = skupina smazána", [r.status, r.json?.stav], [200, "skupina-smazana"]);
  eq("skupina pryč", await n(pool, `SELECT count(*) n FROM groups WHERE id = $1`, [ciziG]), 0);
  // recept bez autora (O2) ve Chatě: po smazání ho dostane mazající vlastník
  const sirotek = await one<{ id: number }>(pool, `INSERT INTO recipes (title, ingredients, instructions, photo_key, user_id, visibility, group_id) VALUES ('Test D5: bez autora', '[]'::jsonb, 'x', $1, NULL, 'group', $2) RETURNING id`, [`${randomUUID()}.webp`, chata]);
  await pool.query(`UPDATE "user" SET last_group_id = $1 WHERE id = $2`, [chata, a.id]);
  eq("odkaz na recept a", (await api(a, "POST", `/api/recipes/${aRecept}/share`)).status, 200);
  r = await api(c, "DELETE", `/api/skupiny/${chata}`);
  eq("smazání skupiny zruší odkaz", await n(pool, `SELECT count(*) n FROM recipe_shares WHERE recipe_id = $1 AND revoked_at IS NULL`, [aRecept]), 0);
  eq("vlastník c smaže Chatu", [r.status, r.json?.ok], [200, true]);
  eq("recept a → private u autora", await recipeRow(aRecept), { visibility: "private", group_id: null, user_id: a.id });
  eq("recept bez autora → soukromý u mazajícího", await recipeRow(sirotek.id), { visibility: "private", group_id: null, user_id: c.id });
  eq("členové a pozvánky Chaty pryč", await one(pool, `SELECT (SELECT count(*)::int FROM group_members WHERE group_id = $1) m, (SELECT count(*)::int FROM group_invites WHERE group_id = $1) i`, [chata]), { m: 0, i: 0 });
  eq("last_group_id na smazanou skupinu vynulované", await lastGroup(a.id), null);
  eq("smazaná skupina 404", (await api(c, "GET", `/api/skupiny/${chata}`)).status, 404);

  console.log("== Limity");
  const limG = Number(((await api(lim, "GET", "/api/skupiny")).json?.skupiny as { id: number }[])[0]?.id);
  let ok = 0;
  for (let i = 0; i < 20; i++) if ((await api(lim, "POST", `/api/skupiny/${limG}/pozvanky`, {})).status === 201) ok++;
  eq("20 pozvánek za den projde", ok, 20);
  r = await api(lim, "POST", `/api/skupiny/${limG}/pozvanky`, {});
  eq("21. pozvánka 429", [r.status, r.json?.code], [429, "limit"]);
  const lim2 = await login(await createUser("limit2"));
  const g2 = Number((await api(lim2, "POST", "/api/skupiny", { name: "T5 limit e-mail" })).json?.id);
  ok = 0;
  for (let i = 0; i < 10; i++) if ((await api(lim2, "POST", `/api/skupiny/${g2}/pozvanky`, { email: `t_skd5_x${i}@example.test` })).status === 201) ok++;
  eq("10 e-mailových pozvánek projde", ok, 10);
  eq("11. e-mailová 429", (await api(lim2, "POST", `/api/skupiny/${g2}/pozvanky`, { email: "t_skd5_y@example.test" })).status, 429);
  eq("odkaz bez e-mailu dál jde", (await api(lim2, "POST", `/api/skupiny/${g2}/pozvanky`, {})).status, 201);
  ok = 0;
  for (let i = 0; i < 10; i++) if ((await api(lim, "POST", `/api/pozvanky/${"y".repeat(43)}/prijmout`)).status === 404) ok++;
  eq("10 pokusů o přijetí (neplatné) 404", ok, 10);
  eq("11. pokus o přijetí za hodinu 429", (await api(lim, "POST", `/api/pozvanky/${"y".repeat(43)}/prijmout`)).status, 429);

  console.log("== Stránky");
  const ca = await cookieLogin(a);
  pg = await page(ca, "/skupiny");
  check("/skupiny 200 s Novou skupinou", pg.status === 200 && pg.text.includes("Nová skupina"));
  pg = await page(ca, "/ucet");
  check("/ucet vede do nastavení", pg.status === 307 && pg.headers.get("location")?.endsWith("/nastaveni") === true);
  pg = await page(ca, "/nastaveni/sdileni");
  check("Nastavení má odkaz na Skupiny", pg.status === 200 && pg.text.includes('href="/skupiny"') && pg.text.includes("Moje skupiny a pozvánky"));
  r = await api(lenka, "GET", "/api/skupiny");
  const tRod = (r.json?.skupiny as { id: number }[]).find((g) => g.id === rod.id);
  check("Lenka je dál vlastníkem T5 Rodiny", Boolean(tRod));
  pg = await page(await cookieLogin(lenka), `/skupiny/${rod.id}`);
  check("/skupiny/<id> pro vlastníka: členové, pozvat, předání", pg.status === 200 && pg.text.includes("Pozvat do skupiny") && /Členové \((<!-- -->)?2(<!-- -->)?\)/.test(pg.text));
  r = await api(lenka, "POST", `/api/skupiny/${rod.id}/pozvanky`, {});
  const tokRod = tokenZ(r.json?.odkaz);
  pg = await page(await cookieLogin(b), `/pozvanka/${tokRod}`);
  check("pozvánka přihlášeného: Přidat se ke skupině", pg.status === 200 && pg.text.includes("Přidat se ke skupině") && pg.text.includes("T5 Rodina"));
  pg = await page(null, `/login?navrat=${encodeURIComponent(`/pozvanka/${tokRod}`)}`);
  eq("/login s návratem: no-referrer", [pg.status, pg.headers.get("referrer-policy")], [200, "no-referrer"]);
  pg = await page(ca, `/login?navrat=${encodeURIComponent(`/pozvanka/${tokRod}`)}`);
  eq("přihlášený /login?navrat → pozvánka", [pg.status, pg.headers.get("location")?.endsWith(`/pozvanka/${tokRod}`)], [307, true]);
  pg = await page(ca, `/login?navrat=${encodeURIComponent("//zly.example/x")}`);
  check("návrat jinam se ignoruje", pg.status === 307 && Boolean(pg.headers.get("location")?.endsWith("/recepty")), String(pg.headers.get("location")));
  eq("bezpecnyNavrat", [bezpecnyNavrat(`/pozvanka/${tokRod}`), bezpecnyNavrat("/recepty"), bezpecnyNavrat("https://x/pozvanka/" + tokRod), bezpecnyNavrat("/pozvanka/../admin")], [`/pozvanka/${tokRod}`, null, null, null]);
  eq("/pozvanka/<neplatný> 200 bez přihlášení", (await page(null, `/pozvanka/${"z".repeat(43)}`)).status, 200);
  eq("/pozvanka/a/b dál chce přihlášení", (await page(null, `/pozvanka/a/b`)).status, 307);
  eq("nic nepřijato náhledy", await n(pool, `SELECT uses n FROM group_invites WHERE token_hash = $1`, [sha(tokRod)]), 0);

  console.log("== Smazání účtu: předání vlastnictví (6.1 krok 1)");
  const majitel = await login(await createUser("majitel"));
  const gP = Number((await api(majitel, "POST", "/api/skupiny", { name: "T5 Předání" })).json?.id);
  r = await api(majitel, "POST", `/api/skupiny/${gP}/pozvanky`, { maxUses: 2 });
  const tokP = tokenZ(r.json?.odkaz);
  await api(a, "POST", `/api/pozvanky/${tokP}/prijmout`);
  await api(c, "POST", `/api/pozvanky/${tokP}/prijmout`);
  await api(majitel, "PATCH", `/api/skupiny/${gP}/clenove/${c.id}`, { role: "admin" });
  const gSam = Number((await api(majitel, "POST", "/api/skupiny", { name: "T5 Sám" })).json?.id);
  await deleteAccountWithRecipes(majitel.id);
  eq("skupina předaná nejstaršímu správci (c)", (await one<{ r: string }>(pool, `SELECT role r FROM group_members WHERE group_id = $1 AND user_id = $2`, [gP, c.id])).r, "owner");
  eq("skupina, kde byl sám, smazaná", await n(pool, `SELECT count(*) n FROM groups WHERE id = $1`, [gSam]), 0);

  console.log("== Rodina (stav jako produkce) po D5");
  eq("Lenka dál vidí 164", await countTag(lenka), RODINA_RECEPTU);
  eq("Adam dál vidí 164", await countTag(adam), RODINA_RECEPTU);
  eq("T5 Rodina: Lenka owner, Adam admin", (await pool.query(`SELECT user_id, role FROM group_members WHERE group_id = $1 ORDER BY role DESC`, [rod.id])).rows.map((x) => [x.user_id === lenka.id ? "lenka" : x.user_id === adam.id ? "adam" : "?", x.role]), [["lenka", "owner"], ["adam", "admin"]]);
}

// ───────────────────────── 3) Rodina (legacy) ─────────────────────────

async function testRodina() {
  console.log("== Rodina (legacy_family) v testovací DB");
  const fam = await one<{ id: number; owner: string; m: number; r: number }>(
    pool,
    `SELECT g.id, (SELECT user_id FROM group_members WHERE group_id = g.id AND role = 'owner') owner,
            (SELECT count(*)::int FROM group_members WHERE group_id = g.id) m,
            (SELECT count(*)::int FROM recipes WHERE group_id = g.id) r
     FROM groups g WHERE legacy_family`
  );
  if (!fam) return check("Rodina existuje", false);
  const err = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      return "prošlo";
    } catch (e) {
      return e instanceof SkupinaChyba ? `${e.status} ${e.code}` : String(e);
    }
  };
  eq("Rodinu nejde smazat", await err(() => deleteGroup(fam.id, fam.owner)), "409 rodina");
  if (fam.m === 1) eq("poslední člen Rodinu neopustí", await err(() => leaveOrRemove(fam.id, fam.owner, fam.owner)), "409 rodina");
  eq("Rodina beze změny (členové, recepty)", await one(pool, `SELECT (SELECT count(*)::int FROM group_members WHERE group_id = $1) m, (SELECT count(*)::int FROM recipes WHERE group_id = $1) r`, [fam.id]), { m: fam.m, r: fam.r });
}

async function main() {
  try {
    await testMigrace();
    await testRodina();
    await testApi();
  } finally {
    try {
      await cleanup();
    } catch (e) {
      console.error("Úklid selhal:", e);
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
