/**
 * D7 registrace a ochrana (docs/PRODUKCE.md kap. 3.1, 5, 10 „D7“) proti testovací DB a běžícímu `next dev`.
 * Dva režimy podle toho, jak je server spuštěný (test-all.sh ho mezi nimi restartuje):
 *
 *   node --env-file=.env.test --import tsx scripts/test-registrace.ts vypnuto
 *     server bez REGISTRACE a bez klíčů Turnstile (= dnešní produkce): /registrace „není otevřená“, sign-up 4xx,
 *     na přihlášení žádný odkaz ani captcha ani po 7 chybách, zapomenuté heslo bez captchy; kontrola Origin
 *     u cookie požadavků (bearer bez Origin projde), délky textů a kvóty (recepty, fotky, variace, lístečky).
 *
 *   node --env-file=.env.test --import tsx scripts/test-registrace.ts zapnuto
 *     server s REGISTRACE=zapnuta, TURNSTILE_SITE_KEY / TURNSTILE_SECRET_KEY a TURNSTILE_SITEVERIFY_URL na náhradu,
 *     kterou tenhle skript sám spustí (port TEST_PORT + 500; token „dobry-token“ projde, cokoli jiného ne):
 *     registrace → e-mail (odkaz z logu serveru) → ověření → přihlášení; bez captchy / se špatnou 4xx; bez souhlasu 400;
 *     souhlas a jméno uložené; stejná odpověď na existující e-mail + e-mail „Účet už máte“; nový účet nevidí Rodinu
 *     ani cizí účty a založí si vlastní recept; po 5 chybách přihlášení chce captchu; zapomenuté heslo chce captchu.
 */
import "./test-guard";
import { execFileSync } from "child_process";
import { readFileSync } from "fs";
import { createServer } from "http";
import { randomBytes } from "crypto";
import { pool } from "../src/db";

const PORT = Number(process.env.TEST_PORT || 3011);
const BASE = process.env.TEST_BASE_URL || `http://localhost:${PORT}`;
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(BASE)) {
  console.error(`ODMÍTNUTO: TEST_BASE_URL musí být lokální (${BASE}).`);
  process.exit(2);
}
const REZIM = process.argv[2];
if (REZIM !== "vypnuto" && REZIM !== "zapnuto") {
  console.error("Použití: test-registrace.ts vypnuto|zapnuto");
  process.exit(2);
}
const LOG = `${process.env.TMPDIR || "/tmp"}/recepty-test-server-${PORT}.log`;
const STUB_PORT = PORT + 500;
const DOBRY = "dobry-token";
const SET = "registrace";
const RUN = randomBytes(4).toString("hex");
const DOMENA = "example.test";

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

const ip = () => `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`;
const one = async <T = Record<string, unknown>>(q: string, p: unknown[] = []) => (await pool.query(q, p)).rows[0] as T;

type Resp = { status: number; json: any; text: string; headers: Headers }; // eslint-disable-line @typescript-eslint/no-explicit-any
async function req(method: string, url: string, o: { body?: unknown; headers?: Record<string, string> } = {}): Promise<Resp> {
  const headers: Record<string, string> = { ...(o.headers ?? {}) };
  let payload: BodyInit | undefined;
  if (o.body instanceof FormData) payload = o.body;
  else if (o.body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(o.body);
  }
  const res = await fetch(`${BASE}${url}`, { method, headers, body: payload, redirect: "manual" });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text, headers: res.headers };
}
const cookieZ = (h: Headers) =>
  h
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

