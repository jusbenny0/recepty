/**
 * Placené přístupy: nabídky, pokladna a portál Stripe, webhook. Nárok vzniká jen z ověřeného webhooku;
 * o přístupu rozhoduje jen recipe-access.ts.
 *
 * Opakované a přeházené doručení: z události se bere jen identifikátor. Aktuální stav se vždy načte
 * ze Stripe pod zámkem a zapíše celý, takže na pořadí ani počtu doručení nezáleží.
 */
import Stripe from "stripe";
import type { PoolClient } from "pg";
import { pool } from "@/db";
import { platbyRezim, prodejnaSql } from "@/lib/platby-config";
import { resolveAuthBaseUrl } from "@/lib/auth-origins";
import { inTx, SkupinaChyba } from "@/lib/skupiny";
import { maSkutecnyEmail, posliEmail } from "@/lib/email";
import { emailNeuspesnaPlatba } from "@/lib/email-sablony";

/** Po konci zaplaceného období (opakování platby) zůstane přístup ještě tolik dní. */
export const REZERVA_DNI = 7;

export type Obdobi = "zdarma" | "mesic" | "rok" | "jednorazove";
export interface Nabidka {
  id: number;
  nazev: string;
  popis: string;
  cena_kc: number;
  obdobi: Obdobi;
  zkusebni_dny: number;
  psani: boolean;
  prodej_od: string | null;
  prodej_do: string | null;
  zapnuto: boolean;
  prodejna: boolean;
  sekce: { id: number; name: string }[];
}

const missing = () => new SkupinaChyba(404, "not_found", "Nabídka nebyla nalezena.");
const invalid = (msg: string) => new SkupinaChyba(400, "bad_request", msg);

function rezim() {
  const r = platbyRezim();
  if (!r) throw new SkupinaChyba(404, "not_found", "Stránka nebyla nalezena.");
  return { zkusebni: r === "zkusebni" };
}

export function stripe(): Stripe {
  rezim();
  const klic = process.env.STRIPE_SECRET_KEY!.trim();
  // Místní náhrada pro testy: jen se zkušebním klíčem a jen na vlastní počítač.
  const nahrada = /^http:\/\/127\.0\.0\.1:(\d+)$/.exec(process.env.STRIPE_API_BASE ?? "");
  return new Stripe(klic, nahrada && platbyRezim() === "zkusebni"
    ? { host: "127.0.0.1", port: Number(nahrada[1]), protocol: "http", maxNetworkRetries: 0, telemetry: false }
    : { telemetry: false });
}

async function zajistiStart(zkusebni: boolean) {
  await pool.query(
    `INSERT INTO platby_start (zkusebni) SELECT $1 WHERE EXISTS
       (SELECT 1 FROM nabidky o WHERE ${prodejnaSql} AND psani AND obdobi IN ('mesic','rok'))
     ON CONFLICT (zkusebni) DO NOTHING`, [zkusebni]);
}

export async function listOffers(): Promise<Nabidka[]> {
  await zajistiStart(rezim().zkusebni);
  return nactiNabidky(pool);
}

async function nactiNabidky(db: Pick<PoolClient, "query">) {
  const { rows } = await db.query<Nabidka>(
    `SELECT o.id, o.nazev, o.popis, o.cena_kc, o.obdobi, o.zkusebni_dny, o.psani,
            to_char(o.prodej_od, 'YYYY-MM-DD') AS prodej_od, to_char(o.prodej_do, 'YYYY-MM-DD') AS prodej_do, o.zapnuto,
            ${prodejnaSql} AS prodejna,
            coalesce((SELECT json_agg(json_build_object('id', c.id, 'name', c.name) ORDER BY c.name, c.id)
              FROM nabidka_sekce ns JOIN collections c ON c.id = ns.collection_id WHERE ns.nabidka_id = o.id), '[]') AS sekce
     FROM nabidky o ORDER BY array_position(ARRAY['zdarma','mesic','rok','jednorazove'], o.obdobi), o.cena_kc, o.id`);
  return rows;
}

