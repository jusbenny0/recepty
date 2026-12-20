/**
 * Pomocník pro scripts/test-zapomenute-heslo.sh: nastaví účtu dočasné heslo stejnou cestou
 * jako resetUserPassword ve Správě (applyTemporaryPassword), bez admin relace.
 *   node --env-file=.env.test --import tsx scripts/test-zapomenute-heslo-reset.ts <userId> <heslo>
 */
import "./test-guard";
import { hashPassword } from "@better-auth/utils/password";
import { pool } from "../src/db";
import { applyTemporaryPassword } from "../src/lib/password-reset";

async function main() {
  const [userId, password] = process.argv.slice(2);
  if (!userId || !password) throw new Error("Použití: test-zapomenute-heslo-reset.ts <userId> <heslo>");
  try {
    await applyTemporaryPassword(userId, await hashPassword(password));
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