function fixture(...args: string[]): string {
  return execFileSync("node", ["--env-file=.env.test", "--import", "tsx", "scripts/test-fixtures.ts", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
}
interface FixUser {
  id: string;
  username: string;
  password: string;
}
interface Fix {
  users: Record<string, FixUser>;
  recipes: Record<string, { id: number }>;
}

async function prihlasJmenem(u: FixUser, adresaIp = ip()) {
  return req("POST", "/api/auth/sign-in/username", {
    body: { username: u.username, password: u.password },
    headers: { Origin: BASE, "CF-Connecting-IP": adresaIp },
  });
}
function form(fields: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  return f;
}
const recept = (extra: Record<string, string> = {}) =>
  form({ title: `D7 test ${RUN}`, instructions: "Uvařit.", ingredients: "1 ks vejce", visibility: "private", ...extra });

// ---------------------------------------------------------------------------------------------------------------
async function testVypnuto(fix: Fix) {
  console.log("== registrace vypnutá");
  const stranka = await req("GET", "/registrace");
  eq("/registrace status", stranka.status, 200);
  check("/registrace: „není otevřená“", stranka.text.includes("Registrace zatím není otevřená"));
  const email = `d7-${RUN}-vyp@${DOMENA}`;
  const su = await req("POST", "/api/auth/sign-up/email", {
    body: { name: "Test", email, password: "dlouhe-heslo-123", souhlas: true },
    headers: { Origin: BASE, "CF-Connecting-IP": ip() },
  });
  check(`sign-up odmítnut (${su.status})`, su.status >= 400 && su.status < 500);
  eq("účet nevznikl", Number((await one<{ n: string }>(`SELECT count(*) n FROM "user" WHERE email = $1`, [email])).n), 0);
  const login = await req("GET", "/login");
  check("přihlášení bez odkazu Založit účet", login.status === 200 && !login.text.includes("Založit účet"));
  check("přihlášení: „Účty zakládá správce“", login.text.includes("Účty zakládá správce"));

  console.log("== bez Turnstile: žádná captcha");
  const adr = ip();
  const statusy: number[] = [];
  for (let i = 0; i < 7; i++) {
    const r = await req("POST", "/api/auth/sign-in/username", {
      body: { username: `neexistuje_${RUN}`, password: "spatne-heslo" },
      headers: { Origin: BASE, "CF-Connecting-IP": adr },
    });
    statusy.push(r.status);
  }
  check(`7 chybných přihlášení: nikdy 403 captcha (${statusy.join(",")})`, !statusy.includes(403));
  const ok = await prihlasJmenem(fix.users.a, adr);
  eq("správné heslo ze stejné IP projde", ok.status, 200);
  const zh = await req("POST", "/api/zapomenute-heslo", { body: { identifikator: `nikdo_${RUN}` }, headers: { "CF-Connecting-IP": ip() } });
  eq("zapomenuté heslo bez captchy", zh.status, 200);

  console.log("== Origin u cookie požadavků (kap. 5.4)");
  const cookie = cookieZ(ok.headers);
  const token = ok.headers.get("set-auth-token") ?? "";
  const bezOrigin = await req("POST", "/api/recipes", { body: recept(), headers: { Cookie: cookie } });
  eq("cookie bez Origin → 403 ORIGIN", [bezOrigin.status, bezOrigin.json?.code], [403, "ORIGIN"]);
  const ciziOrigin = await req("POST", "/api/recipes", { body: recept(), headers: { Cookie: cookie, Origin: "https://zly.example" } });
  eq("cookie s cizím Origin → 403", ciziOrigin.status, 403);
  const sOrigin = await req("POST", "/api/recipes", { body: recept(), headers: { Cookie: cookie, Origin: BASE } });
  eq("cookie s vlastním Origin → 201", sOrigin.status, 201);
  const getBez = await req("GET", "/api/recipes?tag=tfix", { headers: { Cookie: cookie } });
  eq("GET bez Origin projde", getBez.status, 200);
  const bearer = await req("POST", "/api/recipes", { body: recept(), headers: { Authorization: `Bearer ${token}` } });
  eq("appka (bearer) bez Origin → 201", bearer.status, 201);

  console.log("== délky textů a kvóty (kap. 5.3)");
  const B = { Authorization: `Bearer ${token}` };
  const dlouhy = await req("POST", "/api/recipes", { body: recept({ instructions: "x".repeat(20_001) }), headers: B });
  eq("postup 20 001 znaků → 400", dlouhy.status, 400);
  const stitky = await req("POST", "/api/recipes", {
    body: recept({ tags: JSON.stringify(Array.from({ length: 21 }, (_, i) => `stitek${i}`)) }),
    headers: B,
  });
  eq("21 štítků → 400", stitky.status, 400);
  const surovin = await req("POST", "/api/recipes", {
    body: recept({ ingredients: Array.from({ length: 101 }, (_, i) => `${i + 1} g surovina${i}`).join("\n") }),
    headers: B,
  });
  eq("101 surovin → 400", surovin.status, 400);
  const patch = await req("PATCH", `/api/recipes/${sOrigin.json?.id}`, {
    body: { instructions: "y".repeat(20_001) },
    headers: B,
  });
  eq("PATCH postup 20 001 znaků → 400", patch.status, 400);

  const uid = fix.users.a.id;
  // kvóta receptů: doplnit účtu A recepty do 500
  const [{ n: maA }] = (await pool.query(`SELECT count(*)::int n FROM recipes WHERE user_id = $1`, [uid])).rows;
  await pool.query(
    `INSERT INTO recipes (title, ingredients, instructions, photo_key, user_id, visibility, photo_placeholder)
     SELECT 'D7 kvota ' || g, '[]'::jsonb, 'x', 'd7-kvota-' || g, $1, 'private', true FROM generate_series(1, $2) g`,
    [uid, 500 - maA]
  );
  const plno = await req("POST", "/api/recipes", { body: recept(), headers: B });
  eq("501. recept → 413 quota", [plno.status, plno.json?.code], [413, "quota"]);
  const kopie = await req("POST", `/api/recipes/${fix.recipes.svickova.id}/copy`, { headers: B });
  eq("kopie při plné kvótě → 413", kopie.status, 413);
  await pool.query(`DELETE FROM recipes WHERE user_id = $1 AND title LIKE 'D7 kvota %'`, [uid]);

  // kvóta fotek: podvržený záznam 200 MB
  await pool.query(
    `INSERT INTO uploads (key, user_id, bytes, placeholder) VALUES ($1, $2, $3, false)`,
    [`d7-${RUN}.webp`, uid, 200 * 1024 * 1024]
  );
  const sFotkou = recept();
  sFotkou.append("photo", new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: "image/jpeg" }), "f.jpg");
  const fotka = await req("POST", "/api/recipes", { body: sFotkou, headers: B });
  eq("fotka při plném místě → 413", [fotka.status, fotka.json?.code], [413, "quota"]);
  const varianta = await req("POST", `/api/recipes/${sOrigin.json?.id}/variations`, {
    body: form({ name: "Test", description: "Bez fotky" }), headers: B,
  });
  eq("variace bez fotky", varianta.status, 201);
  const cesta = `/api/recipes/${sOrigin.json?.id}/variations/${varianta.json?.id}`;
  eq("úprava fotky při plné kvótě", (await req("PATCH", cesta, { body: sFotkou, headers: B })).status, 413);
  eq("dlouhý popis variace", (await req("PATCH", cesta, { body: form({ description: "x".repeat(2001) }), headers: B })).status, 400);
  await req("DELETE", cesta, { headers: B });
  const bezFotky = await req("POST", "/api/recipes", { body: recept(), headers: B });
  eq("recept bez fotky dál projde", bezFotky.status, 201);
  await pool.query(`DELETE FROM uploads WHERE key = $1`, [`d7-${RUN}.webp`]);

  // variace a lístečky
  const rid = sOrigin.json?.id as number;
  await pool.query(
    `INSERT INTO recipe_variations (recipe_id, name, description, sort_order) SELECT $1, 'V' || g, 'popis', g FROM generate_series(1, 10) g`,
    [rid]
  );
  const v11 = await req("POST", `/api/recipes/${rid}/variations`, { body: form({ name: "11.", description: "x" }), headers: B });
  eq("11. variace → 413", v11.status, 413);
  await pool.query(
    `INSERT INTO sticky_notes (recipe_id, text, color, sort_order) SELECT $1, 'L' || g, 'yellow', g FROM generate_series(1, 20) g`,
    [rid]
  );
  const note = await one<{ id: number }>("SELECT id FROM sticky_notes WHERE recipe_id = $1 LIMIT 1", [rid]);
  eq("dlouhý lísteček", (await req("PATCH", `/api/recipes/${rid}/notes/${note.id}`, {
    body: { text: "x".repeat(2001) }, headers: B,
  })).status, 400);
  const l21 = await req("POST", `/api/recipes/${rid}/notes`, { body: { text: "21.", color: "yellow" }, headers: B });
  eq("21. lísteček → 413", l21.status, 413);
}