/** Sekce, které jde do nabídky zařadit: jen sekce správců, cizí obsah se neprodává. */
export async function sekceProNabidku() {
  return (await pool.query<{ id: number; name: string }>(
    `SELECT c.id, c.name FROM collections c JOIN "user" u ON u.id = c.owner_id WHERE u.is_admin ORDER BY c.name, c.id`)).rows;
}

const datum = (v: unknown) => {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string" || !/^\d{4}-\d\d-\d\d$/.test(v) || new Date(v + "T00:00:00Z").toISOString().slice(0, 10) !== v) {
    throw invalid("Zkontrolujte datum prodeje.");
  }
  return v;
};
const cele = (v: unknown, min: number, max: number, msg: string) => {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) throw invalid(msg);
  return v;
};

/** Založí (bez id) nebo upraví nabídku. Nabídky se nemažou, jen vypínají: odkazují na ně nároky. */
export async function ulozitNabidku(body: Record<string, unknown>, id?: number): Promise<number> {
  const { zkusebni } = rezim();
  const nazev = typeof body.nazev === "string" ? body.nazev.replace(/\s+/g, " ").trim() : "";
  const popis = typeof body.popis === "string" ? body.popis.trim() : "";
  if (!nazev || nazev.length > 80 || nazev.includes("\0")) throw invalid("Napište název do 80 znaků.");
  if (popis.length > 500 || popis.includes("\0")) throw invalid("Zkraťte popis na 500 znaků.");
  const obdobi = body.obdobi as Obdobi;
  if (!["zdarma", "mesic", "rok", "jednorazove"].includes(obdobi)) throw invalid("Vyberte období.");
  const predplatne = obdobi === "mesic" || obdobi === "rok";
  const cena = obdobi === "zdarma" ? 0 : cele(body.cena_kc, 15, 100000, "Cena je od 15 do 100 000 Kč.");
  const dny = predplatne ? cele(body.zkusebni_dny ?? 0, 0, 90, "Zkušební doba je 0 až 90 dní.") : 0;
  const psani = obdobi !== "jednorazove" && body.psani === true;
  const od = datum(body.prodej_od), doDne = datum(body.prodej_do);
  if (od && doDne && od > doDne) throw invalid("Konec prodeje musí následovat po začátku.");
  const zapnuto = body.zapnuto === true;
  const sekce = Array.isArray(body.sekce) ? [...new Set(body.sekce)] : [];
  if (!sekce.every((s) => Number.isInteger(s) && s > 0 && s < 2 ** 31)) throw invalid("Zkontrolujte vybrané sekce.");
  if (zapnuto && !sekce.length && !psani) throw invalid("Vyberte aspoň jednu sekci.");

  const ulozene = await inTx(async (c) => {
    const values = [nazev, popis, cena, obdobi, dny, psani, od, doDne, zapnuto];
    if (id) {
      const puvodni = (await c.query("SELECT * FROM nabidky WHERE id=$1 FOR UPDATE", [id])).rows[0];
      if (!puvodni) throw missing();
      const objednano = await c.query(`SELECT 1 FROM objednane_sekce WHERE nabidka_id=$1
        UNION ALL SELECT 1 FROM naroky WHERE nabidka_id=$1`, [id]);
      if (objednano.rowCount) {
        const vazby = await c.query("SELECT collection_id FROM nabidka_sekce WHERE nabidka_id=$1", [id]);
        if (puvodni.cena_kc !== cena || puvodni.obdobi !== obdobi || puvodni.psani !== psani
          || vazby.rows.length !== sekce.length || vazby.rows.some(r => !sekce.includes(r.collection_id))) {
          throw new SkupinaChyba(409, "conflict",
            "U objednané nabídky nelze měnit cenu, období, psaní ani sekce. Vypněte ji a založte novou.");
        }
      }
    }
    const res = id
      ? await c.query<{ id: number }>(`UPDATE nabidky SET nazev=$1, popis=$2, cena_kc=$3, obdobi=$4, zkusebni_dny=$5,
          psani=$6, prodej_od=$7, prodej_do=$8, zapnuto=$9 WHERE id=$10
          RETURNING id`, [...values, id])
      : await c.query<{ id: number }>(`INSERT INTO nabidky (nazev, popis, cena_kc, obdobi, zkusebni_dny, psani, prodej_od, prodej_do, zapnuto)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`, values);
    const nid = res.rows[0].id;
    await c.query("DELETE FROM nabidka_sekce WHERE nabidka_id=$1", [nid]);
    const vlozene = await c.query(
      `INSERT INTO nabidka_sekce (nabidka_id, collection_id) SELECT $1, c.id FROM collections c JOIN "user" u ON u.id=c.owner_id
       WHERE u.is_admin AND c.id = ANY($2::int[])`, [nid, sekce]);
    if (vlozene.rowCount !== sekce.length) throw invalid("Zkontrolujte vybrané sekce.");
    return nid;
  });
  await zajistiStart(zkusebni);
  return ulozene;
}

