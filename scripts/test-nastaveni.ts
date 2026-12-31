/** Pouze proti místnímu testovacímu serveru bez odesílání pošty. */
import "./test-guard";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { pool } from "../src/db";
import { migrateSettings } from "../src/scripts/migrate-appka";
import { nastaveniUctu, prihlaseni, sdileni } from "../src/lib/nastaveni";
import { createShare } from "../src/lib/shares";
import { sestavitExport, exportZip } from "../src/lib/ucet-export";

const base = process.env.TEST_BASE_URL || `http://localhost:${process.env.TEST_PORT || 3011}`;
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base) || process.env.RESEND_API_KEY) {
  throw new Error("Nastavení vyžaduje místní server bez RESEND_API_KEY.");
}
const fixture = (action: string) => execFileSync("node", [
  "--env-file=.env.test", "--import", "tsx", "scripts/test-fixtures.ts", action, "nastaveni",
], { encoding: "utf8" });
class Chyba extends Error {}
let pocet = 0;
function over(ok: unknown, zprava: string): asserts ok {
  if (!ok) throw new Chyba(zprava);
  pocet++;
}
type Ucet = { username: string; password: string; id: string };
async function prihlas(u: Ucet) {
  const r = await fetch(base + "/api/auth/sign-in/username", {
    method: "POST", headers: { Origin: base, "Content-Type": "application/json" },
    body: JSON.stringify({ username: u.username, password: u.password }),
  });
  const cookie = r.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
  over(r.ok && cookie, "přihlášení");
  return cookie;
}
function volej(cookie: string, cesta: string, method = "GET", data?: object) {
  const obrazek = data instanceof Uint8Array;
  return fetch(base + cesta, {
    method, redirect: "manual", headers: {
      Origin: base, Cookie: cookie, "Content-Type": obrazek ? "image/jpeg" : "application/json",
    },
    body: obrazek ? new Uint8Array(data) : JSON.stringify(data),
  });
}
const zmen = (cookie: string, data: object) => volej(cookie, "/api/nastaveni", "POST", data);
const fotka = "/api/nastaveni/fotka";
const relace = async (id: string) => (await pool.query("SELECT id, token FROM session WHERE user_id = $1", [id])).rows;

