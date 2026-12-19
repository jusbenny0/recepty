/**
 * GET /api/users: seznam účtů pro výběr editora (jen přihlášeným).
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
      `SELECT id, username, display_username FROM "user"
       WHERE username IS NOT NULL
       ORDER BY lower(coalesce(display_username, username))`
    );
    return NextResponse.json(
      { users: res.rows.map((r) => ({ id: r.id, username: r.username, displayUsername: r.display_username })) },
      { headers: NO_STORE }
    );
  } catch (err) {
    console.error("GET /api/users error:", err);
    return serverError();
  }
}
