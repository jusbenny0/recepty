/**
 * Captcha „až po chybách“ u přihlášení (D7, docs/PRODUKCE.md kap. 5.1). Plugin captcha Better Auth platí plošně
 * pro endpoint a rozbil by appku (bearer, bez widgetu), proto vlastní počítadlo:
 * - neúspěšná přihlášení se počítají zvlášť podle identifikátoru (jméno / e-mail, malými písmeny) a podle IP,
 * - po 5 chybách za 15 min (kterékoli z obou) chce další pokus token Turnstile v `x-captcha-response`,
 *   jinak 403 `CAPTCHA_REQUIRED`; úspěšné přihlášení počítadlo identifikátoru vynuluje.
 * Bez klíčů Turnstile (turnstileZapnuty() = false) se captcha nevyžaduje nikdy: nikdo by ji nemohl vyplnit.
 * Paměť procesu (jedna instance, po restartu se nuluje), stejně jako src/lib/limit.ts.
 */
import { povolit, vynuluj, zbyva, type Limit } from "@/lib/limit";

export const CHYB_DO_CAPTCHY: Limit = { max: 5, oknoMs: 15 * 60 * 1000 };

const klicId = (identifikator: string) => `prihlaseni-chyba:id:${identifikator.trim().toLowerCase()}`;
const klicIp = (ip: string) => `prihlaseni-chyba:ip:${ip}`;

/** Chce další pokus captchu? (Bez ohledu na to, jestli je Turnstile zapnutý; to rozhoduje volající.) */
export function chceCaptchu(identifikator: string | null, ip: string | null, now = Date.now()): boolean {
  if (identifikator && !zbyva(klicId(identifikator), CHYB_DO_CAPTCHY, now)) return true;
  if (ip && !zbyva(klicIp(ip), CHYB_DO_CAPTCHY, now)) return true;
  return false;
}

// Odmítnutý pokus se nezapočte, takže neprodlužuje čekání.
const dvojice = { max: 10, oknoMs: 15 * 60_000 };
const ucet = { max: 30, oknoMs: 15 * 60_000 };
const klicDvojice = (id: string, ip: string | null) => JSON.stringify([klicId(id), ip]);

export function smiPrihlaseni(id: string | null, ip: string | null, now = Date.now()) {
  return !id || (zbyva(klicDvojice(id, ip), dvojice, now) && zbyva(klicId(id) + ":ucet", ucet, now));
}

export function zaznamenejChybu(identifikator: string | null, ip: string | null, now = Date.now()): void {
  if (identifikator) {
    povolit(klicDvojice(identifikator, ip), dvojice, now);
    povolit(klicId(identifikator) + ":ucet", ucet, now);
    povolit(klicId(identifikator), CHYB_DO_CAPTCHY, now);
  }
  if (ip) povolit(klicIp(ip), CHYB_DO_CAPTCHY, now);
}

/** Úspěšné přihlášení: počítadlo identifikátoru se vynuluje (IP ne, aby se nedalo „čistit“ vlastním účtem). */
export function zaznamenejUspech(identifikator: string | null, ip: string | null = null): void {
  if (identifikator) {
    vynuluj(klicDvojice(identifikator, ip));
    vynuluj(klicId(identifikator) + ":ucet");
  }
  if (identifikator) vynuluj(klicId(identifikator));
}

/** Identifikátor z těla přihlášení (`/sign-in/username` → username, `/sign-in/email` → email). */
export function identifikatorPrihlaseni(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const b = body as { username?: unknown; email?: unknown };
  const v = typeof b.username === "string" ? b.username : typeof b.email === "string" ? b.email : null;
  return v && v.trim() ? v.trim().toLowerCase() : null;
}
