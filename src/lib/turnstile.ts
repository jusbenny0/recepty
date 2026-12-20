/**
 * Cloudflare Turnstile (docs/PRODUKCE.md kap. 5.1, D7). Zapnutý jen s oběma klíči v `.env`:
 * `TURNSTILE_SITE_KEY` (veřejný, čte se za běhu na serveru a posílá do stránky, takže stačí restart, ne nový build;
 * starší název `NEXT_PUBLIC_TURNSTILE_SITE_KEY` platí taky) a `TURNSTILE_SECRET_KEY`. Bez klíčů se captcha nikde
 * nevyžaduje: registrace, zapomenuté heslo i přihlášení fungují jako dřív (jen limity).
 *
 * `TURNSTILE_SITEVERIFY_URL` přesměruje ověření na lokální náhradu pro testy; v produkci se ignoruje.
 */
const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TIMEOUT_MS = 10_000;

export function turnstileSiteKey(): string | null {
  return (process.env.TURNSTILE_SITE_KEY ?? process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "").trim() || null;
}

function secretKey(): string | null {
  return (process.env.TURNSTILE_SECRET_KEY ?? "").trim() || null;
}

/** Je captcha zapnutá (oba klíče)? */
export function turnstileZapnuty(): boolean {
  return Boolean(turnstileSiteKey() && secretKey());
}

/** Adresa ověření: v produkci vždy Cloudflare, jinde případně testovací náhrada. */
export function siteverifyUrl(): string {
  const override = (process.env.TURNSTILE_SITEVERIFY_URL ?? "").trim();
  return override && process.env.NODE_ENV !== "production" ? override : SITEVERIFY;
}

/** Jen pro Better Auth plugin captcha: náhrada adresy mimo produkci, jinak undefined (výchozí Cloudflare). */
export function siteverifyOverride(): string | undefined {
  const url = siteverifyUrl();
  return url === SITEVERIFY ? undefined : url;
}

/**
 * Ověří token z widgetu (hlavička `x-captcha-response`). Bez zapnutého Turnstile vždy true.
 * Chyba sítě nebo odpověď bez `success` = neověřeno (false). Nikdy nevyhodí výjimku.
 */
export async function overTurnstile(token: string | null | undefined, ip?: string | null): Promise<boolean> {
  if (!turnstileZapnuty()) return true;
  if (!token) return false;
  try {
    const res = await fetch(siteverifyUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret: secretKey(), response: token, ...(ip ? { remoteip: ip } : {}) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      console.warn(`[turnstile] siteverify HTTP ${res.status}`);
      return false;
    }
    const data = (await res.json()) as { success?: unknown };
    return data.success === true;
  } catch (err) {
    console.warn("[turnstile] siteverify nedostupné:", err instanceof Error ? err.message : err);
    return false;
  }
}
