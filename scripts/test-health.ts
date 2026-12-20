/**
 * /api/health bez serveru (src/lib/health.ts): 200 při odpovědi DB, 503 při chybě i při zaseknuté DB (časový limit),
 * tělo jen { ok, db, verze } bez textu chyby.
 *
 *   npx tsx scripts/test-health.ts
 */
import { zjistiZdravi } from "../src/lib/health";

let chyby = 0;
function eq<T>(got: T, expected: T, msg: string) {
  const a = JSON.stringify(got);
  const e = JSON.stringify(expected);
  if (a !== e) {
    chyby++;
    console.log(`✗ ${msg}\n  očekáváno: ${e}\n  dostali:   ${a}`);
  } else console.log(`✓ ${msg}`);
}

async function main() {
  const ok = await zjistiZdravi(async () => ({ rows: [{ "?column?": 1 }] }), "abc1234");
  eq(ok, { status: 200, body: { ok: true, db: true, verze: "abc1234" } }, "DB odpoví → 200");

  const chyba = await zjistiZdravi(async () => {
    throw new Error('password authentication failed for user "postgres"');
  }, "abc1234");
  eq(chyba, { status: 503, body: { ok: false, db: false, verze: "abc1234" } }, "DB vyhodí chybu → 503");
  eq(JSON.stringify(chyba.body).includes("password"), false, "text chyby se do odpovědi nedostane");

  const t0 = Date.now();
  const visi = await zjistiZdravi(() => new Promise(() => {}), "abc1234", 200);
  const trvalo = Date.now() - t0;
  eq(visi.status, 503, "zaseknutá DB → 503");
  eq(trvalo >= 150 && trvalo < 1500, true, `časový limit drží (${trvalo} ms)`);

  eq(Object.keys(ok.body).sort(), ["db", "ok", "verze"], "tělo má jen ok, db, verze");

  console.log(chyby ? `\n${chyby} chyb` : "\nVšechno prošlo.");
  process.exit(chyby ? 1 : 0);
}
main();