async function ukoncitPokladny(api: Stripe, customer: string, jenPredplatne: boolean) {
  const otevrene = api.checkout.sessions.list({ customer, status: "open", limit: 100 });
  for await (const session of otevrene) {
    if (!jenPredplatne || session.mode === "subscription") await api.checkout.sessions.expire(session.id);
  }
}

async function zamknoutUcet(c: PoolClient, userId: string) {
  const { rows } = await c.query<{ id: string; email: string; predplatne_zdarma: boolean }>(
    'SELECT id, email, predplatne_zdarma FROM "user" WHERE id=$1 FOR UPDATE', [userId]);
  if (!rows.length) throw new SkupinaChyba(404, "not_found", "Účet nebyl nalezen.");
  return rows[0];
}

export async function zacitPlatbu(userId: string, nabidkaId: number, souhlas: boolean): Promise<string> {
  const { zkusebni } = rezim();
  if (!souhlas) throw invalid("Před platbou potvrďte souhlas s podmínkami.");
  await zajistiStart(zkusebni);
  return inTx(async c => {
    const user = await zamknoutUcet(c, userId);
    await c.query("SELECT id FROM nabidky WHERE id=$1 FOR SHARE", [nabidkaId]);
    const o = (await nactiNabidky(c)).find((n) => n.id === nabidkaId);
    if (!o || !o.prodejna || o.obdobi === "zdarma") throw missing();
    const predplatne = o.obdobi !== "jednorazove";
    if (predplatne && user.predplatne_zdarma) throw new SkupinaChyba(409, "conflict", "Předplatné už máte zdarma.");
    if (!predplatne) {
      const chybi = await c.query(
        `SELECT 1 FROM nabidka_sekce ns WHERE ns.nabidka_id=$1 AND NOT EXISTS (SELECT 1 FROM naroky n
           WHERE n.user_id=$2 AND n.zkusebni=$3 AND n.collection_id=ns.collection_id AND n.zruseno_at IS NULL)`,
        [o.id, user.id, zkusebni]);
      if (!chybi.rowCount) throw new SkupinaChyba(409, "conflict", "Tohle už máte koupené natrvalo.");
    }

    const api = stripe();
    let zakaznik = (await c.query<{ stripe_customer: string }>(
      "SELECT stripe_customer FROM platby_zakaznici WHERE user_id=$1 AND zkusebni=$2", [user.id, zkusebni])).rows[0]?.stripe_customer;
    if (!zakaznik) {
      const novy = await api.customers.create(
        { email: maSkutecnyEmail(user.email) ? user.email : undefined, metadata: { user_id: user.id } },
        { idempotencyKey: `zakaznik-${user.id}` });
      zakaznik = (await c.query<{ stripe_customer: string }>(
        `INSERT INTO platby_zakaznici (user_id, zkusebni, stripe_customer) VALUES ($1,$2,$3)
         ON CONFLICT (user_id, zkusebni) DO UPDATE SET user_id=excluded.user_id RETURNING stripe_customer`,
        [user.id, zkusebni, novy.id])).rows[0].stripe_customer;
    }
    await c.query("UPDATE platby_zakaznici SET souhlas_at=now() WHERE user_id=$1 AND zkusebni=$2", [user.id, zkusebni]);

    let zkusebniDny: number | undefined;
    if (predplatne) {
      await ukoncitPokladny(api, zakaznik, true);
      zkusebniDny = o.zkusebni_dny || undefined;
      for await (const s of api.subscriptions.list({ customer: zakaznik, status: "all", limit: 100 })) {
        if (s.status === "incomplete_expired") continue;
        zkusebniDny = undefined;
        if (s.status !== "canceled") {
          throw new SkupinaChyba(409, "conflict", "Předplatné už máte. Změníte ho v Nastavení v části Předplatné.");
        }
      }
    }

    await c.query(`INSERT INTO objednane_sekce (nabidka_id, collection_id)
      SELECT $1, unnest($2::int[]) ON CONFLICT DO NOTHING`, [o.id, o.sekce.length ? o.sekce.map(s => s.id) : [null]]);
    const web = resolveAuthBaseUrl();
    const metadata = { user_id: user.id, nabidka_id: String(o.id), sekce: o.sekce.map((s) => s.id).join(",") };
    const pokladna = await api.checkout.sessions.create({
      mode: predplatne ? "subscription" : "payment",
      customer: zakaznik,
      client_reference_id: user.id,
      locale: "cs",
      line_items: [{
        quantity: 1,
        price_data: {
          currency: "czk",
          unit_amount: o.cena_kc * 100,
          product_data: { name: o.nazev },
          ...(predplatne ? { recurring: { interval: o.obdobi === "mesic" ? "month" as const : "year" as const } } : {}),
        },
      }],
      metadata,
      ...(predplatne
        ? { subscription_data: { metadata, trial_period_days: zkusebniDny } }
        : { payment_intent_data: { metadata } }),
      success_url: `${web}/nastaveni/predplatne`,
      cancel_url: `${web}/nabidka`,
    });
    if (!pokladna.url) throw new Error("Pokladna nevrátila adresu.");
    return pokladna.url;
  });
}

