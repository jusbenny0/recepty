/** scripts/test-platby.sh (server bez klíčů a se zkušebními klíči proti místní náhradě Stripe) */
import "./test-guard";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import Stripe from "stripe";
import { pool } from "../src/db";
import { zpracovatWebhook } from "../src/lib/platby";
import { platbyRezim } from "../src/lib/platby-config";
import { computeRecipeAccess } from "../src/lib/recipe-access";
import { migratePlatby } from "../src/scripts/migrate-appka";
import { nahradaStripe, type Obj } from "./test-platby-stripe";

const rezim = process.argv[2];
const base = process.env.TEST_BASE_URL || `http://localhost:${process.env.TEST_PORT || 3011}`;
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base)) throw new Error("Test potřebuje místní server.");

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) throw new Error(`Selhalo: ${name}`);
  passed++;
  console.log(`  ok   ${name}`);
}
type User = { id: string; username: string; password: string };
const fixture = (action: string) => execFileSync("node",
  ["--env-file=.env.test", "--import", "tsx", "scripts/test-fixtures.ts", action, "platby"],
  { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
async function login({ username, password }: User) {
  const res = await fetch(base + "/api/auth/sign-in/username", {
    method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: JSON.stringify({ username, password }),
  });
  const cookie = res.headers.getSetCookie().map((s) => s.split(";")[0]).join("; ");
  if (!cookie || !res.ok) throw new Error(`Přihlášení selhalo (${res.status}).`);
  return (path: string, method = "GET", data?: unknown) => fetch(base + path, {
    method, redirect: "manual",
    headers: { Cookie: cookie, Origin: base, ...(data instanceof FormData ? {} : { "Content-Type": "application/json" }) },
    body: data === undefined ? undefined : data instanceof FormData ? data : JSON.stringify(data),
  });
}
type Call = Awaited<ReturnType<typeof login>>;
const text = async (r: Promise<Response>) => (await r).text();
const stav = async (r: Promise<Response>) => (await r).status;
const q = async <T = Obj>(sql: string, p: unknown[] = []) => (await pool.query(sql, p)).rows as T[];

function cisté() {
  const env = { ...process.env };
  const s = (klic?: string, wh?: string, platby?: string) => {
    process.env.STRIPE_SECRET_KEY = klic ?? "";
    process.env.STRIPE_WEBHOOK_SECRET = wh ?? "";
    process.env.PLATBY = platby ?? "";
    return platbyRezim();
  };
  check("bez klíčů vypnuto", s() === null);
  check("jen jeden klíč nestačí", s("sk_test_x") === null && s(undefined, "whsec_x") === null);
  check("zkušební klíč", s("sk_test_x", "whsec_x") === "zkusebni" && s("rk_test_x", "whsec_x") === "zkusebni");
  check("ostrý klíč sám nic nespustí", s("sk_live_x", "whsec_x") === null && s("sk_live_x", "whsec_x", "ano") === null);
  check("ostrý klíč s PLATBY=ostre", s("sk_live_x", "whsec_x", "ostre") === "ostre");
  check("neznámý klíč vypnuto", s("neco", "whsec_x", "ostre") === null);
  process.env = env;

  const r = { user_id: "o", visibility: "private", group_id: null, deleted_at: null };
  const bez = computeRecipeAccess(r, { id: "o" }, false, null, false, false);
  check("bez práva psát: čte a maže, neupravuje ani nekopíruje", bez.canView && bez.canDelete && !bez.canEdit && !bez.canCopy);
  check("správce aplikace bez omezení", computeRecipeAccess(r, { id: "o", isAdmin: true }, false, null, false, false).canEdit);
  check("úpravy cizího receptu se nemění",
    computeRecipeAccess({ ...r, group_id: 1, visibility: "group" }, { id: "e" }, true, null, false, false).canEdit);
}

async function vypnuto() {
  cisté();
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await migratePlatby(c);
    await migratePlatby(c);
    check("migrace jde pustit opakovaně", true);
  } finally {
    await c.query("ROLLBACK");
    c.release();
  }
  const f = JSON.parse(fixture("setup"));
  try {
    await q('UPDATE "user" SET is_admin=true WHERE id=$1', [f.users.a.id]);
    const admin = await login(f.users.a);
    check("nabídka, správa i Předplatné neexistují", (await stav(admin("/nabidka"))) === 404
      && (await stav(admin("/admin/nabidka"))) === 404 && (await stav(admin("/nastaveni/predplatne"))) === 404);
    check("v Nastavení a ve Správě není odkaz", !(await text(admin("/nastaveni"))).includes("/nastaveni/predplatne")
      && !(await text(admin("/admin"))).includes("/admin/nabidka"));
    check("API plateb neexistuje", (await stav(admin("/api/platby/pokladna", "POST", { nabidkaId: 1, souhlas: true }))) === 404
      && (await stav(admin("/api/platby/portal", "POST"))) === 404
      && (await stav(admin("/api/admin/nabidky", "POST", {}))) === 404
      && (await stav(fetch(base + "/api/platby/webhook", { method: "POST", body: "{}" }))) === 404);
    await q('UPDATE "user" SET predplatne_zdarma=true WHERE id=$1', [f.users.b.id]);
    const clen = await login(f.users.b);
    check("předplatné zdarma je v Nastavení i bez plateb", (await stav(clen("/nastaveni/predplatne"))) === 200
      && (await text(clen("/nastaveni/predplatne"))).includes("Předplatné je aktivní")
      && (await text(clen("/nastaveni"))).includes("/nastaveni/predplatne"));
    await q("INSERT INTO platby_zakaznici (user_id, zkusebni, stripe_customer) VALUES ($1,false,'cus_bez_naroku')", [f.users.b.id]);
    check("bez klíčů se před smazáním ověří i ostrý zákazník bez nároku",
      (await stav(clen("/api/ucet/smazat", "POST", { heslo: f.users.b.password }))) === 409
      && (await q('SELECT 1 FROM "user" WHERE id=$1', [f.users.b.id])).length === 1);
    check("předplatné zdarma jednoho účtu nevidí druhý", (await stav(admin("/nastaveni/predplatne"))) === 404);
  } finally {
    fixture("cleanup");
  }
}

async function zapnuto() {
  const port = Number(new URL(process.env.STRIPE_API_BASE!).port);
  const brana = nahradaStripe(port);
  const s = brana.stav;
  await brana.start();
  const podpisy = new Stripe("sk_test_nahrada").webhooks;
  const posli = (type: string, object: Obj, o: { secret?: string; livemode?: boolean; podpis?: string | null } = {}) => {
    const payload = JSON.stringify({ id: brana.id("evt"), object: "event", type, livemode: !!o.livemode, data: { object } });
    const podpis = o.podpis !== undefined ? o.podpis
      : podpisy.generateTestHeaderString({ payload, secret: o.secret ?? "whsec_nahrada" });
    return fetch(base + "/api/platby/webhook", {
      method: "POST", body: payload, headers: podpis ? { "stripe-signature": podpis } : {},
    });
  };
  const ted = () => Math.floor(Date.now() / 1000);
  const DEN = 86400;

  const f = JSON.parse(fixture("setup"));
  const { a, b, cizi } = f.users as Record<"a" | "b" | "cizi", User>;
  const gulas = f.recipes.gulas.id as number;
  const uklid = async () => {
    await q("DELETE FROM naroky WHERE nabidka_id IN (SELECT id FROM nabidky WHERE nazev LIKE 'Test %')");
    await q("DELETE FROM nabidky WHERE nazev LIKE 'Test %'");
    await q("DELETE FROM platby_start");
  };
  try {
    await uklid();
    await q('UPDATE "user" SET is_admin=true WHERE id=$1', [a.id]);
    await q(`UPDATE "user" SET email=id || '@example.com' WHERE id=$1`, [cizi.id]);
    const [{ tag_id }] = await q<{ tag_id: number }>(
      "UPDATE tags SET je_sekce=true WHERE owner_id=$1 AND key='tfix' RETURNING id AS tag_id", [a.id]);
    const [{ id: sekce }] = await q<{ id: number }>(
      "INSERT INTO collections (tag_id, owner_id, name) VALUES ($1,$2,'Test sekce') RETURNING id", [tag_id, a.id]);
    const [{ id: cizi_tag }] = await q<{ id: number }>("SELECT id FROM tags WHERE owner_id=$1 AND key='tfix'", [b.id]);
    const [{ id: ciziSekce }] = await q<{ id: number }>(
      "INSERT INTO collections (tag_id, owner_id, name) VALUES ($1,$2,'Test cizí') RETURNING id", [cizi_tag, b.id]);

    const admin = await login(a);
    const clen = await login(b);
    const kupec = await login(cizi);
    const vidi = async (u: Call = kupec) => (await stav(u(`/api/recipes/${gulas}`))) === 200;

    // ── Správa nabídky ──
    const zaklad = { popis: "", cena_kc: 100, zkusebni_dny: 0, psani: false, zapnuto: true, sekce: [sekce] };
    const nova = async (data: Obj) => {
      const res = await admin("/api/admin/nabidky", "POST", { ...zaklad, ...data });
      if (res.status !== 201) throw new Error(`Nabídka: ${res.status} ${await res.text()}`);
      return (await res.json()).id as number;
    };
    check("nabídku zakládá jen správce", (await stav(clen("/api/admin/nabidky", "POST", { ...zaklad, nazev: "Test x", obdobi: "mesic" }))) === 404
      && (await stav(clen("/admin/nabidka"))) === 404);
    for (const [co, data] of [
      ["cizí sekce", { sekce: [ciziSekce] }], ["nízká cena", { cena_kc: 1 }], ["zapnutá bez obsahu", { sekce: [] }],
      ["konec před začátkem", { prodej_od: "2030-02-02", prodej_do: "2030-01-01" }], ["neplatné období", { obdobi: "tyden" }],
    ] as const) {
      check(`správa odmítne: ${co}`, (await stav(admin("/api/admin/nabidky", "POST", { ...zaklad, nazev: "Test x", obdobi: "mesic", ...data }))) === 400);
    }
    check("odmítnutá nabídka nezůstala", !(await q("SELECT 1 FROM nabidky WHERE nazev='Test x'")).length);
    const mesic = await nova({ nazev: "Test měsíc", obdobi: "mesic", zkusebni_dny: 7 });
    const sezona = await nova({ nazev: "Test sezóna", obdobi: "jednorazove", cena_kc: 120 });
    const vypnuta = await nova({ nazev: "Test vypnutá", obdobi: "rok", zapnuto: false });
    const probehla = await nova({ nazev: "Test proběhlá", obdobi: "jednorazove", prodej_do: "2020-01-01" });
    const stranka = await text(kupec("/nabidka"));
    check("nabídka ukazuje zapnuté v prodeji a zkušební režim", stranka.includes("Test měsíc") && stranka.includes("Test sezóna")
      && !stranka.includes("Test vypnutá") && !stranka.includes("Test proběhlá") && stranka.includes("Zkušební režim"));
    check("Správa nabídky se zobrazí správci", (await text(admin("/admin/nabidka"))).includes("Test vypnutá"));
    check("v Nastavení je Předplatné", (await text(kupec("/nastaveni"))).includes("/nastaveni/predplatne"));

    // ── Pokladna ──
    const kup = (nabidkaId: number, souhlas = true, u: Call = kupec) => u("/api/platby/pokladna", "POST", { nabidkaId, souhlas });
    check("bez souhlasu se neplatí", (await stav(kup(mesic, false))) === 400);
    check("vypnutou ani proběhlou nabídku koupit nejde", (await stav(kup(vypnuta))) === 404 && (await stav(kup(probehla))) === 404);
    check("před koupí recept nevidí", !(await vidi()));
    check("pokladna vrátí adresu brány", (await (await kup(mesic)).json()).url === "https://pokladna.test/x");
    const posledni = () => [...s.sessions.values()].at(-1)!;
    const prvniPokladna = posledni();
    await kup(sezona);
    const jednorazova = posledni();
    const soubezne = await Promise.all([kup(mesic), kup(mesic)]);
    check("souběžné pokladny ponechají jen poslední předplatné a jednorázovou koupi",
      soubezne.every(r => r.ok) && prvniPokladna.status === "expired" && jednorazova.status === "open"
      && [...s.sessions.values()].filter(x => x.mode === "subscription" && x.status === "open").length === 1);
    const smazSekci = () => admin(`/api/sekce/${sekce}`, "DELETE");
    check("objednanou sekci nelze smazat ani před webhookem", await stav(smazSekci()) === 409);
    const pokladna = posledni();
    const cena = pokladna.line_items["0"].price_data;
    check("cena, měna, období a zkušební doba z nabídky", cena.unit_amount === "10000" && cena.currency === "czk"
      && cena.recurring.interval === "month" && pokladna.subscription_data.trial_period_days === "7");
    const zakaznik = pokladna.customer as string;

    const predplatne = (o: Obj = {}) => {
      const sub: Obj = {
        id: brana.id("sub"), object: "subscription", customer: zakaznik, status: "active", cancel_at_period_end: false,
        cancel_at: null, ended_at: null, latest_invoice: brana.id("in"), metadata: { nabidka_id: String(mesic) },
        items: { data: [{ current_period_start: ted() - DEN, current_period_end: ted() + 30 * DEN }] }, ...o,
      };
      s.subscriptions.set(sub.id, sub);
      return sub;
    };
    const radky = (id: string) => q("SELECT * FROM naroky WHERE stripe_id=$1", [id]);
    check("návrat ze stránky brány nárok nedává", (await stav(kupec("/nastaveni/predplatne"))) === 200 && !(await vidi()));

    // ── Webhook: podpis ──
    let sub = predplatne();
    Object.assign(pokladna, { status: "complete", subscription: sub.id, payment_status: "paid" });
    check("bez podpisu ani s cizím podpisem nic",
      (await stav(posli("checkout.session.completed", { id: pokladna.id }, { podpis: null }))) === 400
      && (await stav(posli("checkout.session.completed", { id: pokladna.id }, { secret: "whsec_cizi" }))) === 400
      && !(await radky(sub.id)).length);
    await posli("checkout.session.completed", { id: pokladna.id }, { livemode: true });
    check("ostrá událost se ve zkušebním režimu nezapíše", !(await radky(sub.id)).length);

    // ── Nárok a host ──
    check("ověřený webhook přijat", (await stav(posli("checkout.session.completed", { id: pokladna.id }))) === 200);
    const uprav = (zmena: Obj) => admin(`/api/admin/nabidky/${mesic}`, "PUT",
      { ...zaklad, nazev: "Test měsíc", obdobi: "mesic", zkusebni_dny: 7, ...zmena });
    for (const zmena of [{ cena_kc: 200 }, { obdobi: "rok" }, { sekce: [], zapnuto: false }, { psani: true }]) {
      const odpoved = await uprav(zmena);
      check(`objednaná nabídka chrání ${Object.keys(zmena)[0]}`, odpoved.status === 409 && (await odpoved.text()).includes("založte novou"));
    }
    check("popis objednané nabídky lze upravit", await stav(uprav({ popis: "Nový popis" })) === 200);
    check("předplatitel recept vidí v detailu, seznamu i sekci", (await vidi())
      && (await text(kupec("/api/recipes"))).includes("Testovací recept") && (await text(kupec(`/api/sekce/${sekce}`))).includes("Test sekce"));
    const uprava = () => { const d = new FormData(); d.set("title", "Upraveno"); return d; };
    check("s nárokem jen čte", (await stav(kupec(`/api/recipes/${gulas}`, "PATCH", uprava()))) === 403
      && (await stav(kupec(`/api/recipes/${gulas}`, "DELETE"))) === 403
      && (await stav(kupec(`/api/recipes/${gulas}/share`, "POST", {}))) === 403);
    const [prvni] = await radky(sub.id);
    check("do konce období a rezerva", Math.abs(prvni.plati_do.getTime() / 1000 - (sub.items.data[0].current_period_end + 7 * DEN)) < 2);
    for (let i = 0; i < 3; i++) await posli("checkout.session.completed", { id: pokladna.id });
    await posli("customer.subscription.created", { id: sub.id });
    check("opakované doručení nepřidá druhý nárok", (await radky(sub.id)).length === 1);
    check("Předplatné ukazuje další platbu", (await text(kupec("/nastaveni/predplatne"))).includes("Další"));
    check("druhé předplatné nejde koupit", (await stav(kup(mesic))) === 409);
    check("zákaznický portál", (await (await kupec("/api/platby/portal", "POST")).json()).url.endsWith(zakaznik));
    check("portál bez plateb není", (await stav(clen("/api/platby/portal", "POST"))) === 404);
    await q("UPDATE naroky SET zkusebni=false WHERE stripe_id=$1", [sub.id]);
    check("nárok z jiného režimu neplatí", !(await vidi()));
    await q("UPDATE naroky SET zkusebni=true WHERE stripe_id=$1", [sub.id]);

    await q("UPDATE collections SET available_until=now() - interval '1 day' WHERE id=$1", [sekce]);
    check("předplatné se řídí dostupností sekce", !(await vidi()));
    await q("UPDATE collections SET available_until=NULL WHERE id=$1", [sekce]);

    // ── Zrušení a neúspěšná platba ──
    Object.assign(sub, { cancel_at_period_end: true });
    await posli("customer.subscription.updated", { id: sub.id });
    let [radek] = await radky(sub.id);
    check("zrušené doběhne přesně do konce období", (await vidi()) && radek.konci
      && Math.abs(radek.plati_do.getTime() / 1000 - sub.items.data[0].current_period_end) < 2);

    Object.assign(sub, { cancel_at_period_end: false, status: "past_due" });
    sub.items.data[0] = { current_period_start: ted() - DEN, current_period_end: ted() + 29 * DEN };
    const faktura = { id: sub.latest_invoice, parent: { subscription_details: { subscription: sub.id } } };
    const payload = JSON.stringify({ type: "invoice.payment_failed", livemode: false, data: { object: faktura } });
    const podpis = podpisy.generateTestHeaderString({ payload, secret: "whsec_nahrada" });
    const puvodniFetch = globalThis.fetch;
    const klic = process.env.RESEND_API_KEY;
    let pokusy = 0;
    try {
      process.env.RESEND_API_KEY = "nahrada";
      globalThis.fetch = async () => { pokusy++; return new Response(null, { status: 503 }); };
      const chyba = await zpracovatWebhook(payload, podpis).then(() => false, () => true);
      check("selhání e-mailu vyžádá opakování a neoznačí fakturu",
        chyba && pokusy === 1 && (await radky(sub.id))[0].stav === "past_due" && !(await radky(sub.id))[0].upozorneno);
    } finally {
      globalThis.fetch = puvodniFetch;
      if (klic === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = klic;
    }
    await posli("invoice.payment_failed", faktura);
    await posli("invoice.payment_failed", faktura);
    [radek] = await radky(sub.id);
    check("neúspěšná platba: přístup po dobu rezervy", (await vidi())
      && Math.abs(radek.plati_do.getTime() / 1000 - (sub.items.data[0].current_period_start + 7 * DEN)) < 2);
    const log = readFileSync(`${process.env.TMPDIR || "/tmp"}/recepty-test-server-${new URL(base).port}.log`, "utf8");
    check("e-mail o neúspěšné platbě jen jednou", radek.upozorneno === faktura.id && log.split("neuspesnaPlatba").length === 2);
    sub.items.data[0].current_period_start = ted() - 8 * DEN;
    await posli("customer.subscription.updated", { id: sub.id });
    check("po rezervě konec", !(await vidi()));

    Object.assign(sub, { status: "canceled", ended_at: ted() });
    await posli("customer.subscription.deleted", { id: sub.id });
    // Opožděná stará událost nese „active“, ale rozhoduje aktuální stav u brány.
    await posli("customer.subscription.updated", { id: sub.id, status: "active" });
    await posli("invoice.paid", faktura);
    check("přeházené pořadí nárok neobnoví", !(await vidi()) && (await radky(sub.id))[0].stav === "canceled");

    // ── Vrácení platby u předplatného ──
    await kup(mesic);
    check("zkušební doba jen napoprvé", !posledni().subscription_data.trial_period_days);
    sub = predplatne();
    await posli("customer.subscription.created", { id: sub.id });
    const platba = (faktura: string, o: Obj = {}) => {
      const ch = { id: brana.id("ch"), payment_intent: brana.id("pi"), refunded: true, ...o };
      s.charges.set(ch.id, ch);
      s.invoicePayments.push({ pi: ch.payment_intent, invoice: faktura });
      s.invoices.set(faktura, { id: faktura, parent: { subscription_details: { subscription: sub.id } } });
      return ch;
    };
    await posli("charge.refunded", { id: platba(sub.latest_invoice, { refunded: false }).id });
    check("částečné vrácení nárok nechá", await vidi());
    await posli("charge.refunded", { id: platba(brana.id("in_stara")).id });
    check("vrácení starší faktury nárok nechá", await vidi());
    const vraceni = platba(sub.latest_invoice);
    s.chybaZruseni = true;
    sub.status = "trialing";
    check("ověření faktury a zrušení proběhnou v jedné transakci",
      await stav(posli("charge.refunded", { id: vraceni.id })) === 500 && (await radky(sub.id))[0].stav === "active");
    s.chybaZruseni = false;
    sub.status = "active";
    check("vrácení přijato", (await stav(posli("charge.refunded", { id: vraceni.id }))) === 200);
    check("vrácení platby ukončí nárok i předplatné", !(await vidi()) && s.subscriptions.get(sub.id)!.status === "canceled");
    Object.assign(s.subscriptions.get(sub.id)!, { status: "active", ended_at: null });
    await posli("customer.subscription.updated", { id: sub.id });
    check("pozdější událost vrácené neobnoví", !(await vidi()));
    Object.assign(s.subscriptions.get(sub.id)!, { status: "canceled", ended_at: ted() });

    // ── Předplatné zdarma od správce ──
    {
      const zapnute = (await q<{ id: number }>("UPDATE nabidky SET zapnuto=false WHERE zapnuto AND nazev LIKE 'Test %' RETURNING id")).map((r) => r.id);
      await q('UPDATE "user" SET predplatne_zdarma=true WHERE id=$1', [cizi.id]);
      check("předplatné zdarma neotevře sekci mimo zapnutou nabídku", !(await vidi()));
      await q("UPDATE nabidky SET zapnuto=true WHERE id=ANY($1)", [zapnute]);
      const strankaZdarma = await text(kupec("/nabidka"));
      check("účet zdarma nemá placené předplatné na stránce ani v pokladně",
        !strankaZdarma.includes("Test měsíc") && strankaZdarma.includes("Test sezóna") && await stav(kup(mesic)) === 409);
      check("předplatné zdarma otevře sekci ze zapnuté nabídky", await vidi());
      await q('UPDATE "user" SET predplatne_zdarma=false WHERE id=$1', [cizi.id]);
      check("po odebrání předplatného zdarma přístup skončí", !(await vidi()));
    }

    // ── Jednorázová sekce ──
    const jednorazove = async (o: Obj = {}) => {
      const res = await kup(sezona);
      if (res.status !== 200) throw new Error(`Pokladna: ${res.status}`);
      const session = posledni();
      const ch = { id: brana.id("ch"), payment_intent: brana.id("pi"), refunded: false, ...o };
      s.charges.set(ch.id, ch);
      s.paymentIntents.set(ch.payment_intent, { id: ch.payment_intent, latest_charge: ch.id });
      Object.assign(session, { payment_intent: ch.payment_intent });
      return { session, ch };
    };
    let k = await jednorazove({ refunded: true });
    Object.assign(k.session, { payment_status: "paid" });
    await posli("charge.refunded", { id: k.ch.id });
    await posli("checkout.session.completed", { id: k.session.id });
    check("vrácení dřív než dokončení: nárok nevznikne platný", !(await vidi()));
    k = await jednorazove();
    check("jednorázová platí jednou, bez období", k.session.mode === "payment" && !k.session.line_items["0"].price_data.recurring);
    await posli("checkout.session.completed", { id: k.session.id });
    check("nezaplacená pokladna nárok nedá", !(await vidi()));
    k.session.payment_status = "paid";
    k.session.metadata.sekce = `${sekce},2147483647`;
    check("neúplný zápis sekcí webhook nepotvrdí", await stav(posli("checkout.session.completed", { id: k.session.id })) === 500
      && !(await radky(k.session.id)).length);
    k.session.metadata.sekce = String(sekce);
    await posli("checkout.session.async_payment_succeeded", { id: k.session.id });
    await posli("checkout.session.completed", { id: k.session.id });
    check("zaplacená sekce je dostupná, jeden nárok", (await vidi()) && (await radky(k.session.id)).length === 1);
    check("prodanou sekci nelze smazat a nárok zůstane", await stav(smazSekci()) === 409 && await vidi());
    await q("UPDATE collections SET available_until=now() - interval '1 day' WHERE id=$1", [sekce]);
    await q("UPDATE nabidky SET prodej_do='2020-01-01' WHERE id=$1", [sezona]);
    check("po sezóně zůstane kupujícímu natrvalo", (await vidi()) && (await text(kupec(`/api/sekce/${sekce}`))).includes("Testovací recept"));
    check("po sezóně se neprodává", (await stav(kup(sezona))) === 404);
    await q("UPDATE nabidky SET prodej_do=NULL WHERE id=$1", [sezona]);
    check("koupené znovu neprodá", (await stav(kup(sezona))) === 409);
    await q("UPDATE collections SET available_until=NULL WHERE id=$1", [sekce]);
    k.ch.refunded = true;
    await posli("charge.refunded", { id: k.ch.id });
    await posli("checkout.session.completed", { id: k.session.id });
    check("vrácení jednorázové platby ukončí nárok natrvalo", !(await vidi()));

    // ── Zdarma ──
    const zdarma = await nova({ nazev: "Test zdarma", obdobi: "zdarma", cena_kc: 0 });
    check("volná sekce je pro každého přihlášeného, jen ke čtení", (await vidi())
      && (await stav(kupec(`/api/recipes/${gulas}`, "PATCH", uprava()))) === 403);
    check("volnou nabídku koupit nejde", (await stav(kup(zdarma))) === 404);
    await q("UPDATE nabidky SET prodej_od=current_date+2 WHERE id=$1", [zdarma]);
    check("budoucí volná nabídka nedá přístup", !(await vidi()));
    await q("UPDATE nabidky SET prodej_od=NULL, prodej_do=current_date-2 WHERE id=$1", [zdarma]);
    check("skončená volná nabídka nedá přístup", !(await vidi()));
    await q("UPDATE nabidky SET zapnuto=false WHERE id=$1", [zdarma]);
    check("vypnutá volná sekce zmizí", !(await vidi()));

    // ── Psaní ──
    const recept = () => { const d = new FormData(); d.set("title", "Můj"); d.set("instructions", "Uvařit."); d.set("ingredients", JSON.stringify([{ name: "mouka", amount: "1", unit: "kg" }])); return d; };
    const zalozi = () => stav(kupec("/api/recipes", "POST", recept()));
    check("bez nabídky s psaním píše každý", (await zalozi()) === 201);
    const [{ id: muj }] = await q<{ id: number }>("SELECT id FROM recipes WHERE user_id=$1 AND title='Můj'", [cizi.id]);
    await nova({ nazev: "Test budoucí", obdobi: "mesic", psani: true, prodej_od: "2099-01-01" });
    await nova({ nazev: "Test minulá", obdobi: "rok", psani: true, prodej_do: "2020-01-01" });
    check("mimo prodej nezačne omezení psaní", !(await q("SELECT 1 FROM platby_start")).length);
    const psani = await nova({ nazev: "Test psaní", obdobi: "mesic", psani: true });
    check("dosavadní účet píše dál", (await zalozi()) === 201);
    await q('UPDATE "user" SET created_at=now() + interval \'1 minute\' WHERE id=$1', [cizi.id]);
    await q("UPDATE nabidky SET prodej_do=current_date-2 WHERE id=$1", [psani]);
    check("po skončení prodeje smí psát i nový účet", await zalozi() === 201);
    await q("UPDATE nabidky SET prodej_do=NULL WHERE id=$1", [psani]);
    await q("UPDATE nabidky SET zapnuto=true, psani=true WHERE id=$1", [zdarma]);
    check("nový účet bez nároku nezaloží", (await zalozi()) === 403 && (await text(kupec("/recepty/novy"))).includes("jen s předplatným"));
    check("vlastní čte, exportuje, neupravuje", (await stav(kupec(`/api/recipes/${muj}`))) === 200
      && (await stav(kupec("/api/ucet/export"))) === 200 && (await stav(kupec(`/api/recipes/${muj}`, "PATCH", uprava()))) === 403);
    const [vlastni] = await q<{ id: number }>("INSERT INTO groups (name, created_by) VALUES ('Test obchvat',$1) RETURNING id", [cizi.id]);
    await q("INSERT INTO group_members (group_id, user_id, role) VALUES ($1,$2,'owner')", [vlastni.id, cizi.id]);
    check("vlastní nová skupina omezení neobejde", (await zalozi()) === 403);
    await q("DELETE FROM groups WHERE id=$1", [vlastni.id]);
    await q("INSERT INTO group_members (group_id, user_id, role) VALUES ($1,$2,'member')", [f.group_id, cizi.id]);
    check("člen dosavadní skupiny píše", (await zalozi()) === 201);
    await q("DELETE FROM group_members WHERE group_id=$1 AND user_id=$2", [f.group_id, cizi.id]);
    sub = predplatne({ metadata: { nabidka_id: String(psani) } });
    await posli("customer.subscription.created", { id: sub.id });
    check("s předplatným s psaním píše a upravuje", (await zalozi()) === 201
      && (await stav(kupec(`/api/recipes/${muj}`, "PATCH", uprava()))) === 200);

    // ── Smazání účtu ──
    const smaz = () => kupec("/api/ucet/smazat", "POST", { heslo: cizi.password });
    s.vypadek = true;
    check("když předplatné nejde ukončit, účet zůstane", (await stav(smaz())) === 409
      && (await q('SELECT 1 FROM "user" WHERE id=$1', [cizi.id])).length === 1);
    s.vypadek = false;
    s.chybaUkonceni = true;
    check("při chybě ukončení pokladny účet zůstane", await stav(smaz()) === 409 && jednorazova.status === "open");
    s.chybaUkonceni = false;
    check("smazání účtu ukončí předplatné", (await stav(smaz())) === 200 && s.subscriptions.get(sub.id)!.status === "canceled");
    check("smazání ukončí všechny otevřené pokladny", ![...s.sessions.values()].some(x => x.status === "open"));
    check("událost po smazání účtu nic nezapíše", (await stav(posli("customer.subscription.deleted", { id: sub.id }))) === 200
      && !(await radky(sub.id)).length);
  } finally {
    await uklid();
    fixture("cleanup");
    await brana.stop();
  }
}

(async () => {
  try {
    if (rezim === "vypnuto") await vypnuto();
    else if (rezim === "zapnuto") await zapnuto();
    else throw new Error("Použití: bash scripts/test-platby.sh");
    console.log(`test-platby (${rezim}): ${passed} kontrol prošlo`);
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
