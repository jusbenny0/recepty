/**
 * POST /api/zapomenute-heslo { identifikator } (dřívější { username } dál platí): žádost o nové heslo bez přihlášení.
 * Jméno nebo e-mail; účet se skutečným ověřeným e-mailem dostane odkaz e-mailem, ostatní žádost správci
 * (src/lib/zapomenute-heslo.ts). Odpověď je vždy stejná, ať účet existuje, nebo ne, a ať šla kudykoli;
 * jediná výjimka je limit podle IP (429), který se rozhoduje dřív, než se na účet vůbec sáhne.
 * Turnstile (docs/PRODUKCE.md 3.3) přijde s D7.
 */
import { NextResponse } from "next/server";
import { FORGOT_PASSWORD_MESSAGE, allowRequestFromIp, rateLimitKeyFromHeaders } from "@/lib/password-reset";
import { zpracujZadostOHeslo } from "@/lib/zapomenute-heslo";

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!allowRequestFromIp(rateLimitKeyFromHeaders(request.headers))) {
    return NextResponse.json(
      { error: "Příliš mnoho žádostí. Zkuste to prosím za chvíli znovu." },
      { status: 429, headers: NO_STORE }
    );
  }

  let identifikator: unknown = null;
  try {
    const body = (await request.json()) as { identifikator?: unknown; username?: unknown } | null;
    identifikator = body?.identifikator ?? body?.username;
  } catch {
    // neplatné tělo: odpověď stejná jako jindy
  }

  try {
    await zpracujZadostOHeslo(identifikator);
  } catch (err) {
    // Chyba DB se nesmí projevit jinou odpovědí (prozradila by účet); jen do logu.
    console.error("POST /api/zapomenute-heslo error:", err);
  }

  return NextResponse.json({ ok: true, message: FORGOT_PASSWORD_MESSAGE }, { headers: NO_STORE });
}