export async function otevritPortal(userId: string): Promise<string> {
  const { zkusebni } = rezim();
  const zakaznik = (await pool.query<{ stripe_customer: string }>(
    "SELECT stripe_customer FROM platby_zakaznici WHERE user_id=$1 AND zkusebni=$2", [userId, zkusebni])).rows[0]?.stripe_customer;
  if (!zakaznik) throw new SkupinaChyba(404, "not_found", "Zatím nemáte žádné platby.");
  const s = await stripe().billingPortal.sessions.create({
    customer: zakaznik, return_url: `${resolveAuthBaseUrl()}/nastaveni/predplatne`,
  });
  return s.url;
}

export interface Narok {
  id: number;
  nazev: string;
  cena_kc: number;
  obdobi: Obdobi;
  zdroj: "predplatne" | "jednorazove";
  sekce: string | null;
  stav: string;
  konci: boolean;
  plati_do: Date | null;
  dalsi_platba: Date | null;
  aktivni: boolean;
}

/** Předplatné zdarma od správce. Platí i tam, kde platby zapnuté nejsou. */
export async function maPredplatneZdarma(userId: string): Promise<boolean> {
  return Boolean((await pool.query('SELECT 1 FROM "user" WHERE id=$1 AND predplatne_zdarma', [userId])).rowCount);
}

