/** Po migrate-appka proti testovací DB a next dev. Bez odesílání pošty a výpisu kódů či odpovědí. */
import "./test-guard";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { base32 } from "@better-auth/utils/base32";
import { createOTP } from "@better-auth/utils/otp";
import { createEmailVerificationToken } from "better-auth/api";
import { pool } from "../src/db";
import { auth } from "../src/lib/auth";
import { nastavOdposlechProTesty } from "../src/lib/email";
import { sestavitExport } from "../src/lib/ucet-export";

const base = process.env.TEST_BASE_URL || `http://localhost:${process.env.TEST_PORT || 3011}`;
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base) || process.env.RESEND_API_KEY) {
  throw new Error("Test potřebuje místní server bez RESEND_API_KEY.");
}
const sada = "dvoufaze";
function fixture(akce: string) {
  return execFileSync("node", ["--env-file=.env.test", "--import", "tsx", "scripts/test-fixtures.ts", akce, sada], { encoding: "utf8" });
}
class ChybaKontroly extends Error {}
let pocet = 0;
function over(ok: unknown, nazev: string): asserts ok {
  if (!ok) throw new ChybaKontroly(nazev);
  console.log("  ok", nazev);
  pocet++;
}
const cookie = (r: Response, nazev: string) =>
  r.headers.getSetCookie().map((c) => c.split(";")[0]).find((c) => c.includes(`.${nazev}=`) && !c.endsWith("=")) ?? "";
const relace = (r: Response) => cookie(r, "session_token");
const bearer = (r: Response) => r.headers.get("set-auth-token");
const bezRelace = (r: Response) => !relace(r) && !bearer(r);
const pokusy = new Set<string>();

function post(cesta: string, data: object, cookies = "", lokalne = false, origin = Boolean(cookies)) {
  const request = new Request(base + cesta, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      // Appka při přihlášení neposílá Origin ani cookie; webový prohlížeč Origin posílá.
      ...(origin || cookies ? { Origin: base } : {}),
      ...(cookies ? { Cookie: cookies } : {}),
    },
    body: JSON.stringify(data),
  });
  // Při změnách přes stejný handler v procesu lze zachytit oznámení z posliEmail.
  return lokalne ? auth.handler(request) : fetch(request);
}
const faktor = (cesta: string, data: object, cookies: string, lokalne = false) =>
  post("/api/auth/two-factor/" + cesta, data, cookies, lokalne);
