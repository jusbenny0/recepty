/**
 * Omezení přihlášení přes HTTP proti testovací DB a běžícímu `next dev`:
 *   node --env-file=.env.test --import tsx scripts/test-prihlaseni-limit.ts
 */
import "./test-guard";
import { execFileSync } from "node:child_process";

const base = process.env.TEST_BASE_URL || `http://localhost:${process.env.TEST_PORT || 3011}`;
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base)) throw new Error("Jen místní server.");
const fixture = (akce: string) =>
  execFileSync("node", ["--env-file=.env.test", "--import", "tsx", "scripts/test-fixtures.ts", akce, "limit"], { encoding: "utf8" });
let pocet = 0;
function eq(nazev: string, got: unknown, want: unknown) {
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${nazev}: ${JSON.stringify(got)}, čekáno ${JSON.stringify(want)}`);
  console.log("  ok", nazev);
  pocet++;
}
let dalsiIp = 0;
const ip = () => `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${++dalsiIp % 250}`;
const prihlas = async (cesta: "username" | "email", data: object, adresa = ip()) =>
  (await fetch(`${base}/api/auth/sign-in/${cesta}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: base, "CF-Connecting-IP": adresa },
    body: JSON.stringify(data),
  })).status;

type Ucet = { username: string; password: string };

async function test({ a, b, c }: Record<string, Ucet>) {
  const email = `${a.username}@recepty.local`;
  // Jméno a e-mail téhož účtu sdílejí počítadlo, pole navíc na tom nic nemění.
  const adresa = ip();
  for (let i = 0; i < 5; i++) await prihlas("username", { username: a.username, password: "spatne-heslo" }, adresa);
  for (let i = 0; i < 5; i++) await prihlas("email", { email, password: "spatne-heslo", username: `nahodne${i}` }, adresa);
  eq("5 chyb jménem a 5 e-mailem z jedné IP → 429 jménem", await prihlas("username", { username: a.username, password: a.password }, adresa), 429);
  eq("totéž e-mailem s polem navíc", await prihlas("email", { email, password: a.password, username: "nekdo" }, adresa), 429);
  // Úspěch vlastním účtem s cizím jménem v poli navíc cizí počítadlo nevynuluje.
  eq("vlastní přihlášení s cizím jménem navíc",
    await prihlas("email", { email: `${b.username}@recepty.local`, password: b.password, username: a.username }, adresa), 200);
  eq("cizí dvojice zůstala zamčená", await prihlas("username", { username: a.username, password: a.password }, adresa), 429);
  eq("jiný účet ze stejné IP dál funguje", await prihlas("username", { username: c.username, password: c.password }, adresa), 200);
  // Strop účtu z mnoha IP: majitele s čistou IP nezamkne, IP s chybou už ano.
  for (let i = 0; i < 30; i++) await prihlas("username", { username: c.username, password: "spatne-heslo" });
  eq("po cizích chybách se majitel přihlásí", await prihlas("username", { username: c.username, password: c.password }), 200);
  const cizi = ip();
  eq("nová IP má jeden pokus", await prihlas("username", { username: c.username, password: "spatne-heslo" }, cizi), 401);
  eq("druhý už ne", await prihlas("username", { username: c.username, password: "spatne-heslo" }, cizi), 429);
  eq("velmi dlouhý údaj se odmítne bez chyby serveru",
    (await prihlas("username", { username: "x".repeat(100_000), password: "spatne-heslo" })) < 500, true);
}

async function main() {
  const fix = JSON.parse(fixture("setup")) as { users: Record<string, Ucet> };
  try {
    await test(fix.users);
  } finally {
    fixture("cleanup");
  }
  console.log(`Omezení přihlášení: ${pocet} kontrol v pořádku.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
