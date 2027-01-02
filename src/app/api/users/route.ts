/**
 * GET /api/users: seznam účtů pro výběr editora (jen přihlášeným).
 * D2: jen spolučlenové mých skupin (a já, pokud jsem v nějaké skupině); cizí účty se neukazují.
 * D7: i účty z registrace (bez uživatelského jména, jméno je v display_username).
 * Vrací jen id, username a displayUsername, nic citlivého (e-mail, role, stav hesla ne).
 */
import { NextResponse } from "next/server";
import { pool } from "@/db";
import { NO_STORE, requireApiUser, serverError } from "@/lib/appka-api";

export async function GET() {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  try {
    const res = await pool.query(
      `SELECT u.id, u.name, u.username, u.display_username FROM "user" u
       WHERE (u.username IS NOT NULL OR u.display_username IS NOT NULL OR nullif(u.name, '') IS NOT NULL)
         AND EXISTS (SELECT 1 FROM group_members a JOIN group_members b ON b.group_id = a.group_id
                     WHERE a.user_id = $1 AND b.user_id = u.id)
       ORDER BY lower(coalesce(nullif(u.display_username, ''), nullif(u.username, ''), u.name))`,
      [auth.user.id]
    );
    return NextResponse.json(
      { users: res.rows.map((r) => ({ id: r.id, username: r.username, displayUsername: r.display_username || r.name })) },
      { headers: NO_STORE }
    );
  } catch (err) {
    console.error("GET /api/users error:", err);
    return serverError();
  }
}
