/**
 * D4 e-maily (docs/PRODUKCE.md kap. 2.5, 3, 10 „D4“) proti testovací DB a běžícímu `next dev`
 * (scripts/test-server.sh start; adresa TEST_BASE_URL z .env.test). Nic se neodesílá: bez RESEND_API_KEY jen log,
 * Resend se zkouší jen s podvrženým fetch ve stejném procesu.
 *   node --env-file=.env.test --import tsx scripts/test-email.ts
 *
 * 1) src/lib/email.ts ve stejném procesu: bez klíče jen log (mimo produkci s odkazem, v produkci bez tokenu a bez celé adresy),
 *    `@recepty.local` se neposílá ani s klíčem, tvar požadavku na Resend, chyba Resendu nic neshodí; šablony.
 * 2) Přes HTTP a DB (fixture sada „email“): zapomenuté heslo jménem i e-mailem (stejná odpověď, účet se skutečným e-mailem
 *    dostane odkaz, účet @recepty.local žádost správci, limit 3 odkazy / h na účet), reset tokenem (min. 8 znaků,
 *    relace zrušené, mustChangePassword a žádost vynulované, token jen jednou), přihlášení jménem i e-mailem,
 *    stará krátká hesla dál fungují, registrace vypnutá, stránky /reset-hesla, /overeno, /ucet.
 * 3) Změna e-mailu (Better Auth ve stejném procesu, odkaz otevřený přes HTTP): u ověřeného účtu jde jediný e-mail
 *    na novou adresu, e-mail se změní až po kliknutí a zůstane ověřený; doplnění e-mailu účtu s @recepty.local.
 */
import "./test-guard";
import { execFileSync } from "child_process";
import { randomBytes } from "crypto";
import { hashPassword } from "@better-auth/utils/password";
import { pool } from "../src/db";
import { auth } from "../src/lib/auth";
import { posliEmail, jeLokalniAdresa, emailyZapnute, nastavOdposlechProTesty } from "../src/lib/email";
import * as sablony from "../src/lib/email-sablony";
import { ulozPocatecniHeslo } from "../src/lib/pocatecni-heslo";
import type { EmailZprava } from "../src/lib/email-sablony";

const BASE = process.env.TEST_BASE_URL || `http://localhost:${process.env.TEST_PORT || 3011}`;
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(BASE)) {
  console.error(`ODMÍTNUTO: TEST_BASE_URL musí být lokální (${BASE}).`);
  process.exit(2);
}
if (process.env.RESEND_API_KEY) {
  console.error("ODMÍTNUTO: test běží bez RESEND_API_KEY (nic se nesmí odeslat).");
  process.exit(2);
}
const SET = "email";
const RUN = randomBytes(4).toString("hex");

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

