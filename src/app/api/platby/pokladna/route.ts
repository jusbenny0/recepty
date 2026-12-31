import { NextResponse } from "next/server";
import { NO_STORE, jsonBody, notFound, requireApiUser, skupinaErrorResponse } from "@/lib/appka-api";
import { platbyRezim } from "@/lib/platby-config";
import { zacitPlatbu } from "@/lib/platby";
import { pool } from "@/db";

export async function POST(request: Request) {
  if (!platbyRezim()) return notFound("Stránka nebyla nalezena.");
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  try {
    const body = await jsonBody(request);
    const { rows } = await pool.query<{ email: string }>('SELECT email FROM "user" WHERE id=$1', [auth.user.id]);
    const url = await zacitPlatbu({ id: auth.user.id, email: rows[0].email }, Number(body.nabidkaId) || 0, body.souhlas === true);
    return NextResponse.json({ url }, { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "POST /api/platby/pokladna");
  }
}
