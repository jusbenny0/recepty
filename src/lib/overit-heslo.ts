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

export async function maUcetHeslo(userId: string): Promise<boolean> {
  const r = await pool.query<{ ok: boolean }>(
    `SELECT EXISTS(
       SELECT 1 FROM account WHERE user_id = $1 AND provider_id = 'credential' AND password IS NOT NULL
     ) AS ok`,
    [userId]
  );
  return Boolean(r.rows[0]?.ok);
}

export async function pripojeneUcty(userId: string): Promise<{
  maHeslo: boolean;
  google: { id: string; createdAt: Date } | null;
}> {
  const r = await pool.query<{ id: string; provider_id: string; has_password: boolean; created_at: Date }>(
    `SELECT id, provider_id, (password IS NOT NULL) AS has_password, created_at
     FROM account WHERE user_id = $1 ORDER BY created_at, id`,
    [userId]
  );
  const maHeslo = r.rows.some((row) => row.provider_id === "credential" && row.has_password);
  const g = r.rows.find((row) => row.provider_id === "google");
  return {
    maHeslo,
    google: g ? { id: g.id, createdAt: g.created_at } : null,
  };
}