const env = process.env as Record<string, string | undefined>;
function sNodeEnv<T>(hodnota: string, fn: () => Promise<T>): Promise<T> {
  const puvodni = env.NODE_ENV;
  env.NODE_ENV = hodnota;
  return fn().finally(() => {
    if (puvodni === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = puvodni;
  });
}
async function sKlicem<T>(fn: () => Promise<T>): Promise<T> {
  env.RESEND_API_KEY = "re_test_neplatny";
  try {
    return await fn();
  } finally {
    delete env.RESEND_API_KEY;
  }
}
/** Zachytí console.info a console.error během fn. */
async function logy<T>(fn: () => Promise<T>): Promise<{ vysledek: T; radky: string[] }> {
  const radky: string[] = [];
  const info = console.info;
  const error = console.error;
  console.info = (...a: unknown[]) => void radky.push(a.map(String).join(" "));
  console.error = (...a: unknown[]) => void radky.push(a.map(String).join(" "));
  try {
    return { vysledek: await fn(), radky };
  } finally {
    console.info = info;
    console.error = error;
  }
}

// ───────────────────────── 1) email.ts a šablony ─────────────────────────

async function testOdesilani() {
  console.log("== email.ts: adresy");
  eq("jmeno@recepty.local je lokální", jeLokalniAdresa("lenka@recepty.local"), true);
  eq("RECEPTY.LOCAL velkými je lokální", jeLokalniAdresa("Lenka@RECEPTY.LOCAL"), true);
  eq("bez @ je lokální", jeLokalniAdresa("lenka"), true);
  eq("adresa@example.test není lokální", jeLokalniAdresa("adam@example.test"), false);
  eq("local.example.test není lokální", jeLokalniAdresa("adam@local.example.test"), false);

  const ADRESA = `prijemce-${RUN}@example.test`;
  const ODKAZ = `${BASE}/api/auth/reset-password/TAJNYTOKEN${RUN}?callbackURL=%2Freset-hesla`;

  console.log("== bez RESEND_API_KEY mimo produkci: jen log s odkazem");
  eq("emailyZapnute() mimo produkci", emailyZapnute(), true);
  let r = await logy(() => posliEmail(sablony.resetHesla(ADRESA, ODKAZ), { userId: "u1" }));
  eq("výsledek", r.vysledek, "jen-log");
  check("log: šablona a doména", r.radky.some((l) => l.includes("[email] resetHesla") && l.includes("example.test")), r.radky.join(" | "));
  check("log: odkaz s tokenem (dev)", r.radky.some((l) => l.includes(`TAJNYTOKEN${RUN}`)));
  check("log: bez celé adresy", !r.radky.some((l) => l.includes(ADRESA)));

  console.log("== bez RESEND_API_KEY v produkci: log bez tokenu a bez celé adresy");
  r = await sNodeEnv("production", () => logy(() => posliEmail(sablony.resetHesla(ADRESA, ODKAZ), { userId: "u1" })));
  eq("výsledek", r.vysledek, "jen-log");
  check("log: řádek je", r.radky.some((l) => l.includes("[email] resetHesla") && l.includes("účet u1")), r.radky.join(" | "));
  check("log: bez tokenu", !r.radky.some((l) => l.includes("TAJNYTOKEN")));
  check("log: bez celé adresy", !r.radky.some((l) => l.includes(ADRESA)));
  eq("emailyZapnute() v produkci bez klíče", await sNodeEnv("production", async () => emailyZapnute()), false);
  eq("emailyZapnute() v produkci s klíčem", await sNodeEnv("production", () => sKlicem(async () => emailyZapnute())), true);

  console.log("== s klíčem (podvržený fetch, nic neodchází)");
  const volani: { url: string; init: RequestInit }[] = [];
  const fetchOk: typeof fetch = async (url, init) => {
    volani.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify({ id: "x" }), { status: 200 });
  };
  r = await sKlicem(() => logy(() => posliEmail(sablony.resetHesla("lenka@recepty.local", ODKAZ), { fetchImpl: fetchOk })));
  eq("@recepty.local: výsledek", r.vysledek, "lokalni-preskoceno");
  eq("@recepty.local: fetch nevolán", volani.length, 0);
  r = await sKlicem(() => logy(() => posliEmail(sablony.zmenaEmailu("x@SEND.recepty.local", ODKAZ), { fetchImpl: fetchOk })));
  eq("subdoména .local: výsledek", r.vysledek, "lokalni-preskoceno");

  r = await sKlicem(() => logy(() => posliEmail(sablony.resetHesla(ADRESA, ODKAZ), { fetchImpl: fetchOk })));
  eq("skutečná adresa: výsledek", r.vysledek, "odeslano");
  eq("skutečná adresa: jedno volání", volani.length, 1);
  const v = volani[0];
  eq("Resend URL", v?.url, "https://api.resend.com/emails");
  eq("metoda", v?.init.method, "POST");
  const hdr = new Headers(v?.init.headers);
  eq("Authorization", hdr.get("authorization"), "Bearer re_test_neplatny");
  const body = JSON.parse(String(v?.init.body ?? "{}")) as Record<string, unknown>;
  eq("to", body.to, [ADRESA]);
  eq("from (výchozí)", body.from, "Receptář <no-reply@send.bmq.cz>");
  eq("reply_to (výchozí, O6)", body.reply_to, "adam@bmq.cz");
  eq("subject", body.subject, "Nové heslo do Receptáře");
  check("html i text s odkazem", String(body.html).includes("TAJNYTOKEN") && String(body.text).includes(ODKAZ));
  check("timeout (AbortSignal)", v?.init.signal instanceof AbortSignal);

  const fetch500: typeof fetch = async () => new Response("{}", { status: 500 });
  r = await sKlicem(() => logy(() => posliEmail(sablony.resetHesla(ADRESA, ODKAZ), { fetchImpl: fetch500 })));
  eq("Resend 500: výsledek bez výjimky", r.vysledek, "chyba");
  check("Resend 500: v logu stav, ne adresa", r.radky.some((l) => l.includes("HTTP 500")) && !r.radky.some((l) => l.includes(ADRESA)));
  const fetchPad: typeof fetch = async () => {
    throw new TypeError("fetch failed");
  };
  r = await sKlicem(() => logy(() => posliEmail(sablony.resetHesla(ADRESA, ODKAZ), { fetchImpl: fetchPad })));
  eq("síťová chyba: výsledek bez výjimky", r.vysledek, "chyba");

  console.log("== šablony");
  const zlyOdkaz = `${BASE}/x?a=1&b="<script>"`;
  for (const z of [sablony.overeni(ADRESA, zlyOdkaz), sablony.resetHesla(ADRESA, zlyOdkaz), sablony.zmenaEmailu(ADRESA, zlyOdkaz)]) {
    check(`${z.sablona}: bez emoji`, !/\p{Extended_Pictographic}/u.test(z.subject + z.text + z.html));
    check(`${z.sablona}: věta o ignorování`, z.text.includes("Pokud jste o nic nežádali, e-mail ignorujte.") && z.html.includes("Pokud jste o nic nežádali"));
    check(`${z.sablona}: platnost`, /Odkaz platí (1 hodinu|24 hodin)\./.test(z.text));
    check(`${z.sablona}: odkaz v HTML escapovaný`, !z.html.includes("<script>") && z.html.includes("&amp;b=&quot;&lt;script&gt;&quot;"));
    check(`${z.sablona}: vykání`, /Dobrý den,/.test(z.text) && !/\b(tvůj|tvoje|klikni)\b/i.test(z.text));
  }
}