export async function mojeNaroky(userId: string) {
  const { zkusebni } = rezim();
  const [naroky, zakaznik] = await Promise.all([
    pool.query<Narok>(
      `SELECT n.id, o.nazev, o.cena_kc, o.obdobi, n.zdroj, c.name AS sekce, n.stav, n.konci, n.plati_do, n.dalsi_platba,
              n.zruseno_at IS NULL AND (n.plati_do IS NULL OR n.plati_do > now()) AS aktivni
       FROM naroky n JOIN nabidky o ON o.id=n.nabidka_id LEFT JOIN collections c ON c.id=n.collection_id
       WHERE n.user_id=$1 AND n.zkusebni=$2 ORDER BY n.created_at DESC, n.id DESC`, [userId, zkusebni]),
    pool.query("SELECT 1 FROM platby_zakaznici WHERE user_id=$1 AND zkusebni=$2", [userId, zkusebni]),
  ]);
  return { naroky: naroky.rows, portal: Boolean(zakaznik.rowCount) };
}

const id = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : v?.id ?? null);
const cas = (s: number | null | undefined) => (s ? new Date(s * 1000) : null);

function zamek<T>(klic: string, fn: (c: PoolClient) => Promise<T>) {
  return inTx(async (c) => {
    await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`platby:${klic}`]);
    return fn(c);
  });
}

async function uzivatelZakaznika(c: PoolClient, zakaznik: string | null, zkusebni: boolean) {
  if (!zakaznik) return null;
  // Smazaný nebo neznámý účet: nic se nezapisuje.
  return (await c.query<{ user_id: string }>(
    "SELECT user_id FROM platby_zakaznici WHERE stripe_customer=$1 AND zkusebni=$2 FOR SHARE", [zakaznik, zkusebni],
  )).rows[0]?.user_id ?? null;
}

/** Zapíše aktuální stav předplatného podle brány. */
function srovnatPredplatne(subId: string) {
  return zamek(subId, c => srovnatPodZamkem(c, subId));
}

async function srovnatPodZamkem(c: PoolClient, subId: string) {
  const { zkusebni } = rezim();
  const api = stripe();
  const s = await api.subscriptions.retrieve(subId);
  const userId = await uzivatelZakaznika(c, id(s.customer), zkusebni);
  const nabidka = Number(s.metadata?.nabidka_id);
  if (!userId || !Number.isInteger(nabidka)) return null;
  if (!(await c.query("SELECT 1 FROM nabidky WHERE id=$1", [nabidka])).rowCount) return null;
  const item = s.items.data[0];
  const rezerva = (d: Date) => new Date(d.getTime() + REZERVA_DNI * 86_400_000);
  const zacatek = cas(item?.current_period_start) ?? new Date();
  const konec = cas(item?.current_period_end) ?? new Date();
  const konci = s.cancel_at_period_end || s.cancel_at !== null;
  let platiDo: Date, dalsi: Date | null = null, jenZkratit = false;
  if (s.status === "active" || s.status === "trialing") {
    // Zrušené doběhne přesně do konce období, běžící má navíc rezervu na opakování platby.
    platiDo = konci ? cas(s.cancel_at) ?? konec : rezerva(konec);
    dalsi = konci ? null : konec;
  } else if (s.status === "past_due") {
    platiDo = rezerva(zacatek);
  } else if (s.status === "canceled") {
    platiDo = cas(s.ended_at) ?? new Date();
    jenZkratit = true;
  } else {
    platiDo = new Date();
    jenZkratit = true;
  }
  await c.query(
    `INSERT INTO naroky (user_id, nabidka_id, zkusebni, zdroj, stripe_id, plati_do, dalsi_platba, stav, konci)
     VALUES ($1,$2,$3,'predplatne',$4,$5,$6,$7,$8)
     ON CONFLICT (stripe_id) WHERE collection_id IS NULL DO UPDATE SET nabidka_id=excluded.nabidka_id,
       plati_do=CASE WHEN $9 THEN least(naroky.plati_do, excluded.plati_do) ELSE excluded.plati_do END,
       dalsi_platba=excluded.dalsi_platba, stav=excluded.stav, konci=excluded.konci`,
    [userId, nabidka, zkusebni, s.id, platiDo, dalsi, s.status, konci, jenZkratit]);
  return { userId, status: s.status, latestInvoice: id(s.latest_invoice) };
}

