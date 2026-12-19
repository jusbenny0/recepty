/**
 * Pojistka testovacích skriptů v TypeScriptu: importovat jako PRVNÍ, ještě před `src/db`.
 * Ukončí proces, když DATABASE_URL nemíří na lokální testovací DB
 * (host localhost/127.0.0.1 a jméno databáze končí `_test`).
 */
export function assertTestDatabase(url = process.env.DATABASE_URL): void {
  if (!url) {
    console.error("ODMÍTNUTO: chybí DATABASE_URL (spouštějte s --env-file=.env.test).");
    process.exit(2);
  }
  let ok = false;
  try {
    const u = new URL(url);
    const dbName = u.pathname.replace(/^\//, "");
    ok =
      /^postgres(ql)?:$/.test(u.protocol) &&
      (u.hostname === "localhost" || u.hostname === "127.0.0.1") &&
      /^[A-Za-z0-9_]+_test$/.test(dbName);
  } catch {
    ok = false;
  }
  if (!ok) {
    console.error("ODMÍTNUTO: DATABASE_URL nemíří na localhost s DB končící _test.");
    process.exit(2);
  }
}

assertTestDatabase();
