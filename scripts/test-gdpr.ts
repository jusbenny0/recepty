/**
 * D6 GDPR (docs/PRODUKCE.md kap. 6): export dat, smazání vlastního účtu, veřejné stránky /soukromi a /podminky.
 * Proti testovací DB a běžícímu `next dev` (scripts/test-server.sh start; adresa TEST_BASE_URL z .env.test).
 *   node --env-file=.env.test --import tsx scripts/test-gdpr.ts
 * Předpoklad: na testovací DB proběhla migrate-appka (sloupce D6).
 *
 * 1) Migrace D6 v transakci s ROLLBACK: bez sloupců → přidá je, 2. běh nic, data receptů a účtů beze změny.
 * 2) Export (účty t_gdpr_*): ZIP otevře nezávislý čtečka (python zipfile), obsahuje můj účet, moje recepty (i v Koši), verze,
 *    lístečky, oblíbené, vaření, skupiny a moje fotky; neobsahuje cizí soukromý recept, cizí účet (jméno, id), text cizího receptu,
 *    hash hesla ani tokeny relací. Cizí účet parametrem nic nezíská. Druhý export do 10 min = 429. Bez přihlášení 401.
 * 3) Smazání: vlastník skupiny s dalším členem nesmaže (409, nic se nezmění); špatné heslo 403; cizí heslo / id v těle nic nesmaže;
 *    po předání vlastnictví smazání podle O2 (náhled = skutečnost): soukromé recepty, Koš a skupina, kde byl sám, pryč i s fotkami
 *    a uploads; skupinový recept zůstane skupině s author_name a druhý člen ho vidí se jménem; relace pryč (bearer 401, cookie → /login),
 *    přihlášení selže, cookie se maže. /api/auth/delete-user nejde. Poslední admin aplikace nesmaže sám sebe (náhled).
 * 4) Stránky: /soukromi a /podminky bez přihlášení 200, odkazy na ně na /login, věta o právech k fotce ve formuláři receptu.
 */
import "./test-guard";
import { randomUUID, randomBytes } from "crypto";
import { execFileSync } from "child_process";
import fs from "fs/promises";
import { mkdirSync, rmSync, writeFileSync } from "fs";
import os from "os";
import path from "path";
import type { PoolClient } from "pg";
import sharp from "sharp";
import { hashPassword } from "@better-auth/utils/password";
import { pool } from "../src/db";
import { migrateAppka } from "../src/scripts/migrate-appka";
import { nahledSmazaniUctu } from "../src/lib/ucet-smazani";
import { deletePhotoFile, UPLOAD_DIR, THUMB_DIR } from "../src/lib/photos";

const BASE = process.env.TEST_BASE_URL || `http://localhost:${process.env.TEST_PORT || 3011}`;
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(BASE)) {
  console.error(`ODMÍTNUTO: TEST_BASE_URL musí být lokální (${BASE}).`);
  process.exit(2);
}
const PFX = "t_gdpr_";
const RUN = randomBytes(4).toString("hex");
const M = (s: string) => `GDPR${RUN}_${s}`; // jedinečné značky do textů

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
const exists = async (p: string) => fs.access(p).then(() => true, () => false);

// ───────────────────────── 1) migrace D6 ─────────────────────────

async function testMigrace() {
  console.log("== Migrace D6 (v transakci, na konci ROLLBACK)");
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const md5 = async () =>
      one<{ r: string; u: string }>(
        c,
        `SELECT (SELECT md5(coalesce(string_agg(concat_ws('|', id, title, user_id, visibility, group_id, updated_at, deleted_at), ',' ORDER BY id), '')) FROM recipes) r,
                (SELECT md5(coalesce(string_agg(concat_ws('|', id, name, email, updated_at), ',' ORDER BY id), '')) FROM "user") u`
      );
    await c.query(`ALTER TABLE recipes DROP COLUMN IF EXISTS author_name`);
    await c.query(`ALTER TABLE "user" DROP COLUMN IF EXISTS terms_accepted_at`);
    const pred = await md5();
    const s1 = await migrateAppka(c);
    eq("1. běh přidá oba sloupce", s1.d6, { authorNamePridan: true, termsAcceptedAtPridan: true });
    const s2 = await migrateAppka(c);
    eq("2. běh nic", s2.d6, { authorNamePridan: false, termsAcceptedAtPridan: false });
    eq("recepty a účty beze změny", await md5(), pred);
    eq(
      "typy sloupců",
      (
        await c.query(
          `SELECT table_name || '.' || column_name || ':' || data_type AS x FROM information_schema.columns
           WHERE table_schema = current_schema() AND ((table_name = 'recipes' AND column_name = 'author_name') OR (table_name = 'user' AND column_name = 'terms_accepted_at'))
           ORDER BY 1`
        )
      ).rows.map((r) => r.x),
      ["recipes.author_name:text", "user.terms_accepted_at:timestamp with time zone"]
    );
  } finally {
    await c.query("ROLLBACK").catch(() => {});
    c.release();
  }
  eq(
    "sloupce D6 v testovací DB (migrate-appka proběhla)",
    await n(pool, `SELECT count(*) n FROM information_schema.columns WHERE table_schema = current_schema() AND column_name IN ('author_name', 'terms_accepted_at')`),
    2
  );
}