async function srovnatPokladnu(sessionId: string) {
  const { zkusebni } = rezim();
  const api = stripe();
  const s = await api.checkout.sessions.retrieve(sessionId);
  if (s.mode === "subscription") {
    const sub = id(s.subscription);
    if (sub) await srovnatPredplatne(sub);
    return;
  }
  const pi = id(s.payment_intent);
  if (s.mode !== "payment" || s.payment_status !== "paid" || !pi) return;
  await zamek(pi, async (c) => {
    // Platba se čte až pod zámkem: vrácení mohlo dorazit dřív než dokončení pokladny.
    const platba = await api.paymentIntents.retrieve(pi, { expand: ["latest_charge"] });
    const vraceno = typeof platba.latest_charge === "object" && Boolean(platba.latest_charge?.refunded);
    const userId = await uzivatelZakaznika(c, id(s.customer), zkusebni);
    const nabidka = Number(s.metadata?.nabidka_id);
    const sekce = (s.metadata?.sekce ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);
    if (!userId || !Number.isInteger(nabidka)) return;
    const zapis = await c.query(
      `INSERT INTO naroky (user_id, nabidka_id, collection_id, zkusebni, zdroj, stripe_id, stripe_platba, zruseno_at)
       SELECT $1, o.id, col.id, $3, 'jednorazove', $4, $5, CASE WHEN $6 THEN now() END
       FROM nabidky o JOIN collections col ON col.id = ANY($7::int[]) WHERE o.id=$2
       ON CONFLICT (stripe_id, collection_id) WHERE collection_id IS NOT NULL
         DO UPDATE SET zruseno_at=coalesce(naroky.zruseno_at, excluded.zruseno_at)`,
      [userId, nabidka, zkusebni, s.id, pi, vraceno, sekce]);
    if (!sekce.length || zapis.rowCount !== sekce.length) throw new Error("Chybí objednaná sekce.");
  });
}

/** Plné vrácení platby ukončí nárok. U předplatného se počítá jen poslední faktura a předplatné se zruší. */
async function vracenaPlatba(chargeId: string) {
  rezim();
  const api = stripe();
  const charge = await api.charges.retrieve(chargeId);
  const pi = id(charge.payment_intent);
  if (!charge.refunded || !pi) return;
  await zamek(pi, (c) => c.query("UPDATE naroky SET zruseno_at=coalesce(zruseno_at, now()) WHERE stripe_platba=$1", [pi]));

  const platby = await api.invoicePayments.list({ payment: { type: "payment_intent", payment_intent: pi }, limit: 1 });
  const faktura = id(platby.data[0]?.invoice);
  if (!faktura) return;
  const sub = id((await api.invoices.retrieve(faktura)).parent?.subscription_details?.subscription);
  if (!sub) return;
  await zamek(sub, async (c) => {
    const stav = await srovnatPodZamkem(c, sub);
    if (!stav || stav.latestInvoice !== faktura) return;
    await c.query("UPDATE naroky SET zruseno_at=coalesce(zruseno_at, now()) WHERE stripe_id=$1", [sub]);
    if (stav.status !== "canceled") await api.subscriptions.cancel(sub);
  });
}