// ───────────────────────── 2) HTTP: zapomenuté heslo, reset, přihlášení ─────────────────────────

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
const ip = () => `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;

async function signIn(cesta: "username" | "email", body: Record<string, string>) {
  const res = await fetch(`${BASE}/api/auth/sign-in/${cesta}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE, "CF-Connecting-IP": ip() },
    body: JSON.stringify(body),
  });
  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  return { status: res.status, cookie };
}
async function zadost(identifikator: string, klic: "identifikator" | "username" = "identifikator") {
  const res = await fetch(`${BASE}/api/zapomenute-heslo`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip() },
    body: JSON.stringify({ [klic]: identifikator }),
  });
  return { status: res.status, text: await res.text() };
}
const one = async <T = Record<string, unknown>>(q: string, p: unknown[] = []) => (await pool.query(q, p)).rows[0] as T;
const n = async (q: string, p: unknown[] = []) => Number((await one<{ n: string }>(q, p)).n);
const resetTokeny = (userId: string) =>
  n(`SELECT count(*) n FROM verification WHERE identifier LIKE 'reset-password:%' AND value = $1`, [userId]);

async function testHttp(a: FixUser, b: FixUser, c: FixUser) {
  const EMAIL_A = `t-email-a-${RUN}@example.test`;
  await pool.query(`UPDATE "user" SET email = $2, email_verified = true WHERE id = $1`, [a.id, EMAIL_A]);

  console.log("== stránky bez přihlášení");
  for (const cesta of ["/reset-hesla?token=abcdefghijklmnopqrstuvwx", "/reset-hesla", "/overeno", "/overeno?error=TOKEN_EXPIRED"]) {
    const res = await fetch(`${BASE}${cesta}`, { redirect: "manual" });
    const text = await res.text();
    eq(`GET ${cesta}`, res.status, 200);
    check(`${cesta}: Referrer-Policy no-referrer`, (res.headers.get("referrer-policy") ?? "").includes("no-referrer"), String(res.headers.get("referrer-policy")));
    check(`${cesta}: no-store`, (res.headers.get("cache-control") ?? "").includes("no-store"));
    if (cesta === "/reset-hesla?token=abcdefghijklmnopqrstuvwx") check("formulář nového hesla", text.includes("Uložit nové heslo"));
    if (cesta === "/reset-hesla") check("bez tokenu: odkaz neplatí", text.includes("Odkaz už neplatí"));
    if (cesta === "/overeno?error=TOKEN_EXPIRED") check("vypršelý odkaz: hláška", text.includes("Odkaz už vypršel"));
  }
  const ucetAnon = await fetch(`${BASE}/ucet`, { redirect: "manual" });
  eq("GET /ucet bez přihlášení → /login", [ucetAnon.status, new URL(ucetAnon.headers.get("location") ?? "", BASE).pathname], [307, "/login"]);
  const zh = await (await fetch(`${BASE}/zapomenute-heslo`)).text();
  check("/zapomenute-heslo: pole jméno nebo e-mail", zh.includes("Uživatelské jméno nebo e-mail") && zh.includes("Požádat o nové heslo"));

  console.log("== zapomenuté heslo: stejná odpověď pro všechny cesty");
  const pred = await resetTokeny(a.id);
  const odpovedi = [
    await zadost(a.username), // e-mailem (jméno)
    await zadost(EMAIL_A.toUpperCase()), // e-mailem (adresa, velká písmena)
    await zadost(b.username, "username"), // správci (stará podoba těla)
    await zadost(`t_${SET}_neexistuje_${RUN}`),
    await zadost(`nikdo-${RUN}@example.test`),
  ];
  eq("statusy", odpovedi.map((o) => o.status), [200, 200, 200, 200, 200]);
  check("těla shodná", odpovedi.every((o) => o.text === odpovedi[0].text), odpovedi.map((o) => o.text).join(" × "));
  check("text odpovědi", odpovedi[0].text.includes("Žádost jsme přijali"));
  eq("účet se skutečným e-mailem: 2 odkazy (jméno i adresa)", (await resetTokeny(a.id)) - pred, 2);
  eq("účet @recepty.local: žádný odkaz", await resetTokeny(b.id), 0);
  check("účet @recepty.local: žádost správci", (await one<{ t: Date | null }>(`SELECT password_reset_requested_at t FROM "user" WHERE id = $1`, [b.id])).t !== null);
  check("účet s e-mailem: žádost správci se nezapsala", (await one<{ t: Date | null }>(`SELECT password_reset_requested_at t FROM "user" WHERE id = $1`, [a.id])).t === null);

  console.log("== limit odkazů na účet (3 / h, tiše)");
  await zadost(a.username);
  eq("3. žádost: odkaz", (await resetTokeny(a.id)) - pred, 3);
  const ctvrta = await zadost(a.username);
  eq("4. žádost: stejná odpověď", [ctvrta.status, ctvrta.text === odpovedi[0].text], [200, true]);
  eq("4. žádost: žádný další odkaz", (await resetTokeny(a.id)) - pred, 3);

  console.log("== reset tokenem");
  const { identifier } = await one<{ identifier: string }>(
    `SELECT identifier FROM verification WHERE identifier LIKE 'reset-password:%' AND value = $1 ORDER BY created_at DESC LIMIT 1`,
    [a.id]
  );
  const token = identifier.slice("reset-password:".length);
  const cb = await fetch(`${BASE}/api/auth/reset-password/${token}?callbackURL=${encodeURIComponent("/reset-hesla")}`, { redirect: "manual" });
  const loc = new URL(cb.headers.get("location") ?? "", BASE);
  eq("odkaz z e-mailu → /reset-hesla?token=", [cb.status, loc.pathname, loc.searchParams.get("token") === token], [302, "/reset-hesla", true]);
  const spatny = await fetch(`${BASE}/api/auth/reset-password/neplatny${RUN}?callbackURL=${encodeURIComponent("/reset-hesla")}`, { redirect: "manual" });
  eq("neplatný token → /reset-hesla?error=INVALID_TOKEN", new URL(spatny.headers.get("location") ?? "", BASE).searchParams.get("error"), "INVALID_TOKEN");

  const prihlA = await signIn("username", { username: a.username, password: a.password });
  eq("A přihlášen před resetem", prihlA.status, 200);
  await pool.query(`UPDATE "user" SET must_change_password = true, password_reset_requested_at = now() WHERE id = $1`, [a.id]);
  const reset = (newPassword: string) =>
    fetch(`${BASE}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body: JSON.stringify({ token, newPassword }),
    });
  const kratke = await reset("krat7ke");
  eq("heslo o 7 znacích odmítnuto", [kratke.status, ((await kratke.json()) as { code?: string }).code], [400, "PASSWORD_TOO_SHORT"]);
  const NOVE = `nove-${RUN}`;
  eq("reset s 8+ znaky", (await reset(NOVE)).status, 200);
  eq("token podruhé neplatí", (await reset(`jine-${RUN}`)).status, 400);
  eq("relace A zrušené", await n(`SELECT count(*) n FROM session WHERE user_id = $1`, [a.id]), 0);
  eq("mustChangePassword a žádost vynulované", await one(`SELECT must_change_password m, password_reset_requested_at t FROM "user" WHERE id = $1`, [a.id]), { m: false, t: null });
  eq("přihlášení jménem novým heslem", (await signIn("username", { username: a.username, password: NOVE })).status, 200);
  eq("staré heslo neplatí", (await signIn("username", { username: a.username, password: a.password })).status, 401);
  eq("přihlášení e-mailem (velká písmena)", (await signIn("email", { email: EMAIL_A, password: NOVE })).status, 200);
  a.password = NOVE;

  console.log("== přihlášení jménem a stará hesla");
  eq("B (@recepty.local) jménem", (await signIn("username", { username: b.username, password: b.password })).status, 200);
  const KRATKE = "abc123"; // heslo z doby limitu 6 znaků
  await pool.query(`UPDATE account SET password = $2 WHERE user_id = $1 AND provider_id = 'credential'`, [c.id, await hashPassword(KRATKE)]);
  eq("staré 6znakové heslo dál funguje", (await signIn("username", { username: c.username, password: KRATKE })).status, 200);
  c.password = KRATKE;
  const reg = await fetch(`${BASE}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE },
    body: JSON.stringify({ email: `reg-${RUN}@example.test`, password: "dlouhe-heslo-1", name: "Reg" }),
  });
  eq("registrace vypnutá", reg.status, 400);
  eq("registrace nic nezaložila", await n(`SELECT count(*) n FROM "user" WHERE email = $1`, [`reg-${RUN}@example.test`]), 0);
  eq("mustChangePassword: výchozí false pro nové účty", auth.options.user?.additionalFields?.mustChangePassword?.defaultValue, false);
  eq("minPasswordLength", auth.options.emailAndPassword?.minPasswordLength, 8);

  console.log("== /ucet");
  const cb2 = (await signIn("username", { username: b.username, password: b.password })).cookie;
  const puvodni = await fetch(`${BASE}/ucet?a=1&a=2`, { headers: { Cookie: cb2 }, redirect: "manual" });
  eq("GET /ucet ponechá parametry", [puvodni.status, new URL(puvodni.headers.get("location") ?? "", BASE).href],
    [307, new URL("/nastaveni?a=1&a=2", BASE).href]);
  const ucetB = await fetch(`${BASE}/nastaveni/zabezpeceni`, { headers: { Cookie: cb2 }, redirect: "manual" });
  const tB = await ucetB.text();
  eq("GET /nastaveni/zabezpeceni (B)", ucetB.status, 200);
  // Viditelný text bez <script> (data RSC obsahují session.user i na ostatních stránkách, např. not-found).
  const viditelneB = tB.replace(/<script[\s\S]*?<\/script>/g, "");
  check("B: bez e-mailu, @recepty.local se neukazuje", tB.includes("Zatím nemáte e-mail") && !viditelneB.includes("@recepty.local"));
  check("B: formulář e-mailu (dev = e-maily zapnuté)", tB.includes("Doplnit e-mail"));
  check("B: změna hesla", tB.includes("Změnit heslo") && tB.includes("Současné heslo"));
  const ca = (await signIn("username", { username: a.username, password: a.password })).cookie;
  const tA = await (await fetch(`${BASE}/nastaveni/zabezpeceni`, { headers: { Cookie: ca } })).text();
  check("A: ukazuje e-mail a Změnit e-mail", tA.includes(EMAIL_A) && tA.includes("Změnit e-mail"));
  check("odkaz Nastavení v liště", /href="\/nastaveni"/.test(tA));

  console.log("== změna hesla v profilu (HTTP)");
  const ch = (body: Record<string, string>) =>
    fetch(`${BASE}/api/auth/change-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE, Cookie: ca },
      body: JSON.stringify(body),
    });
  eq("špatné současné heslo", (await ch({ currentPassword: "spatne-heslo", newPassword: `dalsi-${RUN}` })).status, 400);
  eq("nové heslo o 7 znacích", (await ch({ currentPassword: a.password, newPassword: "krat7ke" })).status, 400);
  eq("změna hesla", (await ch({ currentPassword: a.password, newPassword: `dalsi-${RUN}` })).status, 200);
  eq("zůstala jen aktuální relace", await n(`SELECT count(*) n FROM session WHERE user_id = $1`, [a.id]), 1);
  a.password = `dalsi-${RUN}`;
  eq("přihlášení změněným heslem", (await signIn("username", { username: a.username, password: a.password })).status, 200);

  return { EMAIL_A, cookieA: ca };
}

// ───────────────────────── 3) změna e-mailu ─────────────────────────

async function testZmenaEmailu(a: FixUser, c: FixUser, EMAIL_A: string) {
  const zachycene: EmailZprava[] = [];
  nastavOdposlechProTesty((z) => zachycene.push(z));

  const zmen = async (u: FixUser, newEmail: string) => {
    const { cookie } = await signIn("username", { username: u.username, password: u.password });
    const body = { newEmail, currentPassword: u.password, callbackURL: "/overeno?co=email" };
    return auth.api.changeEmail({
      body,
      headers: new Headers({ cookie, origin: BASE }),
    });
  };

  console.log("== změna e-mailu ověřeného účtu (A: skutečný e-mail → nový)");
  const NOVY_A = `t-email-a2-${RUN}@example.test`;
  zachycene.length = 0;
  const { radky } = await logy(() => zmen(a, NOVY_A));
  eq("potvrzení a upozornění", zachycene.map((z) => [z.sablona, z.to]), [["zmenaEmailu", NOVY_A], ["zadostOZmenuEmailu", EMAIL_A]]);
  eq("šablona zmenaEmailu", zachycene[0]?.sablona, "zmenaEmailu");
  eq("jde na novou adresu", zachycene[0]?.to, NOVY_A);
  check("upozornění bez nové adresy a bez odkazu", !zachycene[1]?.text.includes(NOVY_A) && zachycene[1]?.odkaz === "");
  check("log: jen-log s doménou", radky.some((l) => l.includes("[email] zmenaEmailu") && l.includes("example.test")), radky.join(" | "));
  eq("e-mail se zatím nezměnil", (await one<{ e: string }>(`SELECT email e FROM "user" WHERE id = $1`, [a.id])).e, EMAIL_A);

  const odkaz = new URL(zachycene[0]?.odkaz ?? `${BASE}/`);
  check("odkaz vede na /api/auth/verify-email", odkaz.pathname === "/api/auth/verify-email" && odkaz.origin === new URL(BASE).origin, odkaz.toString());
  const klik = await fetch(odkaz, { redirect: "manual" });
  const kam = new URL(klik.headers.get("location") ?? "", BASE);
  eq("po kliknutí → /overeno?co=email", [klik.status, kam.pathname, kam.searchParams.get("co"), kam.searchParams.get("error")], [302, "/overeno", "email", null]);
  eq("e-mail změněn a ověřený", await one(`SELECT email e, email_verified v FROM "user" WHERE id = $1`, [a.id]), { e: NOVY_A, v: true });
  const znovu = await fetch(odkaz, { redirect: "manual" });
  eq("stejný odkaz podruhé → chyba (e-mail už je jiný)", new URL(znovu.headers.get("location") ?? "", BASE).searchParams.get("error"), "INVALID_TOKEN");
  eq("přihlášení jménem po změně", (await signIn("username", { username: a.username, password: a.password })).status, 200);
  eq("přihlášení novým e-mailem", (await signIn("email", { email: NOVY_A, password: a.password })).status, 200);
  eq("starý e-mail už nepřihlásí", (await signIn("email", { email: EMAIL_A, password: a.password })).status, 401);

  console.log("== doplnění e-mailu účtu s @recepty.local (C)");
  const NOVY_C = `t-email-c-${RUN}@example.test`;
  zachycene.length = 0;
  await logy(() => zmen(c, NOVY_C));
  eq("odkaz jen na novou adresu", zachycene.filter((z) => z.odkaz).map((z) => [z.sablona, z.to]), [["zmenaEmailu", NOVY_C]]);
  const klikC = await fetch(zachycene[0]?.odkaz ?? BASE, { redirect: "manual" });
  eq("potvrzení", klikC.status, 302);
  eq("C má nový ověřený e-mail", await one(`SELECT email e, email_verified v FROM "user" WHERE id = $1`, [c.id]), { e: NOVY_C, v: true });
  const predC = await resetTokeny(c.id);
  await zadost(c.username);
  eq("C: zapomenuté heslo jménem teď jde e-mailem", (await resetTokeny(c.id)) - predC, 1);

  console.log("== změna na obsazený e-mail neprozradí účet a nic nepošle");
  zachycene.length = 0;
  const obsazeny = await logy(() => zmen(c, NOVY_A));
  eq("odpověď jako jindy", (obsazeny.vysledek as { status?: boolean }).status, true);
  eq("jen upozornění na dosavadní adresu", zachycene.map((z) => [z.sablona, z.to]), [["zadostOZmenuEmailu", NOVY_C]]);
  eq("C beze změny", (await one<{ e: string }>(`SELECT email e FROM "user" WHERE id = $1`, [c.id])).e, NOVY_C);

  console.log("== změna e-mailu přes HTTP (cookie z webu)");
  const { cookie } = await signIn("username", { username: c.username, password: c.password });
  const bezHesla = await fetch(`${BASE}/api/auth/change-email`, {
    method: "POST", headers: { "Content-Type": "application/json", Origin: BASE, Cookie: cookie },
    body: JSON.stringify({ newEmail: NOVY_A }),
  });
  eq("chybí heslo", (await bezHesla.json()).code, "CURRENT_PASSWORD_REQUIRED");
  {
    const currentPassword = "chybne-heslo";
    const chyba = await fetch(`${BASE}/api/auth/change-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE, Cookie: cookie },
      body: JSON.stringify({ newEmail: `t-email-c3-${RUN}@example.test`, currentPassword }),
    });
    eq("Změna e-mailu vyžaduje současné heslo", [chyba.status, (await chyba.json()).code], [400, "INVALID_PASSWORD"]);
  }
  const http = await fetch(`${BASE}/api/auth/change-email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE, Cookie: cookie },
    body: JSON.stringify({ currentPassword: c.password, newEmail: `t-email-c3-${RUN}@example.test`, callbackURL: "/overeno?co=email" }),
  });
  eq("POST /api/auth/change-email", http.status, 200);
  eq("e-mail se bez kliknutí nezměnil", (await one<{ e: string }>(`SELECT email e FROM "user" WHERE id = $1`, [c.id])).e, NOVY_C);
  const bezPrihlaseni = await fetch(`${BASE}/api/auth/change-email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE },
    body: JSON.stringify({ newEmail: `t-email-x-${RUN}@example.test` }),
  });
  eq("bez přihlášení 401", bezPrihlaseni.status, 401);

  console.log("== bearer token: stejná pravidla jako s cookie");
  const prihlaseni = await fetch(`${BASE}/api/auth/sign-in/username`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE, "CF-Connecting-IP": ip() },
    body: JSON.stringify({ username: c.username, password: c.password }),
  });
  const token = prihlaseni.headers.get("set-auth-token") ?? "";
  check("přihlášení vydalo token", token.length > 0);
  const tokenem = async (cesta: string, body: object, t = token) => {
    const r = await fetch(`${BASE}/api/auth${cesta}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE, Authorization: `Bearer ${t}` },
      body: JSON.stringify(body),
    });
    return { status: r.status, code: ((await r.json().catch(() => null)) as { code?: string } | null)?.code, token: r.headers.get("set-auth-token") };
  };
  const cil = `t-email-c4-${RUN}@example.test`;
  const t1 = await tokenem("/change-email", { newEmail: cil });
  eq("bearer bez hesla", [t1.status, t1.code], [400, "CURRENT_PASSWORD_REQUIRED"]);
  const t2 = await tokenem("/change-email", { newEmail: cil, currentPassword: "chybne-heslo" });
  eq("bearer se špatným heslem", [t2.status, t2.code], [400, "INVALID_PASSWORD"]);
  eq("neplatný token 401", (await tokenem("/change-email", { newEmail: cil }, "neplatny.token")).status, 401);
  eq("bearer se správným heslem", (await tokenem("/change-email", { newEmail: cil, currentPassword: c.password })).status, 200);
  // Ostatní hooky čtou relaci až po endpointu: změna hesla s tokenem zruší důvěru zařízení i ostatní relace.
  await pool.query(`INSERT INTO verification (id, identifier, value, expires_at) VALUES ($1, $2, $3, now() + interval '1 day')`,
    [`duvera-${RUN}`, `trust-device-${RUN}`, c.id]);
  const nove = `bearer-${RUN}`;
  const zmena = await tokenem("/change-password", { currentPassword: c.password, newPassword: nove });
  eq("bearer: změna hesla", [zmena.status, Boolean(zmena.token)], [200, true]);
  c.password = nove;
  eq("zůstala jedna relace", await n(`SELECT count(*) n FROM session WHERE user_id = $1`, [c.id]), 1);
  eq("důvěra zařízení zrušena", await n(`SELECT count(*) n FROM verification WHERE id = $1`, [`duvera-${RUN}`]), 0);

  nastavOdposlechProTesty(null);
}

async function testVynucenaZmena(u: FixUser) {
  console.log("== vynucená změna hesla odhlásí ostatní relace");
  await signIn("username", { username: u.username, password: u.password });
  await signIn("username", { username: u.username, password: u.password });
  const { id } = await one<{ id: string }>(`SELECT id FROM session WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`, [u.id]);
  await pool.query(`UPDATE "user" SET must_change_password = true WHERE id = $1`, [u.id]);
  const nove = `vynucene-${RUN}`;
  await ulozPocatecniHeslo(u.id, id, await hashPassword(nove));
  eq("zůstala jen aktuální relace", (await pool.query(`SELECT id FROM session WHERE user_id = $1`, [u.id])).rows, [{ id }]);
  eq("příznak vynulovaný", (await one<{ m: boolean }>(`SELECT must_change_password m FROM "user" WHERE id = $1`, [u.id])).m, false);
  eq("platí nové heslo", (await signIn("username", { username: u.username, password: nove })).status, 200);
  u.password = nove;
}

async function testSkrytiUctu(u: FixUser) {
  console.log("== existence účtu se neprozrazuje");
  const r = await fetch(`${BASE}/api/auth/is-username-available`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE },
    body: JSON.stringify({ username: u.username }),
  });
  eq("dotaz na volné jméno je vypnutý", r.status, 404);
  const email = `t-email-pomaly-${RUN}@example.test`;
  await pool.query(`UPDATE "user" SET email = $2 WHERE id = $1`, [u.id, email]);
  const puvodni = globalThis.fetch;
  let dokonci = () => {};
  let volano = false;
  globalThis.fetch = () => {
    volano = true;
    return new Promise<Response>((ok) => (dokonci = () => ok(new Response("{}"))));
  };
  try {
    const vysledek = await sKlicem(() => Promise.race([
      auth.api.requestPasswordReset({ body: { email, redirectTo: "/reset-hesla" } }).then(() => "odpověď"),
      new Promise((ok) => setTimeout(() => ok("čeká na poštu"), 5000)),
    ]));
    eq("reset hesla nečeká na odeslání", [vysledek, volano], ["odpověď", true]);
  } finally {
    dokonci();
    globalThis.fetch = puvodni;
  }
}

async function main() {
  let ids: string[] = [];
  try {
    await testOdesilani();
    console.log("== příprava (fixture sada email)");
    const fix = JSON.parse(fixture("setup", SET)) as { users: Record<string, FixUser> };
    const { a, b, c } = fix.users;
    ids = Object.values(fix.users).map((u) => u.id);
    const { EMAIL_A } = await testHttp(a, b, c);
    await testZmenaEmailu(a, c, EMAIL_A);
    await testVynucenaZmena(b);
    await testSkrytiUctu(b);
  } finally {
    try {
      if (ids.length) await pool.query(`DELETE FROM verification WHERE value = ANY($1::text[])`, [ids]);
      fixture("cleanup", SET);
    } catch {
      /* úklid nesmí zakrýt výsledek */
    }
    await pool.end();
  }
  console.log(`\nE-maily (D4): ${pass} ok, ${fail} chyb`);
  if (fail > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