// ---------------------------------------------------------------------------------------------------------------
/**
 * Odkaz z e-mailu v logu serveru (bez RESEND_API_KEY mimo produkci). Log `next dev` se průběžně přepisuje
 * (ukazatel průběhu), pozice v souboru proto nesedí: hledá se podle id účtu v celém logu, nejnovější řádek.
 */
async function odkazZLogu(userId: string, sablona: string, kolikaty = 1): Promise<string | null> {
  for (let i = 0; i < 20; i++) {
    const radky = readFileSync(LOG, "utf8")
      .split(/[\r\n]+/)
      .filter((l) => l.includes(`[email] ${sablona} (účet ${userId},`) && l.includes("Odkaz: "));
    if (radky.length >= kolikaty) {
      const r = radky[radky.length - 1];
      return r.slice(r.indexOf("Odkaz: ") + 7).trim().split(/\s/)[0];
    }
    await new Promise((res) => setTimeout(res, 250));
  }
  return null;
}

async function testZapnuto(fix: Fix) {
  const stub = createServer((rq, rs) => {
    let data = "";
    rq.on("data", (c) => (data += c));
    rq.on("end", () => {
      let ok = false;
      try {
        ok = (JSON.parse(data) as { response?: string }).response === DOBRY;
      } catch {
        ok = false;
      }
      rs.writeHead(200, { "Content-Type": "application/json" });
      rs.end(JSON.stringify(ok ? { success: true, hostname: "localhost" } : { success: false, "error-codes": ["invalid-input-response"] }));
    });
  });
  await new Promise<void>((res) => stub.listen(STUB_PORT, "127.0.0.1", () => res()));
  try {
    console.log("== stránky");
    const stranka = await req("GET", "/registrace");
    check("/registrace: formulář", stranka.status === 200 && stranka.text.includes("Založit účet") && !stranka.text.includes("není otevřená"));
    check("/registrace: klíč Turnstile v stránce", stranka.text.includes("test-site-key"));
    const login = await req("GET", "/login");
    check("přihlášení: odkaz Založit účet", login.text.includes("/registrace"));

    console.log("== registrace");
    const email = `d7-${RUN}@${DOMENA}`;
    const heslo = `heslo-${RUN}-dlouhe`;
    const telo = { name: "Jana Testová", email, password: heslo, souhlas: true, callbackURL: "/overeno" };
    const H = (token?: string) => ({ Origin: BASE, "CF-Connecting-IP": ip(), ...(token ? { "x-captcha-response": token } : {}) });
    const bez = await req("POST", "/api/auth/sign-up/email", { body: telo, headers: H() });
    eq("bez captchy → 400", bez.status, 400);
    const spatna = await req("POST", "/api/auth/sign-up/email", { body: telo, headers: H("spatny") });
    eq("špatná captcha → 403", spatna.status, 403);
    const bezSouhlasu = await req("POST", "/api/auth/sign-up/email", { body: { ...telo, souhlas: false }, headers: H(DOBRY) });
    eq("bez souhlasu → 400 SOUHLAS_CHYBI", [bezSouhlasu.status, bezSouhlasu.json?.code], [400, "SOUHLAS_CHYBI"]);
    const dlouheJmeno = await req("POST", "/api/auth/sign-up/email", { body: { ...telo, name: "x".repeat(61) }, headers: H(DOBRY) });
    eq("jméno 61 znaků → 400", dlouheJmeno.status, 400);
    const kratke = await req("POST", "/api/auth/sign-up/email", { body: { ...telo, password: "1234567" }, headers: H(DOBRY) });
    eq("heslo 7 znaků → 400", kratke.status, 400);
    eq("zatím žádný účet", Number((await one<{ n: string }>(`SELECT count(*) n FROM "user" WHERE email = $1`, [email])).n), 0);

    const ok = await req("POST", "/api/auth/sign-up/email", { body: telo, headers: H(DOBRY) });
    eq("registrace → 200", ok.status, 200);
    const u = await one<{
      id: string;
      email_verified: boolean;
      terms: boolean;
      username: string | null;
      display_username: string | null;
      is_admin: boolean;
      must_change_password: boolean;
    }>(
      `SELECT id, email_verified, terms_accepted_at IS NOT NULL AS terms, username, display_username, is_admin, must_change_password
       FROM "user" WHERE email = $1`,
      [email]
    );
    check("účet vznikl", Boolean(u?.id));
    eq("stav účtu", [u?.email_verified, u?.terms, u?.username, u?.display_username, u?.is_admin, u?.must_change_password], [
      false,
      true,
      null,
      "Jana Testová",
      false,
      false,
    ]);
    const odkaz = u?.id ? await odkazZLogu(u.id, "overeni") : null;
    check("ověřovací e-mail v logu", Boolean(odkaz), odkaz ?? "");

    const predOverenim = await req("POST", "/api/auth/sign-in/email", { body: { email, password: heslo }, headers: H() });
    eq("přihlášení před ověřením → 403", predOverenim.status, 403);

    const znovu = await req("POST", "/api/auth/sign-up/email", { body: { ...telo, name: "Někdo jiný", password: "jine-heslo-123" }, headers: H(DOBRY) });
    eq("stejný e-mail znovu → stejná odpověď 200", znovu.status, 200);
    check("e-mail „Účet už máte“ v logu", Boolean(u?.id && (await odkazZLogu(u.id, "uzMateUcet"))));
    eq("pořád jeden účet", Number((await one<{ n: string }>(`SELECT count(*) n FROM "user" WHERE email = $1`, [email])).n), 1);

    if (odkaz) {
      const over = await fetch(odkaz.replace(/^https?:\/\/[^/]+/, BASE), { redirect: "manual" });
      check(`odkaz z e-mailu přesměruje na /overeno (${over.status})`, over.status >= 300 && over.status < 400 && (over.headers.get("location") ?? "").includes("/overeno"));
      eq("e-mail ověřený", (await one<{ v: boolean }>(`SELECT email_verified v FROM "user" WHERE email = $1`, [email])).v, true);
    }
    const prihlaseni = await req("POST", "/api/auth/sign-in/email", { body: { email, password: heslo }, headers: H() });
    eq("přihlášení e-mailem po ověření → 200", prihlaseni.status, 200);
    const token = prihlaseni.headers.get("set-auth-token") ?? "";
    const B = { Authorization: `Bearer ${token}` };

    console.log("== nový účet nevidí Rodinu ani cizí účty");
    const seznam = await req("GET", "/api/recipes?tag=tfix", { headers: B });
    const pocet = (seznam.json?.recipes ?? seznam.json ?? []).length;
    eq("seznam tfix prázdný", [seznam.status, pocet], [200, 0]);
    const rodina = await one<{ id: number }>(`SELECT id FROM recipes WHERE visibility = 'group' AND deleted_at IS NULL LIMIT 1`);
    if (rodina) eq("skupinový recept cizí skupiny → 404", (await req("GET", `/api/recipes/${rodina.id}`, { headers: B })).status, 404);
    eq("cizí recept sady → 404", (await req("GET", `/api/recipes/${fix.recipes.svickova.id}`, { headers: B })).status, 404);
    const users = await req("GET", "/api/users", { headers: B });
    const jine = ((users.json?.users ?? users.json ?? []) as { id: string }[]).filter((x) => x.id !== u?.id);
    eq("/api/users bez cizích účtů", [users.status, jine.length], [200, 0]);
    const vlastni = await req("POST", "/api/recipes", { body: recept({ visibility: "group" }), headers: B });
    eq("vlastní recept → 201", vlastni.status, 201);
    const muj = await one<{ visibility: string; group_id: number | null }>(`SELECT visibility, group_id FROM recipes WHERE id = $1`, [vlastni.json?.id]);
    eq("bez skupiny je soukromý", [muj?.visibility, muj?.group_id], ["private", null]);
    eq("vlastní recept vidí", (await req("GET", `/api/recipes/${vlastni.json?.id}`, { headers: B })).status, 200);

    console.log("== přihlášení: captcha až po 5 chybách");
    const adr = ip();
    const zkus = (pw: string, token?: string) =>
      req("POST", "/api/auth/sign-in/email", {
        body: { email, password: pw },
        headers: { Origin: BASE, "CF-Connecting-IP": adr, ...(token ? { "x-captcha-response": token } : {}) },
      });
    const prvni: number[] = [];
    for (let i = 0; i < 5; i++) prvni.push((await zkus("spatne-heslo")).status);
    // Účet už má jednu chybu odjinud (přihlášení před ověřením), úspěch z jiné IP ji nemaže.
    eq("4 chyby → 401, pátá už chce captchu", prvni, [401, 401, 401, 401, 403]);
    const sesty = await zkus(heslo);
    eq("6. pokus bez captchy → 403 CAPTCHA_REQUIRED", [sesty.status, sesty.json?.code], [403, "CAPTCHA_REQUIRED"]);
    eq("6. pokus se špatnou captchou → 403", (await zkus(heslo, "spatny")).status, 403);
    eq("6. pokus s captchou a správným heslem → 200", (await zkus(heslo, DOBRY)).status, 200);
    eq("po úspěchu z jiné IP bez captchy → 200", (await prihlasJmenem(fix.users.a)).status, 200);
    const jinaIp = await req("POST", "/api/auth/sign-in/email", { body: { email, password: heslo }, headers: { Origin: BASE, "CF-Connecting-IP": ip() } });
    eq("účet po úspěchu z jiné IP bez captchy → 200", jinaIp.status, 200);
    // Pole navíc captchu neobejde: rozhoduje údaj podle cesty.
    const sNavic = ip();
    const zkusNavic = (i: number) =>
      req("POST", "/api/auth/sign-in/email", {
        body: { email, password: "spatne-heslo", username: `nahodne${i}` },
        headers: { Origin: BASE, "CF-Connecting-IP": sNavic },
      });
    eq("první chyba z IP s polem navíc", (await zkusNavic(0)).status, 401);
    eq("účet s 5 a více chybami chce captchu i s polem navíc", (await zkusNavic(1)).json?.code, "CAPTCHA_REQUIRED");

    console.log("== zapomenuté heslo s Turnstile");
    eq("bez tokenu → 403", (await req("POST", "/api/zapomenute-heslo", { body: { identifikator: email }, headers: { "CF-Connecting-IP": ip() } })).status, 403);
    eq(
      "s tokenem → 200",
      (await req("POST", "/api/zapomenute-heslo", { body: { identifikator: email }, headers: { "CF-Connecting-IP": ip(), "x-captcha-response": DOBRY } })).status,
      200
    );
    const primo = await req("POST", "/api/auth/request-password-reset", { body: { email, redirectTo: "/reset-hesla" }, headers: H() });
    eq("přímé /request-password-reset bez captchy → 400", primo.status, 400);
  } finally {
    stub.close();
    await pool.query(`DELETE FROM recipes WHERE user_id IN (SELECT id FROM "user" WHERE email LIKE $1)`, [`d7-${RUN}%@${DOMENA}`]);
    await pool.query(`DELETE FROM "user" WHERE email LIKE $1`, [`d7-${RUN}%@${DOMENA}`]);
  }
}

async function main() {
  const fix = JSON.parse(fixture("setup", SET)) as Fix;
  try {
    if (REZIM === "vypnuto") await testVypnuto(fix);
    else await testZapnuto(fix);
  } finally {
    fixture("cleanup", SET);
    await pool.end();
  }
  console.log(`\n${pass} ok, ${fail} chyb`);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