async function neuspesnaPlatba(subId: string, faktura: string) {
  const chyba = await zamek(subId, async c => {
    const stav = await srovnatPodZamkem(c, subId);
    if (!stav || !["past_due", "unpaid"].includes(stav.status) || stav.latestInvoice !== faktura) return;
    const { rows: [r] } = await c.query(
      `SELECT u.email, n.user_id, o.nazev, n.plati_do FROM naroky n
       JOIN "user" u ON u.id=n.user_id JOIN nabidky o ON o.id=n.nabidka_id
       WHERE n.stripe_id=$1 AND n.upozorneno IS DISTINCT FROM $2`, [subId, faktura]);
    if (!r || !maSkutecnyEmail(r.email)) return;
    const vysledek = await posliEmail(
      emailNeuspesnaPlatba(r.email, r.nazev, r.plati_do, `${resolveAuthBaseUrl()}/nastaveni/predplatne`),
      { userId: r.user_id });
    if (vysledek === "chyba") return true;
    await c.query("UPDATE naroky SET upozorneno=$2 WHERE stripe_id=$1", [subId, faktura]);
  });
  // Stav předplatného uložit i při výpadku e-mailu, doručení webhooku se zopakuje.
  if (chyba) throw new Error("Upozornění na neúspěšnou platbu se nepodařilo odeslat.");
}

/** Ověří podpis; neplatný vyhodí 400. Neznámé události se přijmou a přeskočí. */
export async function zpracovatWebhook(telo: string, podpis: string | null) {
  rezim();
  let udalost: Stripe.Event;
  try {
    udalost = stripe().webhooks.constructEvent(telo, podpis ?? "", process.env.STRIPE_WEBHOOK_SECRET!.trim());
  } catch {
    throw invalid("Neplatný podpis.");
  }
  if (udalost.livemode !== (platbyRezim() === "ostre")) return;
  switch (udalost.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      await srovnatPokladnu(udalost.data.object.id);
      break;
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
      await srovnatPredplatne(udalost.data.object.id);
      break;
    case "invoice.paid":
    case "invoice.payment_failed": {
      const faktura = udalost.data.object;
      const sub = id(faktura.parent?.subscription_details?.subscription);
      if (!sub || !faktura.id) break;
      if (udalost.type === "invoice.paid") await srovnatPredplatne(sub);
      else await neuspesnaPlatba(sub, faktura.id);
      break;
    }
    case "charge.refunded":
      await vracenaPlatba(udalost.data.object.id);
      break;
  }
}

/** Před smazáním účtu: ukončí jeho předplatná, ať se dál nic nestrhává. Když to nejde, účet se nesmaže. */
export async function zrusitPredplatnaUctu(client: PoolClient, userId: string): Promise<() => Promise<void>> {
  if (!(await client.query("SELECT to_regclass('platby_zakaznici') AS t")).rows[0].t) return async () => {};
  await zamknoutUcet(client, userId);
  const zakaznici = (await client.query<{ stripe_customer: string; zkusebni: boolean }>(
    "SELECT stripe_customer, zkusebni FROM platby_zakaznici WHERE user_id=$1", [userId])).rows;
  const bezi = (await client.query<{ zkusebni: boolean }>(
    `SELECT DISTINCT zkusebni FROM naroky WHERE user_id=$1 AND zdroj='predplatne'
       AND stav NOT IN ('canceled','incomplete_expired')`, [userId])).rows;
  const r = platbyRezim();
  const zkusebni = r === "zkusebni";
  // Ostré běžící předplatné nejde zrušit, když jsou platby vypnuté nebo přepnuté do zkušebního režimu.
  if (r !== "ostre" && [...zakaznici, ...bezi].some(b => !b.zkusebni)) {
    throw new SkupinaChyba(409, "predplatne", "Před smazáním účtu musí správce ověřit stav plateb.");
  }
  return async () => {
    if (!r) return;
    for (const z of zakaznici.filter((z) => z.zkusebni === zkusebni)) {
      try {
        const api = stripe();
        await ukoncitPokladny(api, z.stripe_customer, false);
        const list = api.subscriptions.list({ customer: z.stripe_customer, status: "all", limit: 100 });
        for await (const s of list) {
          if (!["canceled", "incomplete_expired"].includes(s.status)) await api.subscriptions.cancel(s.id);
        }
      } catch (err) {
        console.error("zrusitPredplatnaUctu error:", err);
        throw new SkupinaChyba(409, "predplatne", "Předplatné se teď nepodařilo ukončit. Zkuste smazání účtu později.");
      }
    }
  };
}