type Ucet = { id: string; username: string; password: string };
async function test(a: Ucet, spravce: Ucet, uzivatel: Ucet) {
  const email = `test-${randomUUID()}@example.test`;
  const { username, id } = a;
  let password = a.password;
  const sql = async (q: string) => (await pool.query(q, [id])).rows[0];
  const zapnuto = async () => (await sql('SELECT two_factor_enabled FROM "user" WHERE id=$1')).two_factor_enabled;
  const pocetRelaci = async () => (await sql("SELECT count(*) AS n FROM session WHERE user_id=$1")).n;
  await pool.query('UPDATE "user" SET email=$2 WHERE id=$1', [id, email]);
  await pool.query('UPDATE "user" SET is_admin=true WHERE id=$1', [spravce.id]);
  const zpravy: string[] = [];
  nastavOdposlechProTesty((z) => {
    if (z.sablona === "dvoufazove" && z.to === email) zpravy.push(z.text + z.html);
  });
  const prihlas = (mailem = false, duvera = "") => mailem
    ? post("/api/auth/sign-in/email", { email, password }, duvera, false, true)
    : post("/api/auth/sign-in/username", { username, password }, duvera);
  async function vyzva(mailem = false, duvera = "") {
    const pred = await pocetRelaci();
    const r = await prihlas(mailem, duvera);
    const data = await r.json();
    const druhy = cookie(r, "two_factor");
    over(r.status === 200 && data.twoFactorRedirect === true && data.twoFactorMethods?.join() === "totp"
      && !data.user && !data.token && bezRelace(r) && druhy && pred === await pocetRelaci(),
      `${mailem ? "E-mail" : "Jméno"}: výzva bez uživatele, bearer tokenu i relace`);
    pokusy.add("2fa-attempts-" + druhy.split("=")[1].split(".")[0]);
    return druhy;
  }
  async function odkaz() {
    await sql('UPDATE "user" SET email_verified=false WHERE id=$1');
    const token = await createEmailVerificationToken(process.env.BETTER_AUTH_SECRET!, email, undefined, 60, { userId: id });
    const r = await fetch(base + "/api/auth/verify-email?token=" + encodeURIComponent(token) + "&callbackURL=/overeno", { redirect: "manual" });
    over(r.status === 302 && (await sql('SELECT email_verified FROM "user" WHERE id=$1')).email_verified, "Odkaz potvrdil adresu");
    return r;
  }

  over(!await zapnuto(), "Dosavadní účet je bez druhého faktoru");
  const mobil = await prihlas();
  over(bearer(mobil) && relace(mobil) && (await mobil.json()).user.id === id, "Appka bez 2FA dostane podepsaný token");
  const overeno = await odkaz();
  over(bezRelace(overeno), "Ověření adresy bez 2FA nevydá relaci ani token");
  let web = relace(await prihlas(true));
  over(web, "Web bez 2FA se přihlásí e-mailem");
  const spatne = { password: randomUUID() };
  over(!(await faktor("enable", spatne, web)).ok, "Zapnutí vyžaduje správné heslo");

  async function nastav() {
    const odp = await faktor("enable", { password }, web);
    const { totpURI, backupCodes } = await odp.json() as { totpURI: string; backupCodes: string[] };
    const klic = new URL(totpURI).searchParams.get("secret")!;
    const secret = base32.decode(klic);
    const otp = createOTP(secret);
    const radek = await sql("SELECT * FROM two_factor WHERE user_id=$1");
    over(backupCodes.length === 10 && !radek.verified && !await zapnuto(), "Samotné QR ještě nezapíná 2FA");
    const citlive = [klic, new TextDecoder().decode(secret), ...backupCodes];
    over(!citlive.some((k) => JSON.stringify(radek).includes(k)), "V DB není klíč ani kódy v otevřeném tvaru");
    const chyba = await faktor("verify-totp", { code: "x" }, web);
    over(!chyba.ok && !await zapnuto(), "Chybný kód nedokončí nastavení");
    const pred = zpravy.length;
    const r = await faktor("verify-totp", { code: await otp.totp() }, web, true);
    web = relace(r);
    over(web && await zapnuto(), "První správný kód zapne 2FA a vymění aktuální relaci");
    over(zpravy.length === pred + 1 && !citlive.some((k) => zpravy[pred].includes(k)), "Oznámení bez klíče a kódů");
    const data = JSON.stringify((await sestavitExport(id)).data);
    over(!citlive.some((k) => data.includes(k)) && !data.includes(radek.secret) && !data.includes(radek.backup_codes), "Export je bez tajných údajů");
    return { otp, backupCodes };
  }
  const { otp, backupCodes } = await nastav();
  const puvodni = await fetch(base + "/api/auth/get-session", { headers: { Authorization: "Bearer " + bearer(mobil) } });
  over((await puvodni.json())?.user.id === id, "Dřívější přihlášení v appce zůstalo");
  const pred = await pocetRelaci();
  over(bezRelace(await odkaz()) && pred === await pocetRelaci(), "Ověření e-mailu s 2FA nedá token ani relaci");
  const vyzva1 = await vyzva();
  const spatny = await faktor("verify-totp", { code: "x" }, vyzva1);
  over(spatny.status === 401 && bezRelace(spatny), "Chybný kód nepřihlásí");
  let cas = Math.floor(Date.now() / 30000) - 10;
  let stary = await otp.hotp(cas);
  while (await otp.verify(stary)) stary = await otp.hotp(--cas);
  const prosly = await faktor("verify-totp", { code: stary }, vyzva1);
  over(prosly.status === 401 && bezRelace(prosly), "Prošlý kód nepřihlásí");
  const dobry = await faktor("verify-totp", { code: await otp.totp(), trustDevice: true }, vyzva1);
  const duvera = cookie(dobry, "trust_device");
  over(relace(dobry) && bearer(dobry) && duvera && dobry.headers.getSetCookie().some((c) => /trust_device=.*Max-Age=2592000/i.test(c)), "Kód vydá relaci a důvěru na 30 dní");
  const zapamatovano = await prihlas(true, duvera);
  over(relace(zapamatovano) && bearer(zapamatovano), "Na důvěryhodném zařízení stačí heslo");
  const obnovenaDuvera = cookie(zapamatovano, "trust_device");
  const zaloha = { code: backupCodes[0] };
  over(relace(await faktor("verify-backup-code", zaloha, await vyzva(true))), "Záložní kód přihlásí");
  const vyzva2 = await vyzva();
  const pouzity = await faktor("verify-backup-code", zaloha, vyzva2);
  over(!pouzity.ok && bezRelace(pouzity), "Tentýž záložní kód podruhé neplatí");
  over(!(await faktor("generate-backup-codes", spatne, web)).ok, "Obnova kódů vyžaduje správné heslo");
  const nove = await (await faktor("generate-backup-codes", { password }, web)).json();
  over(nove.backupCodes?.length === 10 && !(await faktor("verify-backup-code", { code: backupCodes[1] }, vyzva2)).ok,
    "Nová sada má deset kódů a ruší i nepoužité staré kódy");
  over(relace(await faktor("verify-backup-code", { code: nove.backupCodes[0] }, vyzva2)), "Nový záložní kód platí");
  over(!(await faktor("disable", spatne, web)).ok && await zapnuto(), "Vypnutí vyžaduje správné heslo");
  const vypnuti = await faktor("disable", { password }, web, true);
  over(vypnuti.ok && !await zapnuto() && zpravy.length === 2, "Vypnutí s heslem a upozorněním");
  await faktor("disable", { password }, relace(vypnuti), true);
  over(zpravy.length === 2, "Opakované vypnutí neposílá další oznámení");
  web = relace(await prihlas());
  over(web, "Po vypnutí stačí heslo");
  const druhe = await nastav();
  const poObnove = await prihlas(false, obnovenaDuvera);
  const druhaVyzva = cookie(poObnove, "two_factor");
  over(obnovenaDuvera && druhaVyzva && bezRelace(poObnove), "Po novém zapnutí stará důvěra neplatí");
  pokusy.add("2fa-attempts-" + druhaVyzva.split("=")[1].split(".")[0]);

  async function zapamatuj(vyzva: string) {
    const r = await faktor("verify-totp", { code: await druhe.otp.totp(), trustDevice: true }, vyzva);
    const duvera = cookie(r, "trust_device");
    over(relace(r) && duvera, "Ověření vydalo důvěru zařízení");
    return duvera;
  }
  const predZmenou = await zapamatuj(druhaVyzva);
  const newPassword = randomUUID();
  const zmen = (currentPassword: string) => post("/api/auth/change-password", { currentPassword, newPassword }, web);
  over((await zmen(spatne.password)).status === 400, "Nesprávné současné heslo změnu zamítne");
  const poChybe = await prihlas(true, predZmenou);
  const poChybeDuvera = cookie(poChybe, "trust_device");
  over(relace(poChybe) && poChybeDuvera, "Po neúspěšné změně hesla důvěra zůstává");
  const rozpracovana = await vyzva();
  over((await zmen(password)).ok, "Změna hesla v Účtu prošla");
  password = newPassword;
  over(!(await faktor("verify-totp", { code: await druhe.otp.totp() }, rozpracovana)).ok, "Změna hesla zrušila rozpracovanou výzvu");
  const poZmene = await vyzva(true, poChybeDuvera);
  const predObnovou = await zapamatuj(poZmene);

  await post("/api/auth/request-password-reset", { email, redirectTo: "/reset-hesla" }, "", false, true);
  const reset = await sql("SELECT identifier FROM verification WHERE value=$1 AND identifier LIKE 'reset-password:%'");
  password = randomUUID();
  const r = await post("/api/auth/reset-password", { token: reset.identifier.slice("reset-password:".length), newPassword: password }, "", false, true);
  over(r.ok && await zapnuto() && bezRelace(r), "Obnova hesla e-mailem nevypne 2FA ani nepřihlásí");
  const poResetu = await vyzva(true, predObnovou);
  for (let i = 0; i < 5; i++) {
    const pokus = await faktor("verify-totp", { code: "x" }, poResetu);
    over(pokus.status === 401, "Neúspěšný pokus se započítá");
  }
  const zamceno = await faktor("verify-backup-code", { code: "x" }, await vyzva());
  over(zamceno.status === 429, "Limit platí i pro jinou výzvu a záložní kódy");

  const admin = relace(await post("/api/auth/sign-in/username", { username: spravce.username, password: spravce.password }));
  const cesta = "/api/admin/dvoufazove";
  const bezPrav = relace(await post("/api/auth/sign-in/username", { username: uzivatel.username, password: uzivatel.password }));
  over((await post(cesta, { userId: id, potvrzeno: true }, bezPrav)).status === 403, "Běžný účet druhému 2FA nevypne");
  over((await post(cesta, { userId: id }, admin)).status === 400 && await zapnuto(), "Správce musí změnu potvrdit");
  over((await post(cesta, { userId: id, potvrzeno: true }, admin)).ok && !await zapnuto()
    && !await sql("SELECT id FROM two_factor WHERE user_id=$1") && relace(await prihlas()), "Správce vypne 2FA, klíč je pryč a stačí heslo");

  // Appka: tytéž hooky s tokenem v hlavičce Authorization, bez cookie.
  let token = bearer(await prihlas())!;
  const appka = async (cesta: string, data: object) => {
    const r = await auth.handler(new Request(base + "/api/auth/two-factor/" + cesta, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: base, Authorization: "Bearer " + token },
      body: JSON.stringify(data),
    }));
    token = bearer(r) ?? token;
    return r;
  };
  const duveraBearer = () => pool.query(`INSERT INTO verification (id, identifier, value, expires_at)
    VALUES ($1, $1, $2, now() + interval '1 day')`, [`trust-device-${randomUUID()}`, id]);
  const pocetDuver = async () => Number((await sql("SELECT count(*) AS n FROM verification WHERE value=$1 AND identifier LIKE 'trust-device-%'")).n);
  const { totpURI } = await (await appka("enable", { password })).json() as { totpURI: string };
  const otpAppky = createOTP(base32.decode(new URL(totpURI).searchParams.get("secret")!));
  await duveraBearer();
  const predZapnutim = zpravy.length;
  over((await appka("verify-totp", { code: await otpAppky.totp() })).ok && await zapnuto()
    && zpravy.length === predZapnutim + 1 && await pocetDuver() === 0, "Token: zapnutí pošle oznámení a zruší důvěru");
  await duveraBearer();
  over((await appka("disable", { password })).ok && !await zapnuto()
    && zpravy.length === predZapnutim + 2 && await pocetDuver() === 0, "Token: vypnutí pošle oznámení a zruší důvěru");
}

async function main() {
  const { a, b, c } = JSON.parse(fixture("setup")).users;
  try {
    await test(a, b, c);
  } finally {
    nastavOdposlechProTesty(null);
    await pool.query("DELETE FROM verification WHERE value=$1 OR identifier=ANY($2::text[])", [a.id, [...pokusy]]);
    fixture("cleanup");
  }
  console.log(`Dvoufázové přihlášení: ${pocet} kontrol v pořádku.`);
}

main().catch((err) => {
  // Nevypisovat těla odpovědí, odkazy ani databázové parametry.
  console.error("Selhalo po", pocet, "kontrolách:", err instanceof ChybaKontroly ? err.message : err instanceof Error ? err.name : "chyba");
  process.exitCode = 1;
}).finally(() => pool.end());
