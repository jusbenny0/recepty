/**
 * POST /api/zapomenute-heslo { username }: žádost o nové heslo bez přihlášení (aplikace neposílá e-maily).
 * Odpověď je vždy stejná, ať účet existuje, nebo ne; jediná výjimka je limit podle IP (429),
 * který se rozhoduje dřív, než se na účet vůbec sáhne.
 */
import { NextResponse } from "next/server";
import {
  FORGOT_PASSWORD_MESSAGE,
  allowRequestFromIp,
  rateLimitKeyFromHeaders,
  recordPasswordResetRequest,
} from "@/lib/password-reset";

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!allowRequestFromIp(rateLimitKeyFromHeaders(request.headers))) {
    return NextResponse.json(
      { error: "Příliš mnoho žádostí. Zkuste to prosím za chvíli znovu." },
      { status: 429, headers: NO_STORE }
    );
  }

  let username: unknown = null;
  try {
    const body = (await request.json()) as { username?: unknown } | null;
    username = body?.username;
  } catch {
    // neplatné tělo: odpověď stejná jako jindy
  }

  try {
    await recordPasswordResetRequest(username);
  } catch (err) {
    // Chyba DB se nesmí projevit jinou odpovědí (prozradila by účet); jen do logu.
    console.error("POST /api/zapomenute-heslo error:", err);
  }

  return NextResponse.json({ ok: true, message: FORGOT_PASSWORD_MESSAGE }, { headers: NO_STORE });
}