// ───────────────────────── účty a API ─────────────────────────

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
  buf?: Buffer;
}

async function createUser(suffix: string, isAdmin = false): Promise<Omit<U, "token">> {
  const id = randomUUID();
  const username = `${PFX}${suffix}_${RUN}`;
  const password = `t-${randomBytes(9).toString("base64url")}`;
  await pool.query(
    `INSERT INTO "user" (id, name, email, email_verified, username, display_username, is_admin, must_change_password)
     VALUES ($1, $2, $3, true, $2, $4, $5, false)`,
    [id, username, `${username}@recepty.local`, `${suffix} ${RUN}`, isAdmin]
  );
  await pool.query(
    `INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at)
     VALUES ($1, $2, 'credential', $2, $3, now(), now())`,
    [randomUUID(), id, await hashPassword(password)]
  );
  return { id, username, password };
}
async function signIn(u: Omit<U, "token">) {
  return fetch(`${BASE}/api/auth/sign-in/username`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE },
    body: JSON.stringify({ username: u.username, password: u.password }),
  });
}
async function login(u: Omit<U, "token">): Promise<U> {
  const res = await signIn(u);
  const token = res.headers.get("set-auth-token");
  if (!token) throw new Error(`Přihlášení ${u.username} selhalo (${res.status}).`);
  return { ...u, token };
}
async function cookieLogin(u: Omit<U, "token">): Promise<string> {
  const res = await signIn(u);
  const cookies = res.headers.getSetCookie().map((c) => c.split(";")[0]);
  if (cookies.length === 0) throw new Error(`Přihlášení (cookie) ${u.username} selhalo (${res.status}).`);
  return cookies.join("; ");
}

