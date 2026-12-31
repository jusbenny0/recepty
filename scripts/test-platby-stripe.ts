/** Místní náhrada Stripe pro test-platby: drží stav v paměti a zapisuje, co po ní server chtěl. */
import { createServer } from "node:http";

export type Obj = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export function nahradaStripe(port: number) {
  const stav = {
    customers: new Map<string, Obj>(), sessions: new Map<string, Obj>(), subscriptions: new Map<string, Obj>(),
    paymentIntents: new Map<string, Obj>(), charges: new Map<string, Obj>(), invoices: new Map<string, Obj>(),
    invoicePayments: [] as Obj[], pozadavky: [] as { metoda: string; cesta: string; data: Obj }[], vypadek: false, chybaUkonceni: false, chybaZruseni: false,
  };
  let n = 0;
  const id = (p: string) => `${p}_${Date.now()}_${++n}`;
  /** "a[b][0][c]=1" → { a: { b: { 0: { c: "1" } } } } */
  const rozbal = (q: URLSearchParams) => {
    const o: Obj = {};
    for (const [k, v] of q) {
      const cesta = k.replace(/\]/g, "").split("[");
      let t = o;
      for (const kus of cesta.slice(0, -1)) t = t[kus] ??= {};
      t[cesta.at(-1)!] = v;
    }
    return o;
  };
  const server = createServer(async (req, res) => {
    let telo = "";
    for await (const kus of req) telo += kus;
    const url = new URL(req.url!, "http://x");
    const data = rozbal(req.method === "POST" ? new URLSearchParams(telo) : url.searchParams);
    stav.pozadavky.push({ metoda: req.method!, cesta: url.pathname, data });
    const odpovez = (o: unknown, status = 200) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(o));
    };
    if (stav.vypadek) return odpovez({ error: { type: "api_error", message: "výpadek" } }, 500);
    const [, zdroj, a, b] = url.pathname.split("/").filter(Boolean);
    const najdi = (m: Map<string, Obj>, klic: string) =>
      m.has(klic) ? odpovez(m.get(klic)) : odpovez({ error: { type: "invalid_request_error", message: "není" } }, 404);
    const seznam = (d: Obj[]) => odpovez({ object: "list", data: d, has_more: false });
    if (zdroj === "customers" && req.method === "POST") {
      const c = { id: id("cus"), ...data };
      stav.customers.set(c.id, c);
      return odpovez(c);
    }
    if (zdroj === "checkout") { // /v1/checkout/sessions[/id]
      if (req.method === "GET" && !b) {
        return seznam([...stav.sessions.values()].filter(s => s.customer === data.customer && s.status === data.status));
      }
      if (req.method === "POST" && b && url.pathname.endsWith("/expire")) {
        const session = stav.sessions.get(b)!;
        if (stav.chybaUkonceni || session.status !== "open") return odpovez({ error: { message: "nelze ukončit" } }, 400);
        session.status = "expired";
        return odpovez(session);
      }
      if (req.method === "POST") {
        const s = { id: id("cs_test"), status: "open", url: "https://pokladna.test/x", payment_status: "unpaid", ...data };
        stav.sessions.set(s.id, s);
        return odpovez(s);
      }
      return najdi(stav.sessions, b);
    }
    if (zdroj === "billing_portal") return odpovez({ url: `https://portal.test/${data.customer}` });
    if (zdroj === "subscriptions") {
      if (!a) return seznam([...stav.subscriptions.values()].filter((s) => s.customer === data.customer));
      if (req.method === "DELETE" && stav.chybaZruseni) return odpovez({ error: { message: "nelze zrušit" } }, 500);
      if (req.method === "DELETE") Object.assign(stav.subscriptions.get(a)!, { status: "canceled", ended_at: Math.floor(Date.now() / 1000) });
      return najdi(stav.subscriptions, a);
    }
    if (zdroj === "payment_intents") {
      const pi = stav.paymentIntents.get(a)!;
      return odpovez({ ...pi, latest_charge: stav.charges.get(pi.latest_charge) });
    }
    if (zdroj === "charges") return najdi(stav.charges, a);
    if (zdroj === "invoices") return najdi(stav.invoices, a);
    if (zdroj === "invoice_payments") return seznam(stav.invoicePayments.filter((p) => p.pi === data.payment.payment_intent));
    odpovez({ error: { type: "invalid_request_error", message: "neznámá cesta" } }, 404);
  });
  return {
    stav, id,
    start: () => new Promise<void>((ok) => server.listen(port, "127.0.0.1", ok)),
    stop: () => new Promise((ok) => { server.closeAllConnections(); server.close(ok); }),
  };
}