async function test() {
  const { users: { a, b, cizi }, group_id, recipes } = JSON.parse(fixture("setup"));
  const email = `${randomUUID()}@example.test`;
  await pool.query('UPDATE "user" SET email = $1 WHERE id = $2', [email, a.id]);
  const A = await prihlas(a), B = await prihlas(b), C = await prihlas(cizi);
  const [prvni] = await relace(a.id), [ciziRelace] = await relace(b.id);
  over((await zmen("", { akce: "ostatni" })).status === 401, "změna bez přihlášení");
  over((await volej("", fotka)).status === 401, "fotka bez přihlášení");
  over((await zmen(A, { akce: "jmeno", hodnota: "<b>špatně</b>" })).status === 400, "značky ve jménu");
  over((await zmen(A, { akce: "jmeno", hodnota: "Kuchařka" })).ok, "změna jména");
  const vstup = await volej("", "/ucet?co=email");
  over(vstup.status === 307 && new URL(vstup.headers.get("location")!, base).searchParams.get("navrat") === "/nastaveni?co=email",
    "návrat do nastavení po přihlášení");
  const profil = await volej(A, "/nastaveni/profil");
  const html = await profil.text();
  over(profil.ok && html.includes("Kuchařka") && html.includes(a.username) && !html.includes('href="/nastaveni/predplatne"'), "profil a přihlašovací jméno");
  over((await prihlas(a)).length > 0, "po změně zůstalo přihlášení jménem");
  const volby = { jmeno: "Změna", porce: 7, skupina: group_id, obrazovka: false, zvuk: false, pozvanky: false };
  for (const [akce, hodnota] of Object.entries(volby)) {
    over((await zmen(A, { akce, hodnota, userId: b.id })).status === 400, `podvržený účet ${akce}`);
    over((await zmen(A, { akce, hodnota })).ok, `uložení ${akce}`);
  }
  for (const hodnota of [0, -1, 100, 1.5, "12"]) {
    over((await zmen(A, { akce: "porce", hodnota })).status === 400, "neplatný počet porcí");
  }
  over((await zmen(C, { akce: "skupina", hodnota: group_id })).status === 400, "nečlen nenastaví skupinu");
  const client = await pool.connect();
  try {
    await migrateSettings(client);
    await migrateSettings(client);
    // První založení tabulky: člen skupiny si nechá dosavadní výchozí skupinu.
    await client.query("BEGIN");
    try {
      await client.query("DROP TABLE user_settings");
      await migrateSettings(client);
      over((await nastaveniUctu(a.id, client)).group_id === group_id, "stávající člen má po migraci svou skupinu");
    } finally { await client.query("ROLLBACK"); }
  } finally { client.release(); }
  const prefs = await nastaveniUctu(a.id), jine = await nastaveniUctu(b.id);
  over(prefs.servings === 7 && !prefs.invite_emails && !prefs.keep_awake && !prefs.timer_sound && prefs.group_id === group_id, "volby po dvojí migraci");
  over(jine.servings === 4 && jine.invite_emails && jine.keep_awake && jine.timer_sound && jine.group_id === null, "cizí volby");
  const novy = await (await volej(A, "/recepty/novy")).text();
  over(novy.includes('value="7"') && novy.includes("Recept uvidí všichni ve skupině"), "formulář používá porce a skupinu");
  over((await (await volej(A, "/nastaveni/emaily")).text()).includes("Pozvánky do skupin"), "volitelné e-maily");
  over(!(await (await volej(B, "/nastaveni")).text()).includes('href="/nastaveni/emaily"'), "bez skutečné adresy žádná volba");
  // Pozvánku posílá vlastník skupiny uživateli, který si volbu vypnul.
  const cil = `${randomUUID()}@example.test`;
  await pool.query('UPDATE "user" SET email = $1 WHERE id = $2', [cil, cizi.id]);
  over((await zmen(C, { akce: "pozvanky", hodnota: false })).ok, "vypnutí pozvánek");
  const pozvi = () => volej(A, `/api/skupiny/${group_id}/pozvanky`, "POST", { email: cil });
  const bezZpravy = await pozvi();
  over(bezZpravy.ok && (await bezZpravy.json()).emailVysledek === null, "pozvánka bez odeslání");
  over((await zmen(C, { akce: "pozvanky", hodnota: true })).ok, "zapnutí pozvánek");
  const seZpravou = await pozvi();
  over(seZpravou.ok && (await seZpravou.json()).emailVysledek === "jen-log", "pozvánka s odesláním do testovacího logu");

  const jpg = await sharp({ create: { width: 1700, height: 900, channels: 3, background: "white" } }).jpeg().toBuffer();
  over((await volej(A, fotka, "POST", Buffer.from("není obrázek"))).status === 400, "neplatný obrázek");
  over((await volej(A, fotka, "POST", Buffer.alloc(10 * 1024 * 1024 + 1))).status === 413, "velikost fotky");
  over((await volej(A, fotka + "?id=" + b.id, "POST", jpg)).ok, "nahrání vlastní fotky");
  over((await volej(B, fotka + "?id=" + a.id)).status === 404, "cizí účet fotku nečte");
  await volej(B, fotka + "?id=" + a.id, "DELETE");
  const foto = await volej(A, fotka);
  const meta = await sharp(Buffer.from(await foto.arrayBuffer())).metadata();
  over(meta.width === 1600 && meta.format === "webp" && !meta.exif && foto.headers.get("cache-control")?.includes("no-store"), "soukromá fotka po úpravě");
  const data = await sestavitExport(a.id);
  over(JSON.stringify(data.data.nastaveni).includes("profil.webp") && !JSON.stringify(data.data).includes(prvni.token), "export nastavení bez tokenu");
  over(Buffer.from(await new Response(await exportZip(a.id)).arrayBuffer()).includes("fotky/profil.webp"), "fotka v archivu");
  over((await volej(A, fotka, "DELETE")).ok && (await volej(A, fotka)).status === 404, "odebrání vlastní fotky");

  await createShare(recipes.gulas.id, a.id);
  const [odkaz] = (await sdileni(a.id)).odkazy;
  over(odkaz && !(await sdileni(b.id)).odkazy.length, "jen vlastní sdílení");
  over((await zmen(B, { akce: "odkaz", id: odkaz.id })).status === 404, "cizí odkaz");
  over((await zmen(A, { akce: "odkaz", id: odkaz.id })).ok && !(await sdileni(a.id)).odkazy.length, "zrušení odkazu");

  const duvera = randomUUID();
  await pool.query(`INSERT INTO verification(id, identifier, value, expires_at, created_at, updated_at)
    VALUES ($1, $2, $3, now() + interval '1 day', now(), now())`, [duvera, "trust-device-" + randomUUID(), a.id]);
  const odeber = (cookie: string, heslo: string) => zmen(cookie, { akce: "duvera", id: duvera, heslo });
  over((await odeber(B, b.password)).status === 404, "cizí důvěra");
  over((await odeber(A, "chybne")).status === 400, "důvěra vyžaduje správné heslo");
  over((await prihlaseni(a.id, prvni.id)).duvera.length === 1 && (await odeber(A, a.password)).ok
    && !(await prihlaseni(a.id, prvni.id)).duvera.length, "odebrání důvěry");
  const sessions = await relace(a.id);
  const stranka = await (await volej(A, "/nastaveni/zabezpeceni")).text();
  over(stranka.includes("Toto zařízení") && sessions.every(s => !stranka.includes(s.token)) && !stranka.includes(ciziRelace.id), "stránka bez tokenů a cizích relací");
  const odhlas = (id: string) => zmen(A, { akce: "relace", id });
  over((await odhlas(ciziRelace.id)).status === 404 && (await odhlas(prvni.id)).status === 404, "cizí a aktuální relace");
  over((await odhlas(sessions.find(s => s.id !== prvni.id)!.id)).ok && (await relace(a.id)).length === 1, "jedno odhlášení");
  await prihlas(a);
  await prihlas(a);
  const ostatni = await zmen(A, { akce: "ostatni" });
  over(ostatni.ok && JSON.stringify(await ostatni.json()) === '{"ok":true}' && (await relace(a.id)).length === 1
    && (await volej(A, "/nastaveni")).ok && (await volej(B, "/nastaveni")).ok, "ostatní relace jen u vlastního účtu");
  over((await zmen(B, { akce: "skupina", hodnota: group_id })).ok, "volba skupiny členem");
  await pool.query("DELETE FROM group_members WHERE group_id = $1 AND user_id = $2", [group_id, b.id]);
  over((await nastaveniUctu(b.id)).group_id === null, "po zániku členství je recept soukromý");
  over((await zmen(A, { akce: "skupina", hodnota: null })).ok && (await nastaveniUctu(a.id)).group_id === null, "návrat k soukromým receptům");
}

test().then(() => console.log(`Nastavení: ${pocet} kontrol v pořádku.`)).catch(err => {
  console.error("Selhalo po", pocet, "kontrolách", err instanceof Chyba ? err.message : "chyba testu");
  process.exitCode = 1;
}).finally(async () => {
  await pool.query(`DELETE FROM verification WHERE value IN (SELECT id FROM "user" WHERE username = 't_nastaveni_a')`);
  fixture("cleanup");
  await pool.end();
});