async function call(
  auth: { bearer?: string; cookie?: string } | null,
  method: string,
  url: string,
  body?: unknown,
  binary = false
): Promise<Resp> {
  const headers: Record<string, string> = {};
  if (auth?.bearer) headers.Authorization = `Bearer ${auth.bearer}`;
  if (auth?.cookie) {
    headers.Cookie = auth.cookie;
    headers.Origin = BASE;
  }
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${url}`, { method, headers, body: payload, redirect: "manual" });
  if (binary) {
    const buf = Buffer.from(await res.arrayBuffer());
    return { status: res.status, json: null, text: "", headers: res.headers, buf };
  }
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text, headers: res.headers };
}
const api = (u: U | null, method: string, url: string, body?: unknown) => call(u ? { bearer: u.token } : null, method, url, body);

async function obrazek(barva: string): Promise<Blob> {
  const png = await sharp({ create: { width: 64, height: 48, channels: 3, background: barva } }).png().toBuffer();
  return new Blob([new Uint8Array(png)], { type: "image/png" });
}
async function newRecipe(u: U, title: string, fields: Record<string, string>, foto?: string): Promise<{ id: number; photo_key: string }> {
  const fd = new FormData();
  fd.append("title", title);
  fd.append("instructions", fields.instructions ?? "Uvařit.");
  fd.append("ingredients", "1 ks cibule");
  for (const [k, v] of Object.entries(fields)) if (k !== "instructions") fd.append(k, v);
  if (foto) fd.append("photo", await obrazek(foto), "foto.png");
  const r = await api(u, "POST", "/api/recipes", fd);
  if (r.status !== 201 && r.status !== 200) throw new Error(`Recept ${title}: ${r.status} ${r.text.slice(0, 200)}`);
  const id = Number((r.json as { id?: number })?.id);
  const row = await one<{ photo_key: string }>(pool, `SELECT photo_key FROM recipes WHERE id = $1`, [id]);
  return { id, photo_key: row.photo_key };
}

/** ZIP přečte nezávislý čtečka (Python zipfile): test integrity, názvy, data.json a celý obsah jako text pro hledání značek. */
function precistZip(buf: Buffer): { ok: boolean; names: string[]; data: Record<string, unknown>; vse: string } {
  const dir = path.join(os.tmpdir(), `gdpr-${RUN}`);
  const file = path.join(dir, "export.zip");
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, buf);
  const py = [
    "import zipfile, json, sys",
    "z = zipfile.ZipFile(sys.argv[1])",
    "bad = z.testzip()",
    "names = z.namelist()",
    "data = json.loads(z.read('data.json').decode('utf-8'))",
    "vse = '\\n'.join(z.read(n).decode('latin-1') for n in names)",
    "print(json.dumps({'ok': bad is None, 'names': names, 'data': data, 'vse': vse}))",
  ].join("\n");
  try {
    return JSON.parse(execFileSync("python3", ["-I", "-c", py, file], { maxBuffer: 64 * 1024 * 1024 }).toString("utf8"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function cleanup() {
  const ids = (await pool.query<{ id: string }>(`SELECT id FROM "user" WHERE username LIKE $1`, [`${PFX}%`])).rows.map((r) => r.id);
  const recs = await pool.query<{ photo_key: string | null }>(
    `DELETE FROM recipes WHERE user_id = ANY($1::text[]) OR title LIKE 'GDPR%' RETURNING photo_key`,
    [ids]
  );
  for (const r of recs.rows) if (r.photo_key) await deletePhotoFile(r.photo_key).catch(() => {});
  if (ids.length > 0) {
    await pool.query(
      `DELETE FROM groups WHERE NOT legacy_family AND (created_by = ANY($1::text[]) OR id IN (SELECT group_id FROM group_members WHERE user_id = ANY($1::text[])))`,
      [ids]
    );
    await pool.query(`DELETE FROM "user" WHERE id = ANY($1::text[])`, [ids]);
  }
  await pool.query(`DELETE FROM groups WHERE name LIKE 'GDPR %' AND NOT legacy_family`);
}

// ───────────────────────── 2) a 3) přes API ─────────────────────────

async function testApi() {
  await cleanup();
  const aBase = await createUser("anna");
  const a = await login(aBase);
  const b = await login(await createUser("bara"));
  const c = await login(await createUser("cyril"));

  console.log("== Příprava: skupina Anny s Barou, recepty, oblíbené, vaření");
  const g = Number((await api(a, "POST", "/api/skupiny", { name: `GDPR Kuchyně ${RUN}` })).json?.id);
  const odkaz = String((await api(a, "POST", `/api/skupiny/${g}/pozvanky`, {})).json?.odkaz ?? "");
  const tok = odkaz.split("/pozvanka/")[1] ?? "";
  eq("Bára přijme pozvánku", (await api(b, "POST", `/api/pozvanky/${tok}/prijmout`)).status, 200);
  const solo = Number((await api(a, "POST", "/api/skupiny", { name: `GDPR Sama ${RUN}` })).json?.id);

  const aPriv = await newRecipe(a, M("A_PRIV"), { visibility: "private", instructions: M("A_PRIV_POSTUP") }, "#aa3322");
  const aGroup = await newRecipe(a, M("A_GROUP"), { visibility: "group", group_id: String(g) }, "#3322aa");
  const aKos = await newRecipe(a, M("A_KOS"), { visibility: "private" }, "#22aa33");
  const aSolo = await newRecipe(a, M("A_SOLO"), { visibility: "group", group_id: String(solo) });
  const aGroupKos = await newRecipe(a, M("A_GROUP_KOS"), { visibility: "group", group_id: String(g) });
  eq("recept do Koše", (await api(a, "DELETE", `/api/recipes/${aKos.id}`)).status, 200);
  eq("skupinový recept do Koše", (await api(a, "DELETE", `/api/recipes/${aGroupKos.id}`)).status, 200);
  const bPriv = await newRecipe(b, M("B_PRIV"), { visibility: "private", instructions: M("B_PRIV_POSTUP") }, "#888888");
  const bGroup = await newRecipe(b, M("B_GROUP"), { visibility: "group", group_id: String(g), instructions: M("B_GROUP_POSTUP") });
  eq("recepty založené ve správných skupinách", (await pool.query(`SELECT visibility, group_id FROM recipes WHERE id = ANY($1::int[]) ORDER BY id`, [[aGroup.id, aSolo.id]])).rows.map((r) => [r.visibility, r.group_id]), [["group", g], ["group", solo]]);
  await api(a, "POST", `/api/recipes/${bGroup.id}/favorite`, { is_favorite: true });
  await api(a, "POST", `/api/recipes/${bGroup.id}/decision`, { decision: "cook" });
  await api(b, "POST", `/api/recipes/${aGroup.id}/favorite`, { is_favorite: true });
  await api(a, "POST", `/api/recipes/${aPriv.id}/notes`, { text: M("A_LISTECEK"), color: "yellow" });
  eq("Anna má oblíbený a uvařený recept Báry", await n(pool, `SELECT (SELECT count(*) FROM user_favorites WHERE user_id = $1) + (SELECT count(*) FROM recipe_decisions WHERE user_id = $1) n`, [a.id]), 2);

  console.log("== Export");
  eq("bez přihlášení 401", (await call(null, "GET", "/api/ucet/export")).status, 401);
  const ex = await call({ bearer: a.token }, "GET", `/api/ucet/export?userId=${b.id}`, undefined, true);
  eq("Anna: 200", ex.status, 200);
  eq("Content-Type zip", ex.headers.get("content-type"), "application/zip");
  check("Content-Disposition attachment", /^attachment; filename="receptar-moje-data-\d{4}-\d{2}-\d{2}\.zip"$/.test(ex.headers.get("content-disposition") ?? ""));
  eq("Cache-Control no-store", ex.headers.get("cache-control"), "no-store");
  const z = precistZip(ex.buf!);
  check("ZIP je v pořádku (python zipfile testzip)", z.ok);
  const d = z.data as {
    ucet: { id: string; uzivatelske_jmeno: string; email: unknown };
    recepty: { nazev: string; fotka: string | null; v_kosi_od: string | null; postup: string; listecky: { text: string }[] }[];
    oblibene: { recept_id: number; nazev_receptu: string | null }[];
    vareni: { recept_id: number; zaznam: string }[];
    skupiny: { nazev: string; role: string }[];
    prihlaseni_zarizeni: unknown[];
  };
  eq("účet je Annin (parametr userId se ignoruje)", d.ucet.id, a.id);
  eq("vymyšlený @recepty.local e-mail se neexportuje", d.ucet.email, null);
  eq("moje recepty (i Koš a skupinové)", d.recepty.map((r) => r.nazev).sort(), [M("A_GROUP"), M("A_GROUP_KOS"), M("A_KOS"), M("A_PRIV"), M("A_SOLO")].sort());
  check("recept v Koši má v_kosi_od", Boolean(d.recepty.find((r) => r.nazev === M("A_KOS"))?.v_kosi_od));
  eq("lísteček u soukromého receptu", d.recepty.find((r) => r.nazev === M("A_PRIV"))?.listecky.map((l) => l.text), [M("A_LISTECEK")]);
  eq("oblíbené: id a název receptu Báry (vidím ho)", d.oblibene.map((f) => [f.recept_id, f.nazev_receptu]), [[bGroup.id, M("B_GROUP")]]);
  eq("vaření", d.vareni.map((v) => [v.recept_id, v.zaznam]), [[bGroup.id, "cook"]]);
  eq("skupiny s rolí", d.skupiny.map((s) => [s.nazev, s.role]).sort(), [[`GDPR Kuchyně ${RUN}`, "owner"], [`GDPR Sama ${RUN}`, "owner"]]);
  check("přihlášená zařízení jsou v exportu", d.prihlaseni_zarizeni.length >= 1);
  const fotkyA = [aPriv.photo_key, aGroup.photo_key, aKos.photo_key].map((k) => `fotky/${k}`);
  check("fotky mých receptů v ZIPu", fotkyA.every((f) => z.names.includes(f)), z.names.join(", "));
  check("zástupná fotka v ZIPu není", !z.names.includes(`fotky/${aSolo.photo_key}`));
  check("fotka Báry v ZIPu není", !z.names.some((x) => x.includes(bPriv.photo_key)));
  check("cizí soukromý recept v exportu není", !z.vse.includes(M("B_PRIV")));
  check("postup cizího receptu v exportu není", !z.vse.includes(M("B_GROUP_POSTUP")));
  check("cizí účet (jméno, id) v exportu není", !z.vse.includes(b.username) && !z.vse.includes(b.id) && !z.vse.includes(`bara ${RUN}`));
  const hash = (await one<{ password: string }>(pool, `SELECT password FROM account WHERE user_id = $1`, [a.id])).password;
  const tokeny = (await pool.query<{ token: string }>(`SELECT token FROM session WHERE user_id = $1`, [a.id])).rows.map((r) => r.token);
  check("hash hesla v exportu není", !z.vse.includes(hash) && !z.vse.includes(hash.split(":")[0]));
  check("tokeny relací v exportu nejsou", tokeny.every((t) => !z.vse.includes(t)) && !z.vse.includes(a.token));
  eq("druhý export do 10 minut 429", (await call({ bearer: a.token }, "GET", "/api/ucet/export")).status, 429);

  const exC = await call({ bearer: c.token }, "GET", `/api/ucet/export?userId=${a.id}&user_id=${a.id}`, undefined, true);
  const zc = precistZip(exC.buf!);
  eq("cizí účet s id Anny v adrese dostane jen svůj účet", (zc.data as { ucet: { id: string } }).ucet.id, c.id);
  check("… a nic z Anny", !zc.vse.includes(M("A_")) && !zc.vse.includes(a.id) && !zc.vse.includes(aBase.username));

  console.log("== Smazání: vlastník skupiny s dalším členem");
  eq("bez přihlášení GET 401", (await call(null, "GET", "/api/ucet/smazat")).status, 401);
  eq("bez přihlášení POST 401", (await call(null, "POST", "/api/ucet/smazat", { heslo: "x" })).status, 401);
  const nahled1 = (await api(a, "GET", "/api/ucet/smazat")).json as { skupinyKPredani: { id: number }[]; stats: unknown };
  eq("náhled: brání skupina Kuchyně, počty nejsou", [nahled1.skupinyKPredani.map((s) => s.id), nahled1.stats], [[g], null]);
  const stav = async () =>
    one(
      pool,
      `SELECT (SELECT count(*)::int FROM "user" WHERE id = $1) u, (SELECT count(*)::int FROM recipes WHERE user_id = $1) r,
              (SELECT md5(string_agg(concat_ws('|', id, user_id, visibility, group_id, deleted_at, author_name), ',' ORDER BY id)) FROM recipes WHERE user_id = $1 OR group_id = $2) rm,
              (SELECT md5(string_agg(concat_ws('|', group_id, user_id, role), ',' ORDER BY group_id, user_id)) FROM group_members WHERE user_id = $1 OR group_id = $2) gm,
              (SELECT count(*)::int FROM session WHERE user_id = $1) s, (SELECT count(*)::int FROM group_members WHERE user_id = $1) m,
              (SELECT count(*)::int FROM groups WHERE id = $2) g`,
      [a.id, solo]
    );
  const pred = await stav();
  const r409 = await api(a, "POST", "/api/ucet/smazat", { heslo: a.password });
  eq("smazání se správným heslem → 409 vlastnik_skupiny", [r409.status, r409.json?.code], [409, "vlastnik_skupiny"]);
  eq("nic se nezměnilo", await stav(), pred);

  console.log("== Cizí účet nesmaže jiný účet");
  const rc = await api(c, "POST", "/api/ucet/smazat", { heslo: a.password, userId: a.id, user_id: a.id });
  eq("Cyril s heslem a id Anny → 403 spatne_heslo", [rc.status, rc.json?.code], [403, "spatne_heslo"]);
  eq("Anna i Cyril dál existují", await n(pool, `SELECT count(*) n FROM "user" WHERE id = ANY($1::text[])`, [[a.id, c.id]]), 2);
  const ba = await call({ cookie: await cookieLogin(b) }, "POST", "/api/auth/delete-user", { password: b.password });
  check(`Better Auth /delete-user je vypnutý (${ba.status})`, ba.status !== 200);
  eq("Bára dál existuje", await n(pool, `SELECT count(*) n FROM "user" WHERE id = $1`, [b.id]), 1);

  console.log("== Předání vlastnictví a smazání podle O2");
  eq("Anna předá Kuchyni Báře", (await api(a, "PATCH", `/api/skupiny/${g}/clenove/${b.id}`, { role: "owner" })).status, 200);
  const predNahledem = await stav();
  const nahled2 = (await api(a, "GET", "/api/ucet/smazat")).json as { skupinyKPredani: unknown[]; posledniAdmin: boolean; stats: Record<string, number> };
  eq("náhled po předání", nahled2, {
    skupinyKPredani: [],
    posledniAdmin: false,
    stats: { smazanoReceptu: 4, ponechanoSkupine: 1, smazanoSkupin: 1, predanoSkupin: 0 },
  });
  eq("náhled nic nezměnil (ROLLBACK; recepty, členství, skupina)", await stav(), predNahledem);

  const cookieA = await cookieLogin(aBase);
  const spatne = await call({ cookie: cookieA }, "POST", "/api/ucet/smazat", { heslo: "spatne-heslo-123" });
  eq("špatné heslo → 403", [spatne.status, spatne.json?.code], [403, "spatne_heslo"]);
  eq("bez hesla → 400", (await call({ cookie: cookieA }, "POST", "/api/ucet/smazat", {})).status, 400);
  eq("po špatném hesle nic smazáno", (await stav()).u, 1);

  const soubory = async (key: string) => (await exists(path.join(UPLOAD_DIR, key))) || (await exists(path.join(THUMB_DIR, key)));
  check("fotky soukromých receptů před smazáním na disku", (await soubory(aPriv.photo_key)) && (await soubory(aKos.photo_key)));
  const del = await call({ cookie: cookieA }, "POST", "/api/ucet/smazat", { heslo: aBase.password });
  eq("smazání → 200 a počty jako v náhledu", [del.status, del.json?.smazanoReceptu, del.json?.ponechanoSkupine, del.json?.smazanoSkupin], [200, 4, 1, 1]);
  const smazaneCookie = del.headers.getSetCookie().filter((x) => /better-auth\.session_token=;/.test(x) && /Max-Age=0/i.test(x));
  check("odpověď maže cookie relace", smazaneCookie.length >= 1, del.headers.getSetCookie().join(" | "));

  eq("účet Anny neexistuje", await n(pool, `SELECT count(*) n FROM "user" WHERE id = $1`, [a.id]), 0);
  eq("relace Anny zrušené", await n(pool, `SELECT count(*) n FROM session WHERE user_id = $1`, [a.id]), 0);
  eq("bearer Anny → 401", (await api(a, "GET", "/api/recipes")).status, 401);
  const ucetCookie = await call({ cookie: cookieA }, "GET", "/ucet");
  check(`cookie Anny → /ucet přesměruje na přihlášení (${ucetCookie.status})`, ucetCookie.status === 307 && /\/login/.test(ucetCookie.headers.get("location") ?? ""));
  const prihlaseni = await signIn(aBase);
  check(`přihlášení Anny selže (${prihlaseni.status})`, prihlaseni.status === 401 && !prihlaseni.headers.get("set-auth-token"));
  eq("soukromé recepty, Koš (i skupinový) a recept ze skupiny „Sama“ smazané", await n(pool, `SELECT count(*) n FROM recipes WHERE id = ANY($1::int[])`, [[aPriv.id, aKos.id, aSolo.id, aGroupKos.id]]), 0);
  eq("skupina „Sama“ smazaná", await n(pool, `SELECT count(*) n FROM groups WHERE id = $1`, [solo]), 0);
  check("soubory fotek smazaných receptů pryč", !(await soubory(aPriv.photo_key)) && !(await soubory(aKos.photo_key)) && !(await soubory(aSolo.photo_key)));
  eq("řádky uploads smazaných fotek pryč", await n(pool, `SELECT count(*) n FROM uploads WHERE key = ANY($1::text[])`, [[aPriv.photo_key, aKos.photo_key, aSolo.photo_key]]), 0);
  const zustal = await one<{ user_id: string | null; author_name: string | null; group_id: number; visibility: string }>(
    pool,
    `SELECT user_id, author_name, group_id, visibility FROM recipes WHERE id = $1`,
    [aGroup.id]
  );
  eq("skupinový recept zůstal skupině bez autora se snímkem jména", zustal, { user_id: null, author_name: `anna ${RUN}`, group_id: g, visibility: "group" });
  check("fotka skupinového receptu zůstala", await soubory(aGroup.photo_key));
  eq("uploads skupinové fotky zůstal (bez vlastníka)", await n(pool, `SELECT count(*) n FROM uploads WHERE key = $1 AND user_id IS NULL`, [aGroup.photo_key]), 1);
  const seznamB = (await api(b, "GET", `/api/recipes`)).json as unknown as { id: number; owner_name: string | null }[];
  eq("Bára recept vidí se jménem Anny", seznamB.find((r) => r.id === aGroup.id)?.owner_name, `anna ${RUN}`);
  const detail = await call({ cookie: await cookieLogin(b) }, "GET", `/recepty/${aGroup.id}`);
  check("detail receptu ukazuje „Autorka: <jméno>“", detail.status === 200 && detail.text.includes(`Autorka: anna ${RUN}`));
  eq("oblíbené a vaření Anny pryč, Bářino oblíbené u receptu zůstalo", [
    await n(pool, `SELECT count(*) n FROM recipe_decisions WHERE recipe_id = $1`, [bGroup.id]),
    await n(pool, `SELECT count(*) n FROM user_favorites WHERE recipe_id = $1`, [aGroup.id]),
  ], [0, 1]);
  eq("recepty Báry beze změny", await n(pool, `SELECT count(*) n FROM recipes WHERE id = ANY($1::int[]) AND user_id = $2`, [[bPriv.id, bGroup.id], b.id]), 2);
  eq("Bára vlastní Kuchyni a je v ní sama", (await pool.query(`SELECT user_id, role FROM group_members WHERE group_id = $1`, [g])).rows.map((r) => [r.user_id === b.id, r.role]), [[true, "owner"]]);

  console.log("== Poslední admin aplikace");
  const admini = (await pool.query<{ id: string }>(`SELECT id FROM "user" WHERE is_admin`)).rows;
  if (admini.length === 1) {
    const nh = await nahledSmazaniUctu(admini[0].id);
    eq("jediný admin: náhled posledniAdmin, bez počtů", [nh.posledniAdmin, nh.stats], [true, null]);
  } else {
    check(`(přeskočeno: v testovací DB je ${admini.length} adminů)`, true);
  }
  const adm2 = await createUser("admin2", true);
  const nh2 = await nahledSmazaniUctu(adm2.id);
  eq("další admin: posledniAdmin false", nh2.posledniAdmin, false);
}

// ───────────────────────── 4) stránky ─────────────────────────

async function testStranky() {
  console.log("== Stránky /soukromi a /podminky");
  for (const [url, nadpis] of [["/soukromi", "Ochrana soukromí"], ["/podminky", "Podmínky používání"]] as const) {
    const r = await call(null, "GET", url);
    eq(`${url} bez přihlášení 200`, r.status, 200);
    check(`${url} má nadpis a kontakt`, r.text.includes(nadpis) && r.text.includes("adam@bmq.cz"));
  }
  const s = await call(null, "GET", "/soukromi");
  check("/soukromi: zálohy 7/4/6 a mizení do 6 měsíců", s.text.includes("7 denních, 4 týdenní a 6 měsíčních") && s.text.includes("6 měsíců"));
  check("/soukromi: admin vidí soukromé recepty (O3)", s.text.includes("Soukromé"));
  const p = await call(null, "GET", "/podminky");
  check("/podminky: odpovědnost za nahraný obsah a práva k fotkám", p.text.includes("máte práva") && p.text.includes("odpovídáte"));
  eq("/soukromi/x dál vyžaduje přihlášení", (await call(null, "GET", "/soukromi/x")).status, 307);
  const login = await call(null, "GET", "/login");
  check("přihlášení odkazuje na podmínky a soukromí", login.text.includes('href="/podminky"') && login.text.includes('href="/soukromi"'));
  const u = await createUser("formular");
  const ck = await cookieLogin(u);
  const novy = await call({ cookie: ck }, "GET", "/recepty/novy");
  check("formulář receptu: věta o právech k fotce", novy.text.includes("Nahráním potvrzujete, že k fotce máte práva."));
  const ucet = await call({ cookie: ck }, "GET", "/nastaveni/data");
  eq("Soukromí a data", ucet.status, 200);
  check("Soukromí a data: Stáhnout moje data, Smazat účet, odkazy", ["Stáhnout moje data", "Smazat účet", 'href="/podminky"', 'href="/soukromi"'].every((x) => ucet.text.includes(x)));
}

async function main() {
  try {
    await testMigrace();
    await testApi();
    await testStranky();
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
