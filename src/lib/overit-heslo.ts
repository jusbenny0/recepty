import { pool } from "@/db";
import { auth } from "@/lib/auth";

export async function hesloSedi(userId: string, heslo: string): Promise<boolean> {
  const ctx = await auth.$context;
  if (heslo.length > ctx.password.config.maxPasswordLength) return false;
  const r = await pool.query<{ password: string | null }>(
    `SELECT password FROM account WHERE user_id = $1 AND provider_id = 'credential' LIMIT 1`,
    [userId]
  );
  const hash = r.rows[0]?.password;
  if (!hash) return false;
  return ctx.password.verify({ hash, password: heslo });
}
