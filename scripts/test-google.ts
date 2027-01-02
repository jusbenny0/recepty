/**
 * Přihlášení přes Google a profilová fotka z Googlu proti testovací DB a `next dev`.
 * Spouští `scripts/test-google.sh` ve třech režimech:
 *   vypnuto  — bez GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET (nic se nemění)
 *   zavreno  — s klíči a náhradou Googlu, bez REGISTRACE=zapnuta (jen stávající účty)
 *   otevreno — s klíči, náhradou Googlu a REGISTRACE=zapnuta (nový účet, propojení, 2FA, odpojení, fotky, export, smazání)
 */
import "./test-guard";
import { generateKeyPairSync, randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import sharp from "sharp";
import { SignJWT } from "jose";
import { base32 } from "@better-auth/utils/base32";
import { createOTP } from "@better-auth/utils/otp";
import { hashPassword } from "@better-auth/utils/password";
import { pool } from "../src/db";
import { MAX_PHOTO_SIZE_BYTES } from "../src/lib/photos";
import { jePovolenaGoogleFotkaUrl } from "../src/lib/google";

const PORT = Number(process.env.TEST_PORT || 3011);
const BASE = process.env.TEST_BASE_URL || `http://localhost:${PORT}`;
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(BASE)) {
  console.error(`ODMÍTNUTO: TEST_BASE_URL musí být lokální (${BASE}).`);
  process.exit(2);
}
const REZIM = process.argv[2];
if (REZIM !== "vypnuto" && REZIM !== "zavreno" && REZIM !== "otevreno") {
  console.error("Použití: test-google.ts vypnuto|zavreno|otevreno");
  process.exit(2);
}
const STUB_PORT = PORT + 501;
const STUB_BASE = `http://127.0.0.1:${STUB_PORT}`;
const CLIENT_ID = "test-google-client-id";
const RUN = randomBytes(4).toString("hex");
const PFX = `t_google_${RUN}_`;

let pass = 0;
let fail = 0;
function check(name: string, ok: unknown, detail = "") {
  if (ok) {
    pass++;
    console.log(`  ok   ${name}`);
  } else {
    fail++;
    console.log(`  FAIL ${name}${detail ? ` · ${detail}` : ""}`);
  }
}
function eq(name: string, got: unknown, want: unknown) {
  check(`${name} (${JSON.stringify(got)})`, JSON.stringify(got) === JSON.stringify(want), `čekáno ${JSON.stringify(want)}`);
}

