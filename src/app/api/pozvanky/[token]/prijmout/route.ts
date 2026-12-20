/**
 * POST /api/pozvanky/[token]/prijmout (D5, docs/PRODUKCE.md kap. 4): přihlášený účet s ověřeným e-mailem se přidá do skupiny.
 * Jen POST: stránka /pozvanka/[token] (GET) nic nemění, aby pozvánku nespotřeboval náhled odkazu v chatu.
 * Limit 10 pokusů / h / účet (i neúspěšných). Kdo už je členem, dostane úspěch a pozvánka se nespotřebuje.
 */
import { NextResponse } from "next/server";
import { pool } from "@/db";
import { NO_STORE, apiError, requireApiUser, skupinaErrorResponse } from "@/lib/appka-api";
import { acceptInvite } from "@/lib/skupiny";
import { LIMITY, povolit } from "@/lib/limit";

export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const { token } = await params;
  if (!povolit(`prijeti:${auth.user.id}`, LIMITY.prijetiPozvanky)) {
    return apiError(429, "limit", "Příliš mnoho pokusů. Zkuste to prosím za hodinu.");
  }
  try {
    const u = await pool.query<{ email: string; email_verified: boolean }>(
      `SELECT email, email_verified FROM "user" WHERE id = $1`,
      [auth.user.id]
    );
    const row = u.rows[0];
    if (!row) return apiError(401, "unauthorized", "Vyžadováno přihlášení (Unauthorized)");
    const out = await acceptInvite(token, { id: auth.user.id, email: row.email, emailVerified: row.email_verified });
    return NextResponse.json({ ok: true, ...out }, { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "POST /api/pozvanky/[token]/prijmout");
  }
}
