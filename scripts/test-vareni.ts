/**
 * „Začít vařit“ na webu (src/lib/start-cooking.ts) bez serveru, s podvrženým fetch:
 * zápis při prvním klepnutí, žádný zápis při dnešním zápisu, dvojí klepnutí = jeden POST.
 *   npx tsx scripts/test-vareni.ts
 */
import { createCookStarter, cookWrittenText, START_COOKING_ERROR } from "../src/lib/start-cooking";

let failed = 0;
const ok = (cond: boolean, name: string) => {
  if (cond) console.log(`✓ ${name}`);
  else { failed++; console.log(`✗ ${name}`); }
};

type Call = { url: string; init?: RequestInit };
function fakeFetch(respond: () => Response | Promise<Response>, delayMs = 20) {
  const calls: Call[] = [];
  const fn = async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    await new Promise((r) => setTimeout(r, delayMs));
    return respond();
  };
  return { fn, calls };
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function main() {
  {
    const f = fakeFetch(() => json({ id: 41, decision: "cook", created: true }));
    const start = createCookStarter(7, f.fn);
    const r = await start(null);
    ok(f.calls.length === 1, "bez dnešního zápisu odejde jeden POST");
    ok(f.calls[0]?.url === "/api/recipes/7/decision" && f.calls[0]?.init?.method === "POST", "POST na /api/recipes/7/decision");
    ok(f.calls[0]?.init?.body === JSON.stringify({ decision: "cook" }), "tělo { decision: cook }");
    ok(r.kind === "written" && r.decisionId === 41 && r.created, "výsledek: zapsáno, id 41, nový záznam");
  }
  {
    const f = fakeFetch(() => json({ id: 1, created: true }));
    const start = createCookStarter(7, f.fn);
    const r = await start(99);
    ok(f.calls.length === 0, "dnes už zapsáno → žádný POST");
    ok(r.kind === "opened", "dnes už zapsáno → jen otevřít postup");
  }
  {
    const f = fakeFetch(() => json({ id: 5, created: true }), 50);
    const start = createCookStarter(3, f.fn);
    const [a, b, c] = await Promise.all([start(null), start(null), start(null)]);
    ok(f.calls.length === 1, "trojí rychlé klepnutí → jeden POST");
    ok(a === b && b === c, "souběžná klepnutí sdílejí výsledek");
    await start(null);
    ok(f.calls.length === 2, "po doběhnutí jde zapsat znovu (server pak vrátí created:false)");
  }
  {
    const f = fakeFetch(() => json({ id: 5, created: false }));
    const r = await createCookStarter(3, f.fn)(null);
    ok(r.kind === "written" && !r.created, "server vrátí created:false → bez potvrzení o novém zápisu");
  }
  {
    const f = fakeFetch(() => json({ error: "Recept nenalezen." }, 404));
    const r = await createCookStarter(3, f.fn)(null);
    ok(r.kind === "error" && r.message === "Recept nenalezen.", "chyba serveru → zpráva serveru");
    const g = fakeFetch(() => { throw new Error("offline"); });
    const r2 = await createCookStarter(3, g.fn)(null);
    ok(r2.kind === "error" && r2.message === START_COOKING_ERROR, "bez sítě → „Nepodařilo se uložit…“");
  }
  ok(cookWrittenText("Svíčková") === "Zapsáno, že dnes vaříte: Svíčková.", "text potvrzení jako v appce");

  if (failed) { console.log(`\n${failed} chyb`); process.exit(1); }
  console.log("\nVšechny testy „Začít vařit“ prošly.");
}
void main();