type Resp = { status: number; json: Record<string, unknown> | null; text: string; headers: Headers; buf?: Buffer };
async function req(
  method: string,
  url: string,
  o: { body?: unknown; headers?: Record<string, string>; binary?: boolean } = {}
): Promise<Resp> {
  const headers: Record<string, string> = { ...(o.headers ?? {}) };
  let payload: BodyInit | undefined;
  if (o.body instanceof FormData) payload = o.body;
  else if (o.body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(o.body);
  }
  const res = await fetch(`${BASE}${url}`, { method, headers, body: payload, redirect: "manual" });
  if (o.binary) {
    return { status: res.status, json: null, text: "", headers: res.headers, buf: Buffer.from(await res.arrayBuffer()) };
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

function parseCookies(setCookies: string[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const raw of setCookies) {
    const pair = raw.split(";")[0];
    const eqIdx = pair.indexOf("=");
    if (eqIdx <= 0) continue;
    const name = pair.slice(0, eqIdx);
    const val = pair.slice(eqIdx + 1);
    if (!val || /Max-Age=0/i.test(raw)) map.delete(name);
    else map.set(name, val);
  }
  return map;
}

function mergeCookies(existing: string, setCookies: string[]): string {
  const map = new Map<string, string>();
  for (const part of existing.split(";").map((s) => s.trim()).filter(Boolean)) {
    const idx = part.indexOf("=");
    if (idx > 0) map.set(part.slice(0, idx), part.slice(idx + 1));
  }
  for (const raw of setCookies) {
    const pair = raw.split(";")[0];
    const idx = pair.indexOf("=");
    if (idx <= 0) continue;
    const name = pair.slice(0, idx);
    const val = pair.slice(idx + 1);
    if (!val || /Max-Age=0/i.test(raw)) map.delete(name);
    else map.set(name, val);
  }
  return [...map.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

function hasSessionCookie(headers: Headers): boolean {
  return headers.getSetCookie().some((c) => /\.session_token=/.test(c) && !/\.session_token=;|Max-Age=0/i.test(c));
}

interface Persona {
  sub: string;
  email: string;
  email_verified: boolean;
  name: string;
  picture?: string;
}

async function startGoogleStub(personas: Map<string, Persona>) {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const publicJwk = { ...publicKey.export({ format: "jwk" }), kid: "test-key", alg: "RS256", use: "sig" };
  const makeIdToken = (p: Persona) =>
    new SignJWT({
      sub: p.sub,
      email: p.email,
      email_verified: p.email_verified,
      name: p.name,
      ...(p.picture ? { picture: p.picture } : {}),
    })
      .setProtectedHeader({ alg: "RS256", kid: "test-key" })
      .setIssuer("https://accounts.google.com")
      .setAudience(CLIENT_ID)
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);
  const pngOk = await sharp({ create: { width: 120, height: 120, channels: 3, background: "#9c3b22" } }).png().toBuffer();
  const seenTokensRequests: string[] = [];

  const server = createServer(async (rq, rs) => {
    const url = new URL(rq.url || "/", STUB_BASE);
    if (rq.method === "POST" && url.pathname === "/token") {
      const chunks: Buffer[] = [];
      for await (const chunk of rq) chunks.push(chunk as Buffer);
      const bodyStr = Buffer.concat(chunks).toString("utf8");
      seenTokensRequests.push(bodyStr);
      const params = new URLSearchParams(bodyStr);
      const code = params.get("code") ?? "";
      const p = personas.get(code);
      if (!p) {
        rs.writeHead(400, { "Content-Type": "application/json" });
        rs.end(JSON.stringify({ error: "invalid_grant" }));
        return;
      }
      const idToken = await makeIdToken(p);
      rs.writeHead(200, { "Content-Type": "application/json" });
      rs.end(
        JSON.stringify({
          access_token: `mock-access-${code}`,
          refresh_token: `mock-refresh-${code}`,
          token_type: "Bearer",
          expires_in: 3600,
          scope: "openid email profile",
          id_token: idToken,
        })
      );
      return;
    }
    if (rq.method === "GET" && url.pathname === "/certs") {
      rs.writeHead(200, { "Content-Type": "application/json" });
      rs.end(JSON.stringify({ keys: [publicJwk] }));
      return;
    }
    if (url.pathname === "/photo/ok.png") {
      rs.writeHead(200, { "Content-Type": "image/png" });
      rs.end(pngOk);
      return;
    }
    if (url.pathname === "/photo/404.png") {
      rs.writeHead(404);
      rs.end("Not found");
      return;
    }
    if (url.pathname === "/photo/redirect.png") {
      rs.writeHead(302, { Location: `${STUB_BASE}/photo/ok.png` });
      rs.end();
      return;
    }
    if (url.pathname === "/photo/bad.png") {
      rs.writeHead(200, { "Content-Type": "image/png" });
      rs.end("neplatny-obrazek");
      return;
    }
    if (url.pathname === "/photo/large.png") {
      rs.writeHead(200, { "Content-Type": "image/png", "Content-Length": String(MAX_PHOTO_SIZE_BYTES + 10) });
      rs.end(Buffer.alloc(1024));
      return;
    }
    rs.writeHead(404);
    rs.end();
  });

  await new Promise<void>((res) => server.listen(STUB_PORT, "127.0.0.1", () => res()));
  return { server, seenTokensRequests, makeIdToken };
}

async function oauthSignIn(
  code: string,
  opts: {
    callbackURL?: string;
    errorCallbackURL?: string;
    cookie?: string;
    requestSignUp?: boolean;
    souhlas?: boolean;
    currentPassword?: string;
  } = {}
) {
  const start = await req("POST", "/api/auth/sign-in/social", {
    body: {
      provider: "google",
      callbackURL: opts.callbackURL ?? "/recepty",
      errorCallbackURL: opts.errorCallbackURL ?? "/login",
      ...(opts.requestSignUp !== undefined ? { requestSignUp: opts.requestSignUp } : {}),
      ...(opts.souhlas !== undefined ? { souhlas: opts.souhlas } : {}),
      ...(opts.currentPassword !== undefined ? { currentPassword: opts.currentPassword } : {}),
    },
    headers: { Origin: BASE, ...(opts.cookie ? { Cookie: opts.cookie } : {}) },
  });
  const authUrl = new URL(String(start.json?.url ?? ""));
  const state = authUrl.searchParams.get("state") ?? "";
  let cookies = mergeCookies(opts.cookie ?? "", start.headers.getSetCookie());
  const cb = await req(
    "GET",
    `/api/auth/callback/google?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`,
    { headers: { Cookie: cookies } }
  );
  cookies = mergeCookies(cookies, cb.headers.getSetCookie());
  return { start, authUrl, cb, cookies };
}

async function oauthLink(code: string, userCookie: string, currentPassword?: string) {
  const start = await req("POST", "/api/auth/link-social", {
    body: {
      provider: "google",
      callbackURL: "/nastaveni/zabezpeceni?google=pripojeno",
      errorCallbackURL: "/nastaveni/zabezpeceni",
      ...(currentPassword !== undefined ? { currentPassword } : {}),
    },
    headers: { Origin: BASE, Cookie: userCookie },
  });
  const authUrl = new URL(String(start.json?.url ?? ""));
  const state = authUrl.searchParams.get("state") ?? "";
  let cookies = mergeCookies(userCookie, start.headers.getSetCookie());
  const cb = await req(
    "GET",
    `/api/auth/callback/google?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`,
    { headers: { Cookie: cookies } }
  );
  cookies = mergeCookies(cookies, cb.headers.getSetCookie());
  return { start, cb, cookies };
}

async function createLocalUser(suffix: string, email: string, emailVerified: boolean) {
  const id = randomUUID();
  const username = `${PFX}${suffix}`.toLowerCase();
  const password = `Pw-${randomBytes(8).toString("base64url")}`;
  await pool.query(
    `INSERT INTO "user" (id, name, email, email_verified, username, display_username, is_admin, must_change_password)
     VALUES ($1, $2, $3, $4, $5, $2, false, false)`,
    [id, `Uživatel ${suffix}`, email.toLowerCase(), emailVerified, username]
  );
  await pool.query(
    `INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at)
     VALUES ($1, $2, 'credential', $2, $3, now(), now())`,
    [randomUUID(), id, await hashPassword(password)]
  );
  return { id, username, password, email: email.toLowerCase() };
}

async function signInLocal(username: string, password: string) {
  const res = await req("POST", "/api/auth/sign-in/username", {
    body: { username, password },
    headers: { Origin: BASE },
  });
  return mergeCookies("", res.headers.getSetCookie());
}

async function cleanup() {
  const emailsLike = `${PFX}%`;
  await pool.query(`DELETE FROM recipes WHERE user_id IN (SELECT id FROM "user" WHERE email LIKE $1 OR username LIKE $1)`, [emailsLike]);
  await pool.query(`DELETE FROM verification WHERE value IN (SELECT id FROM "user" WHERE email LIKE $1 OR username LIKE $1)`, [emailsLike]);
  await pool.query(`DELETE FROM "user" WHERE email LIKE $1 OR username LIKE $1`, [emailsLike]);
}

// ---------------------------------------------------------------------------

async function testVypnuto() {
  console.log("== Google vypnutý (bez klíčů)");
  const login = await req("GET", "/login");
  check("/login bez tlačítka Google", login.status === 200 && !login.text.includes("Pokračovat přes Google"));
  const social = await req("POST", "/api/auth/sign-in/social", {
    body: { provider: "google", callbackURL: "/recepty" },
    headers: { Origin: BASE },
  });
  eq("sign-in/social bez klíčů → 404", social.status, 404);
  const vp = await req("POST", "/api/auth/verify-password", {
    body: { password: "x" },
    headers: { Origin: BASE },
  });
  eq("/api/auth/verify-password je vypnutý (404)", vp.status, 404);
  const u = await createLocalUser("vyp", `${PFX}vyp@example.test`, true);
  try {
    const ck = await signInLocal(u.username, u.password);
    const zab = await req("GET", "/nastaveni/zabezpeceni", { headers: { Cookie: ck } });
    check("/nastaveni/zabezpeceni bez sekce Google", zab.status === 200 && !zab.text.includes("Přihlášení přes Google"));
  } finally {
    await cleanup();
  }
}

async function testZavreno() {
  console.log("== Google zapnutý, registrace zavřená");
  const personas = new Map<string, Persona>();
  const stub = await startGoogleStub(personas);
  try {
    const login = await req("GET", "/login");
    check("/login má tlačítko Pokračovat přes Google", login.status === 200 && login.text.includes("Pokračovat přes Google"));
    const reg = await req("GET", "/registrace");
    check("/registrace zavřená nemá tlačítko Google", reg.status === 200 && reg.text.includes("Registrace zatím není otevřená") && !reg.text.includes("Pokračovat přes Google"));

    const novyEmail = `${PFX}novy_zav@example.test`;
    personas.set("novy", { sub: `sub-novy-${RUN}`, email: novyEmail, email_verified: true, name: "Nový Google", picture: `${STUB_BASE}/photo/ok.png` });
    const { start, authUrl, cb } = await oauthSignIn("novy");
    eq("sign-in/social vrací 200 + redirect URL", start.status, 200);
    eq("požadované scopes jsou jen openid email profile", authUrl.searchParams.get("scope"), "openid email profile");
    eq("návratová adresa je /api/auth/callback/google", authUrl.searchParams.get("redirect_uri"), `${BASE}/api/auth/callback/google`);
    eq("code_challenge_method je S256", authUrl.searchParams.get("code_challenge_method"), "S256");
    check("zavřená registrace odmítne nový účet", cb.status === 302 && (cb.headers.get("location") ?? "").includes("error=signup_disabled"), cb.headers.get("location") ?? "");
    check("žádná session cookie", !hasSessionCookie(cb.headers));
    const count = await pool.query<{ n: string }>(`SELECT count(*) AS n FROM "user" WHERE email = $1`, [novyEmail]);
    eq("nový účet nevznikl", Number(count.rows[0].n), 0);

    const exist = await createLocalUser("zav_ok", `${PFX}zav_ok@example.test`, true);
    personas.set("exist", { sub: `sub-exist-${RUN}`, email: exist.email, email_verified: true, name: "Existující Google" });
    const ok = await oauthSignIn("exist");
    check("stávající ověřený účet se při zavřené registraci přihlásí", ok.cb.status === 302 && ok.cb.headers.get("location") === "/recepty");
    check("session cookie vydána", hasSessionCookie(ok.cb.headers));
    const rec = await req("GET", "/api/recipes", { headers: { Cookie: ok.cookies } });
    eq("přihlášený účet čte API", rec.status, 200);
  } finally {
    stub.server.close();
    await cleanup();
  }
}

async function testOtevreno() {
  console.log("== Google zapnutý, registrace otevřená");
  const personas = new Map<string, Persona>();
  const stub = await startGoogleStub(personas);
  try {
    const reg = await req("GET", "/registrace");
    check("/registrace otevřená má tlačítko Pokračovat přes Google", reg.status === 200 && reg.text.includes("Pokračovat přes Google"));

    // 0. Nový účet z /login (bez souhlasu / requestSignUp) nesmí projít ani při otevřené registraci
    const emailZLog = `${PFX}zlog@example.test`;
    personas.set("zlog", { sub: `sub-zlog-${RUN}`, email: emailZLog, email_verified: true, name: "Z Loginu" });
    const rZLog = await oauthSignIn("zlog");
    check("0) nový účet z /login odmítnut (signup_disabled)", rZLog.cb.status === 302 && (rZLog.cb.headers.get("location") ?? "").includes("error=signup_disabled") && !hasSessionCookie(rZLog.cb.headers));
    eq("0) z /login účet nevznikl", Number((await pool.query(`SELECT count(*) AS n FROM "user" WHERE email = $1`, [emailZLog])).rows[0].n), 0);
    const loginErr = await req("GET", "/login?error=signup_disabled");
    check("0) /login?error=signup_disabled odkazuje na /registrace", loginErr.status === 200 && loginErr.text.includes('href="/registrace"'));

    const bezSouhlasu = await req("POST", "/api/auth/sign-in/social", {
      body: { provider: "google", callbackURL: "/recepty", requestSignUp: true },
      headers: { Origin: BASE },
    });
    eq("0) /sign-in/social s requestSignUp bez souhlasu → 400 SOUHLAS_CHYBI", [bezSouhlasu.status, bezSouhlasu.json?.code], [400, "SOUHLAS_CHYBI"]);

    // 1. Nový účet + stažení profilovky + žádné uložené tokeny + fungování bez username + export + odpojení posledního + smazání
    const email1 = `${PFX}novy1@example.test`;
    personas.set("novy1", {
      sub: `sub-novy1-${RUN}`,
      email: email1,
      email_verified: true,
      name: "Marie Nová@evil.cz",
      picture: `${STUB_BASE}/photo/ok.png`,
    });
    const r1 = await oauthSignIn("novy1", { requestSignUp: true, souhlas: true, errorCallbackURL: "/registrace" });
    check("1) nový účet přes Google přihlášen", r1.cb.status === 302 && r1.cb.headers.get("location") === "/recepty" && hasSessionCookie(r1.cb.headers));
    const u1 = (await pool.query<{ id: string; name: string; username: string | null; display_username: string | null; email_verified: boolean; terms: boolean }>(
      `SELECT id, name, username, display_username, email_verified, terms_accepted_at IS NOT NULL AS terms FROM "user" WHERE email = $1`,
      [email1]
    )).rows[0];
    check("nový účet v DB má display_username, terms, email_verified, username=null", Boolean(u1) && u1.username === null && Boolean(u1.display_username) && u1.email_verified && u1.terms && !u1.name.includes("@"));
    const acc1 = (await pool.query<{ id: string; access_token: string | null; refresh_token: string | null; id_token: string | null }>(
      `SELECT id, access_token, refresh_token, id_token FROM account WHERE user_id = $1 AND provider_id = 'google'`,
      [u1.id]
    )).rows[0];
    eq("tokeny Googlu nejsou uložené v DB", [acc1.access_token, acc1.refresh_token, acc1.id_token], [null, null, null]);
    const foto1 = await req("GET", "/api/nastaveni/fotka", { headers: { Cookie: r1.cookies }, binary: true });
    eq("profilová fotka z Googlu stažena jako WebP", [foto1.status, foto1.headers.get("content-type")], [200, "image/webp"]);
    const meta1 = await sharp(foto1.buf!).metadata();
    eq("fotka převedena přes processPhoto (webp bez EXIF)", [meta1.format, Boolean(meta1.exif)], ["webp", false]);

    // Aplikace bez username
    const fd = new FormData();
    fd.append("title", `Google recept ${RUN}`);
    fd.append("instructions", "Zamíchat a upéct.");
    fd.append("ingredients", "100 g mouka");
    fd.append("visibility", "private");
    const vytv = await req("POST", "/api/recipes", { body: fd, headers: { Cookie: r1.cookies, Origin: BASE } });
    eq("účet bez username založí recept", vytv.status, 201);
    const list = await req("GET", "/api/recipes", { headers: { Cookie: r1.cookies } });
    eq("GET /api/recipes funguje", list.status, 200);
    const detailPage = await req("GET", `/recepty/${vytv.json?.id}`, { headers: { Cookie: r1.cookies } });
    check("detail receptu bez username funguje", detailPage.status === 200 && detailPage.text.includes(u1.display_username!));
    const prof = await req("GET", "/nastaveni/profil", { headers: { Cookie: r1.cookies } });
    check("profil ukazuje přihlášení přes Google", prof.status === 200 && prof.text.includes("Přihlašujete se přes Google."));

    // Export obsahuje Google způsob přihlášení a profilovku, žádné tokeny
    const exp = await req("GET", "/api/ucet/export", { headers: { Cookie: r1.cookies }, binary: true });
    eq("export dat 200", exp.status, 200);
    const zipStr = execFileSync("python3", ["-I", "-c", "import io,zipfile,sys,json; z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())); print(json.dumps({'names':z.namelist(),'data':json.loads(z.read('data.json').decode())}))"], { input: exp.buf }).toString("utf8");
    const parsedZip = JSON.parse(zipStr) as { names: string[]; data: { zpusoby_prihlaseni?: { poskytovatel: string }[] } };
    check("export obsahuje zpusoby_prihlaseni s google a profil.webp", parsedZip.data.zpusoby_prihlaseni?.some((x) => x.poskytovatel === "google") && parsedZip.names.includes("fotky/profil.webp"));
    check("export neobsahuje mock tokeny", !exp.buf!.toString("latin1").includes("mock-access-novy1") && !exp.buf!.toString("latin1").includes("mock-refresh-novy1"));

    // Odpojení posledního způsobu přihlášení nejde
    const zab1 = await req("GET", "/nastaveni/zabezpeceni", { headers: { Cookie: r1.cookies } });
    check("Nastavení hlásí, že jediný způsob nejde odpojit", zab1.status === 200 && zab1.text.includes("jediný způsob přihlášení"));
    const unlinkFail = await req("POST", "/api/auth/unlink-account", {
      body: { accountId: acc1.id },
      headers: { Cookie: r1.cookies, Origin: BASE },
    });
    eq("API zamítne odpojení posledního způsobu (400)", unlinkFail.status, 400);

    // Nastavení hesla a následné odpojení Googlu
    const setPw = await req("POST", "/api/nastaveni/heslo", {
      body: { newPassword: "NoveHesloGoogle123" },
      headers: { Cookie: r1.cookies, Origin: BASE },
    });
    eq("nastavení hesla pro Google účet → 200", setPw.status, 200);
    const credAcc = (await pool.query<{ id: string }>(`SELECT id FROM account WHERE user_id = $1 AND provider_id = 'credential'`, [u1.id])).rows[0];
    const unlinkCred = await req("POST", "/api/auth/unlink-account", {
      body: { accountId: credAcc.id },
      headers: { Cookie: r1.cookies, Origin: BASE },
    });
    eq("nelze odpojit credential účet přes unlink-account", unlinkCred.status, 400);
    const unlinkOk = await req("POST", "/api/auth/unlink-account", {
      body: { accountId: acc1.id },
      headers: { Cookie: r1.cookies, Origin: BASE },
    });
    eq("po nastavení hesla lze Google odpojit", unlinkOk.status, 200);
    const zbyvaGoogle = await pool.query<{ n: string }>(`SELECT count(*) AS n FROM account WHERE user_id = $1 AND provider_id = 'google'`, [u1.id]);
    eq("Google account byl smazán", Number(zbyvaGoogle.rows[0].n), 0);

    // Smazání účtu bez hesla (nový Google-only účet)
    const emailDel = `${PFX}del@example.test`;
    personas.set("del", { sub: `sub-del-${RUN}`, email: emailDel, email_verified: true, name: "Ke Smazání" });
    const rDel = await oauthSignIn("del", { requestSignUp: true, souhlas: true, errorCallbackURL: "/registrace" });
    const delWrong = await req("POST", "/api/ucet/smazat", {
      body: { potvrzeni: "spatne" },
      headers: { Cookie: rDel.cookies, Origin: BASE },
    });
    eq("smazání účtu bez hesla bez potvrzení SMAZAT → 400", delWrong.status, 400);
    const delOk = await req("POST", "/api/ucet/smazat", {
      body: { potvrzeni: "SMAZAT" },
      headers: { Cookie: rDel.cookies, Origin: BASE },
    });
    eq("smazání Google-only účtu s SMAZAT → 200", delOk.status, 200);
    eq("smazaný Google účet v DB není", Number((await pool.query(`SELECT count(*) AS n FROM "user" WHERE email = $1`, [emailDel])).rows[0].n), 0);

    // 2. Odebraná fotka se znovu nestahuje + vlastní fotka se nepřepíše
    const existVlastni = await createLocalUser("vlastni", `${PFX}vlastni@example.test`, true);
    const vlastniCookie = await signInLocal(existVlastni.username, existVlastni.password);
    const customImg = await sharp({ create: { width: 100, height: 100, channels: 3, background: "#00ff00" } }).jpeg().toBuffer();
    const uploadRes = await req("POST", "/api/nastaveni/fotka", {
      headers: { Cookie: vlastniCookie, Origin: BASE, "Content-Type": "image/jpeg" },
      body: undefined,
    });
    void uploadRes;
    const up = await fetch(`${BASE}/api/nastaveni/fotka`, {
      method: "POST",
      headers: { Cookie: vlastniCookie, Origin: BASE, "Content-Type": "image/jpeg" },
      body: new Uint8Array(customImg),
    });
    eq("nahrání vlastní fotky → 200", up.status, 200);
    const predVerze = (await pool.query<{ photo_version: string }>(`SELECT photo_version FROM user_settings WHERE user_id = $1`, [existVlastni.id])).rows[0].photo_version;
    personas.set("vlastni_g", { sub: `sub-vlastni-${RUN}`, email: existVlastni.email, email_verified: true, name: "Vlastní", picture: `${STUB_BASE}/photo/ok.png` });
    const rVlastni = await oauthSignIn("vlastni_g");
    eq("přihlášení existujícího s vlastní fotkou projde", rVlastni.cb.status, 302);
    const poVerze = (await pool.query<{ photo_version: string }>(`SELECT photo_version FROM user_settings WHERE user_id = $1`, [existVlastni.id])).rows[0].photo_version;
    eq("vlastní fotka nebyla přepsána", poVerze, predVerze);

    // Odebrání fotky a další přihlášení přes Google
    const delFoto = await req("DELETE", "/api/nastaveni/fotka", { headers: { Cookie: rVlastni.cookies, Origin: BASE } });
    eq("odebrání fotky → 200", delFoto.status, 200);
    await oauthSignIn("vlastni_g");
    const poOdebrani = (await pool.query<{ has: boolean }>(`SELECT profile_photo IS NOT NULL AS has FROM user_settings WHERE user_id = $1`, [existVlastni.id])).rows[0];
    eq("odebraná fotka se znovu nestáhla", poOdebrani.has, false);

    // 3. Stávající NEOVĚŘENÝ účet se nepropojí + připojení až po přihlášení
    const neov = await createLocalUser("neov", `${PFX}neov@example.test`, false);
    personas.set("neov_g", { sub: `sub-neov-${RUN}`, email: neov.email, email_verified: true, name: "Neověřený" });
    const rNeov = await oauthSignIn("neov_g");
    check("stávající neověřený účet se nepřihlásí přes Google", rNeov.cb.status === 302 && (rNeov.cb.headers.get("location") ?? "").includes("error=account_not_linked"));
    check("bez session cookie", !hasSessionCookie(rNeov.cb.headers));
    eq("Google se nepropojil", Number((await pool.query(`SELECT count(*) AS n FROM account WHERE user_id = $1 AND provider_id = 'google'`, [neov.id])).rows[0].n), 0);
    const errPage = await req("GET", "/login?error=account_not_linked");
    check("hláška pro neověřený účet je česky a radí Nastavení", errPage.text.includes("není ověřená") && errPage.text.includes("Nastavení"));

    // Připojení Googlu v Nastavení i pro jiný e-mail (@recepty.local) po přihlášení
    const localAcc = await createLocalUser("local", `${PFX}local@recepty.local`, true);
    const localCk = await signInLocal(localAcc.username, localAcc.password);
    personas.set("link_local", { sub: `sub-link-local-${RUN}`, email: `${PFX}jiny@example.test`, email_verified: true, name: "Local Linked" });
    const linked = await oauthLink("link_local", localCk, localAcc.password);
    check("připojení Googlu po přihlášení v Nastavení funguje", linked.cb.status === 302 && (linked.cb.headers.get("location") ?? "").includes("google=pripojeno"));
    eq("Google připojen k lokálnímu účtu", Number((await pool.query(`SELECT count(*) AS n FROM account WHERE user_id = $1 AND provider_id = 'google'`, [localAcc.id])).rows[0].n), 1);

    // 3b. Připojení Googlu u účtu s heslem vyžaduje současné heslo na serveru (/link-social i /sign-in/social)
    const pwUser = await createLocalUser("pwlink", `${PFX}pwlink@example.test`, true);
    const pwCk = await signInLocal(pwUser.username, pwUser.password);
    const linkNoPw = await req("POST", "/api/auth/link-social", {
      body: { provider: "google", callbackURL: "/nastaveni/zabezpeceni" },
      headers: { Origin: BASE, Cookie: pwCk },
    });
    eq("3b) /link-social bez hesla → 400", linkNoPw.status, 400);
    const linkBadPw = await req("POST", "/api/auth/link-social", {
      body: { provider: "google", callbackURL: "/nastaveni/zabezpeceni", currentPassword: "SpatneHeslo123" },
      headers: { Origin: BASE, Cookie: pwCk },
    });
    eq("3b) /link-social se špatným heslem → 400", linkBadPw.status, 400);
    const socialNoPw = await req("POST", "/api/auth/sign-in/social", {
      body: { provider: "google", callbackURL: "/recepty" },
      headers: { Origin: BASE, Cookie: pwCk },
    });
    eq("3b) /sign-in/social s aktivní relací bez hesla → 400", socialNoPw.status, 400);
    const socialBadPw = await req("POST", "/api/auth/sign-in/social", {
      body: { provider: "google", callbackURL: "/recepty", currentPassword: "SpatneHeslo123" },
      headers: { Origin: BASE, Cookie: pwCk },
    });
    eq("3b) /sign-in/social s aktivní relací se špatným heslem → 400", socialBadPw.status, 400);

    // Připojení Googlu u účtu bez hesla (a bez Googlu) heslo nevyžaduje
    const bezHeslaJen = await createLocalUser("nopwonly", `${PFX}nopwonly@example.test`, true);
    const bezHeslaCk = await signInLocal(bezHeslaJen.username, bezHeslaJen.password);
    await pool.query(`DELETE FROM account WHERE user_id = $1 AND provider_id = 'credential'`, [bezHeslaJen.id]);
    const linkBezHesla = await req("POST", "/api/auth/link-social", {
      body: { provider: "google", callbackURL: "/nastaveni/zabezpeceni" },
      headers: { Origin: BASE, Cookie: bezHeslaCk },
    });
    eq("3b) /link-social u účtu bez hesla projde (200)", linkBezHesla.status, 200);

    // 3b-bis. Účet s již připojeným Googlem (hlavně bez hesla) nesmí připojit druhý Google žádnou cestou
    const bezHeslaEmail = `${PFX}nopwlink@example.test`;
    personas.set("nopw_u", { sub: `sub-nopw-${RUN}`, email: bezHeslaEmail, email_verified: true, name: "Bez Hesla" });
    const rNoPw = await oauthSignIn("nopw_u", { requestSignUp: true, souhlas: true, errorCallbackURL: "/registrace" });
    const druhyGoogleEmail = `${PFX}druhyg@example.test`;
    personas.set("druhy_g", { sub: `sub-druhy-${RUN}`, email: druhyGoogleEmail, email_verified: true, name: "Druhý Google" });
    const druhyIdToken = await stub.makeIdToken(personas.get("druhy_g")!);
    const g2Link = await req("POST", "/api/auth/link-social", {
      body: { provider: "google", callbackURL: "/nastaveni/zabezpeceni" },
      headers: { Origin: BASE, Cookie: rNoPw.cookies },
    });
    eq("3b) účet s Googlem: /link-social (redirect) odmítnut", g2Link.status, 409);
    const g2LinkId = await req("POST", "/api/auth/link-social", {
      body: { provider: "google", idToken: { token: druhyIdToken } },
      headers: { Origin: BASE, Cookie: rNoPw.cookies },
    });
    eq("3b) účet s Googlem: /link-social (idToken) odmítnut", g2LinkId.status, 409);
    const g2Sign = await req("POST", "/api/auth/sign-in/social", {
      body: { provider: "google", callbackURL: "/recepty" },
      headers: { Origin: BASE, Cookie: rNoPw.cookies },
    });
    eq("3b) účet s Googlem: /sign-in/social s relací (redirect) odmítnut", g2Sign.status, 409);
    const g2SignId = await req("POST", "/api/auth/sign-in/social", {
      body: { provider: "google", idToken: { token: druhyIdToken } },
      headers: { Origin: BASE, Cookie: rNoPw.cookies },
    });
    eq("3b) účet s Googlem: /sign-in/social s relací (idToken) odmítnut", g2SignId.status, 409);

    // 3b-ter. Dvě rozdělaná/souběžná připojení na účet s heslem: připojí se nejvýš jeden Google
    const raceUser = await createLocalUser("race", `${PFX}race@example.test`, true);
    const raceCk = await signInLocal(raceUser.username, raceUser.password);
    personas.set("race_g1", { sub: `sub-race1-${RUN}`, email: `${PFX}race1@example.test`, email_verified: true, name: "Race 1" });
    personas.set("race_g2", { sub: `sub-race2-${RUN}`, email: `${PFX}race2@example.test`, email_verified: true, name: "Race 2" });
    const raceStart1 = await req("POST", "/api/auth/link-social", {
      body: { provider: "google", callbackURL: "/nastaveni/zabezpeceni?google=pripojeno", errorCallbackURL: "/nastaveni/zabezpeceni", currentPassword: raceUser.password },
      headers: { Origin: BASE, Cookie: raceCk },
    });
    const raceCk1 = mergeCookies(raceCk, raceStart1.headers.getSetCookie());
    const raceStart2 = await req("POST", "/api/auth/link-social", {
      body: { provider: "google", callbackURL: "/nastaveni/zabezpeceni?google=pripojeno", errorCallbackURL: "/nastaveni/zabezpeceni", currentPassword: raceUser.password },
      headers: { Origin: BASE, Cookie: raceCk },
    });
    const raceCk2 = mergeCookies(raceCk, raceStart2.headers.getSetCookie());
    const raceStart3 = await req("POST", "/api/auth/link-social", {
      body: { provider: "google", callbackURL: "/nastaveni/zabezpeceni?google=pripojeno", errorCallbackURL: "/nastaveni/zabezpeceni", currentPassword: raceUser.password },
      headers: { Origin: BASE, Cookie: raceCk },
    });
    const raceCk3 = mergeCookies(raceCk, raceStart3.headers.getSetCookie());
    const raceState1 = new URL(String(raceStart1.json?.url ?? "")).searchParams.get("state") ?? "";
    const raceState2 = new URL(String(raceStart2.json?.url ?? "")).searchParams.get("state") ?? "";
    const raceState3 = new URL(String(raceStart3.json?.url ?? "")).searchParams.get("state") ?? "";
    const [raceCb1, raceCb2] = await Promise.all([
      req("GET", `/api/auth/callback/google?code=race_g1&state=${encodeURIComponent(raceState1)}`, { headers: { Cookie: raceCk1 } }),
      req("GET", `/api/auth/callback/google?code=race_g2&state=${encodeURIComponent(raceState2)}`, { headers: { Cookie: raceCk2 } }),
    ]);
    const raceCb3 = await req("GET", `/api/auth/callback/google?code=race_g2&state=${encodeURIComponent(raceState3)}`, { headers: { Cookie: raceCk3 } });
    const raceLocs = [raceCb1.headers.get("location") ?? "", raceCb2.headers.get("location") ?? ""];
    const raceCnt = Number((await pool.query<{ n: string }>(`SELECT count(*) AS n FROM account WHERE user_id = $1 AND provider_id = 'google'`, [raceUser.id])).rows[0].n);
    eq("3b) souběžná dvě připojení: v DB je přesně 1 Google", raceCnt, 1);
    check("3b) souběžná dvě připojení: jedno uspělo, druhé bylo odmítnuto", raceLocs.some((l) => l.includes("google=pripojeno")) && raceLocs.some((l) => l.includes("error=")), raceLocs.join(" | "));
    check("3b) dodatečně dokončené rozdělané připojení odmítnuto", (raceCb3.headers.get("location") ?? "").includes("error="), raceCb3.headers.get("location"));

    // 3b-quater. Omezení pokusů hesla při připojování Googlu (po 5 chybách 429)
    const limUser = await createLocalUser("limpw", `${PFX}limpw@example.test`, true);
    const limCk = await signInLocal(limUser.username, limUser.password);
    const limStatuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const rLim = await req("POST", "/api/auth/link-social", {
        body: { provider: "google", callbackURL: "/nastaveni/zabezpeceni", currentPassword: "SpatneHesloLimit" },
        headers: { Origin: BASE, Cookie: limCk },
      });
      limStatuses.push(rLim.status);
    }
    eq("3b) limit pokusů hesla při připojení (5× 400, 6. pokus 429)", limStatuses, [400, 400, 400, 400, 400, 429]);

    // 3b-quinquies. Unikátní index a bezpečná migrace při duplicitě
    const idxRow = await pool.query(`SELECT 1 FROM pg_indexes WHERE schemaname = current_schema() AND indexname = 'account_one_google_per_user'`);
    eq("3b) unikátní index account_one_google_per_user existuje", idxRow.rowCount, 1);
    const { migrateSettings } = await import("../src/scripts/migrate-appka");
    const dupUser = await createLocalUser("dupidx", `${PFX}dupidx@example.test`, true);
    const dupClient = await pool.connect();
    try {
      await dupClient.query("BEGIN");
      await dupClient.query(`DROP INDEX IF EXISTS account_one_google_per_user`);
      await dupClient.query(
        `INSERT INTO account (id, account_id, provider_id, user_id, created_at, updated_at) VALUES ($1, $2, 'google', $3, now(), now()), ($4, $5, 'google', $3, now(), now())`,
        [`${PFX}dup1`, `sub-dup1-${RUN}`, dupUser.id, `${PFX}dup2`, `sub-dup2-${RUN}`]
      );
      let migErr: unknown = null;
      try {
        await migrateSettings(dupClient);
        await migrateSettings(dupClient);
      } catch (e) {
        migErr = e;
      }
      eq("3b) migrace s duplicitou Googlu nespadne", migErr, null);
      const dupCnt = Number((await dupClient.query<{ n: string }>(`SELECT count(*) AS n FROM account WHERE user_id = $1 AND provider_id = 'google'`, [dupUser.id])).rows[0].n);
      eq("3b) migrace při duplicitě nesmaže žádný řádek", dupCnt, 2);
      await dupClient.query("ROLLBACK");
    } finally {
      dupClient.release();
    }

    // 3c. Reset hesla (správcem i e-mailem) odpojí připojený Google
    const { applyTemporaryPassword } = await import("../src/lib/password-reset");
    const resetAdminUser = await createLocalUser("rstadm", `${PFX}rstadm@example.test`, true);
    const resetAdminCk = await signInLocal(resetAdminUser.username, resetAdminUser.password);
    personas.set("rstadm_g", { sub: `sub-rstadm-${RUN}`, email: resetAdminUser.email, email_verified: true, name: "Reset Admin" });
    await oauthLink("rstadm_g", resetAdminCk, resetAdminUser.password);
    eq("3c) Google před resetem správcem připojen", Number((await pool.query(`SELECT count(*) AS n FROM account WHERE user_id = $1 AND provider_id = 'google'`, [resetAdminUser.id])).rows[0].n), 1);
    await applyTemporaryPassword(resetAdminUser.id, await hashPassword("DocasneHeslo123"));
    eq("3c) po resetu správcem je Google odpojen", Number((await pool.query(`SELECT count(*) AS n FROM account WHERE user_id = $1 AND provider_id = 'google'`, [resetAdminUser.id])).rows[0].n), 0);

    const resetMailUser = await createLocalUser("rstmail", `${PFX}rstmail@example.test`, true);
    const resetMailCk = await signInLocal(resetMailUser.username, resetMailUser.password);
    personas.set("rstmail_g", { sub: `sub-rstmail-${RUN}`, email: `${PFX}rstmail_g@example.test`, email_verified: true, name: "Reset Mail" });
    await oauthLink("rstmail_g", resetMailCk, resetMailUser.password);
    eq("3c) Google před resetem e-mailem připojen", Number((await pool.query(`SELECT count(*) AS n FROM account WHERE user_id = $1 AND provider_id = 'google'`, [resetMailUser.id])).rows[0].n), 1);
    await req("POST", "/api/auth/request-password-reset", {
      body: { email: resetMailUser.email, redirectTo: "/reset-hesla" },
      headers: { Origin: BASE },
    });
    const resetTokRow = (await pool.query<{ identifier: string }>(
      `SELECT identifier FROM verification WHERE value = $1 AND identifier LIKE 'reset-password:%' ORDER BY created_at DESC LIMIT 1`,
      [resetMailUser.id]
    )).rows[0];
    const resetTok = resetTokRow.identifier.slice("reset-password:".length);
    const resetResp = await req("POST", "/api/auth/reset-password", {
      body: { token: resetTok, newPassword: "NoveHesloPoResetu123" },
      headers: { Origin: BASE },
    });
    eq("3c) reset hesla e-mailem → 200", resetResp.status, 200);
    eq("3c) po resetu e-mailem je Google odpojen", Number((await pool.query(`SELECT count(*) AS n FROM account WHERE user_id = $1 AND provider_id = 'google'`, [resetMailUser.id])).rows[0].n), 0);
    const odpojenyLogin = await oauthSignIn("rstmail_g");
    check("3c) odpojený Google se po resetu e-mailem nepřihlásí (jiný e-mail)", odpojenyLogin.cb.status === 302 && !hasSessionCookie(odpojenyLogin.cb.headers));

    // 4. Google e-mail není ověřený (email_verified: false)
    const existOv = await createLocalUser("ov_gfalse", `${PFX}ov_gfalse@example.test`, true);
    personas.set("gfalse_exist", { sub: `sub-gfalse1-${RUN}`, email: existOv.email, email_verified: false, name: "Neověřeno u Googlu" });
    const rGfalse = await oauthSignIn("gfalse_exist");
    check("neověřený e-mail u Googlu nepropojí stávající účet", rGfalse.cb.status === 302 && (rGfalse.cb.headers.get("location") ?? "").includes("error=account_not_linked") && !hasSessionCookie(rGfalse.cb.headers));

    // 5. Dvoufázové přihlášení (2FA) nesmí jít přes Google obejít!
    const u2fa = await createLocalUser("2fa", `${PFX}2fa@example.test`, true);
    let ck2fa = await signInLocal(u2fa.username, u2fa.password);
    const en2fa = await req("POST", "/api/auth/two-factor/enable", {
      body: { password: u2fa.password, method: "totp" },
      headers: { Cookie: ck2fa, Origin: BASE },
    });
    const totpUri = String(en2fa.json?.totpURI ?? "");
    const secret = base32.decode(new URL(totpUri).searchParams.get("secret")!);
    const otp = createOTP(secret);
    const verSetup = await req("POST", "/api/auth/two-factor/verify-totp", {
      body: { code: await otp.totp() },
      headers: { Cookie: ck2fa, Origin: BASE },
    });
    ck2fa = mergeCookies(ck2fa, verSetup.headers.getSetCookie());
    void ck2fa;
    const predRelaci = Number((await pool.query<{ n: string }>(`SELECT count(*) AS n FROM session WHERE user_id = $1`, [u2fa.id])).rows[0].n);
    personas.set("g2fa", { sub: `sub-2fa-${RUN}`, email: u2fa.email, email_verified: true, name: "Uživatel 2FA" });
    const r2fa = await oauthSignIn("g2fa");
    check("2FA účet: callback přesměruje na /login?dvoufazove=1", r2fa.cb.status === 302 && (r2fa.cb.headers.get("location") ?? "").includes("/login?dvoufazove=1"), r2fa.cb.headers.get("location") ?? "");
    check("2FA účet: callback nevydá platnou session cookie", !hasSessionCookie(r2fa.cb.headers));
    check("2FA účet: callback nevydá set-auth-token", !r2fa.cb.headers.get("set-auth-token"));
    const poRelaci = Number((await pool.query<{ n: string }>(`SELECT count(*) AS n FROM session WHERE user_id = $1`, [u2fa.id])).rows[0].n);
    eq("2FA účet: nevznikla žádná relace v DB", poRelaci, predRelaci);
    eq("2FA účet: /api/recipes bez kódu vrací 401", (await req("GET", "/api/recipes", { headers: { Cookie: r2fa.cookies } })).status, 401);
    const login2fa = await req("GET", "/login?dvoufazove=1", { headers: { Cookie: r2fa.cookies } });
    check("2FA stránka zobrazí formulář pro kód", login2fa.status === 200 && login2fa.text.includes("Dvoufázové přihlášení"));
    const spatnyKod = await req("POST", "/api/auth/two-factor/verify-totp", {
      body: { code: "000000" },
      headers: { Cookie: r2fa.cookies, Origin: BASE },
    });
    eq("2FA účet: chybný kód → 401", spatnyKod.status, 401);
    const spravnyKod = await req("POST", "/api/auth/two-factor/verify-totp", {
      body: { code: await otp.totp(), trustDevice: true },
      headers: { Cookie: r2fa.cookies, Origin: BASE },
    });
    eq("2FA účet: správný kód → 200", spravnyKod.status, 200);
    const plnaCookie = mergeCookies(r2fa.cookies, spravnyKod.headers.getSetCookie());
    check("2FA účet: po kódu platná session cookie", hasSessionCookie(spravnyKod.headers));
    eq("2FA účet: po kódu /api/recipes vrací 200", (await req("GET", "/api/recipes", { headers: { Cookie: plnaCookie } })).status, 200);
    // Důvěryhodné zařízení při druhém Google přihlášení
    const trustCookieOnly = [...parseCookies(spravnyKod.headers.getSetCookie()).entries()]
      .filter(([k]) => k.includes("trust_device"))
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
    const r2faTrusted = await oauthSignIn("g2fa", { cookie: trustCookieOnly });
    check("2FA účet: důvěryhodné zařízení přes Google projde rovnou", r2faTrusted.cb.status === 302 && r2faTrusted.cb.headers.get("location") === "/recepty" && hasSessionCookie(r2faTrusted.cb.headers));

    // 5b. Přihlášení přes platný ID token (/sign-in/social s idToken) u účtu s 2FA
    const predIdTokRelaci = Number((await pool.query<{ n: string }>(`SELECT count(*) AS n FROM session WHERE user_id = $1`, [u2fa.id])).rows[0].n);
    const validIdToken = await stub.makeIdToken(personas.get("g2fa")!);
    const rIdTok = await req("POST", "/api/auth/sign-in/social", {
      body: { provider: "google", idToken: { token: validIdToken } },
      headers: { Origin: BASE },
    });
    eq("5b) ID token + 2FA → 200 s twoFactorRedirect", [rIdTok.status, rIdTok.json?.twoFactorRedirect], [200, true]);
    check("5b) ID token + 2FA: bez tokenu, bez uživatele, bez session cookie i bez set-auth-token", !rIdTok.json?.token && !rIdTok.json?.user && !hasSessionCookie(rIdTok.headers) && !rIdTok.headers.get("set-auth-token"));
    const poIdTokRelaci = Number((await pool.query<{ n: string }>(`SELECT count(*) AS n FROM session WHERE user_id = $1`, [u2fa.id])).rows[0].n);
    eq("5b) ID token + 2FA: nevznikla žádná relace v DB", poIdTokRelaci, predIdTokRelaci);
    const ckIdTok2fa = mergeCookies("", rIdTok.headers.getSetCookie());
    eq("5b) ID token + 2FA: /api/recipes bez kódu → 401", (await req("GET", "/api/recipes", { headers: { Cookie: ckIdTok2fa } })).status, 401);
    const verIdTok2fa = await req("POST", "/api/auth/two-factor/verify-totp", {
      body: { code: await otp.totp() },
      headers: { Cookie: ckIdTok2fa, Origin: BASE },
    });
    eq("5b) ID token + 2FA: po TOTP kódu → 200 + platná relace", [verIdTok2fa.status, hasSessionCookie(verIdTok2fa.headers)], [200, true]);

    // 6. Nedostupná / přesměrovaná / špatná / zakázaná fotka přihlášení nezablokuje
    for (const [klic, picUrl] of [
      ["404", `${STUB_BASE}/photo/404.png`],
      ["redirect", `${STUB_BASE}/photo/redirect.png`],
      ["bad", `${STUB_BASE}/photo/bad.png`],
      ["large", `${STUB_BASE}/photo/large.png`],
      ["evil", "https://evil.example/a.png"],
    ] as const) {
      const em = `${PFX}foto_${klic}@example.test`;
      personas.set(`f_${klic}`, { sub: `sub-f-${klic}-${RUN}`, email: em, email_verified: true, name: `Foto ${klic}`, picture: picUrl });
      const rf = await oauthSignIn(`f_${klic}`, { requestSignUp: true, souhlas: true, errorCallbackURL: "/registrace" });
      check(`nedostupná/neplatná fotka (${klic}) nezablokuje přihlášení`, rf.cb.status === 302 && rf.cb.headers.get("location") === "/recepty" && hasSessionCookie(rf.cb.headers));
      eq(`fotka (${klic}) se neuložila (404)`, (await req("GET", "/api/nastaveni/fotka", { headers: { Cookie: rf.cookies } })).status, 404);
    }

    // 6b. Kontrola povolených URL fotek a plné kvóty
    check("povolena HTTPS *.googleusercontent.com", Boolean(jePovolenaGoogleFotkaUrl("https://lh3.googleusercontent.com/a/avatar")));
    eq("zakázaná HTTP googleusercontent.com", jePovolenaGoogleFotkaUrl("http://lh3.googleusercontent.com/a/avatar"), null);
    eq("zakázaná podvržená doména", jePovolenaGoogleFotkaUrl("https://evilgoogleusercontent.com/a/avatar"), null);
    eq("zakázaná URL s heslem", jePovolenaGoogleFotkaUrl("https://u:p@lh3.googleusercontent.com/a/avatar"), null);

    const uKvota = await createLocalUser("kvota", `${PFX}kvota@example.test`, true);
    await pool.query(
      `INSERT INTO uploads (key, user_id, bytes, placeholder) VALUES ($1, $2, $3, false)`,
      [`${PFX}full.webp`, uKvota.id, 200 * 1024 * 1024]
    );
    personas.set("kvota_g", { sub: `sub-kvota-${RUN}`, email: uKvota.email, email_verified: true, name: "Kvota", picture: `${STUB_BASE}/photo/ok.png` });
    const rKvota = await oauthSignIn("kvota_g");
    check("plná kvóta nezablokuje přihlášení přes Google", rKvota.cb.status === 302 && rKvota.cb.headers.get("location") === "/recepty" && hasSessionCookie(rKvota.cb.headers));
    eq("při plné kvótě se fotka neuloží", (await req("GET", "/api/nastaveni/fotka", { headers: { Cookie: rKvota.cookies } })).status, 404);
    await pool.query(`DELETE FROM uploads WHERE user_id = $1`, [uKvota.id]);

    // 7. Stránka Soukromí
    const soukromi = await req("GET", "/soukromi");
    check("/soukromi zmiňuje Google a openid email profile", soukromi.status === 200 && soukromi.text.includes("Google") && soukromi.text.includes("openid email profile"));
  } finally {
    stub.server.close();
    await cleanup();
  }
}

async function main() {
  try {
    if (REZIM === "vypnuto") await testVypnuto();
    else if (REZIM === "zavreno") await testZavreno();
    else await testOtevreno();
  } finally {
    await pool.end();
  }
  console.log(`\nGoogle (${REZIM}): ${pass} ok, ${fail} chyb`);
  process.exit(fail ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
