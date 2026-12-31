/**
 * Captcha „až po chybách“ u přihlášení (D7, docs/PRODUKCE.md kap. 5.1). Plugin captcha Better Auth platí plošně
 * pro endpoint a rozbil by appku (bearer, bez widgetu), proto vlastní počítadlo:
 * - neúspěšná přihlášení se počítají zvlášť podle identifikátoru (jméno / e-mail, malými písmeny) a podle IP,
 * - po 5 chybách za 15 min (z IP, nebo na účet z IP, která už na něm chybovala) chce další pokus token Turnstile v `x-captcha-response`,
 *   jinak 403 `CAPTCHA_REQUIRED`; úspěšné přihlášení vynuluje jen dvojici účet a IP.
 * Bez klíčů Turnstile (turnstileZapnuty() = false) se captcha nevyžaduje nikdy: nikdo by ji nemohl vyplnit.
 * Paměť procesu (jedna instance, po restartu se nuluje), stejně jako src/lib/limit.ts.
 */
import { createHash } from "node:crypto";
import { sitKlienta } from "@/lib/client-ip";
import { povolit, vynuluj, zbyva, type Limit } from "@/lib/limit";

export const CHYB_DO_CAPTCHY: Limit = { max: 5, oknoMs: 15 * 60 * 1000 };
const dvojice = { max: 10, oknoMs: 15 * 60_000 };
const ucet = { max: 30, oknoMs: 15 * 60_000 };

// Otisk drží klíče stejně dlouhé, ať je vstup jakkoli dlouhý.
const otisk = (v: string) => createHash("sha256").update(v).digest("base64url");
const klicId = (identifikator: string) => `prihlaseni-chyba:id:${otisk(identifikator.trim().toLowerCase())}`;
const klicIp = (ip: string) => `prihlaseni-chyba:ip:${otisk(sitKlienta(ip))}`;
const klicDvojice = (id: string, ip: string | null) => JSON.stringify([klicId(id), ip && otisk(sitKlienta(ip))]);

/** Z téhle IP na tenhle účet zatím žádná chyba: cizí pokusy odjinud ji nesmí zastavit. */
const bezChyby = (id: string, ip: string | null, now: number) => zbyva(klicDvojice(id, ip), { ...dvojice, max: 1 }, now);

/** Chce další pokus captchu? (Bez ohledu na to, jestli je Turnstile zapnutý; to rozhoduje volající.) */
export function chceCaptchu(identifikator: string | null, ip: string | null, now = Date.now()): boolean {
  if (identifikator && !bezChyby(identifikator, ip, now) && !zbyva(klicId(identifikator), CHYB_DO_CAPTCHY, now)) return true;
  if (ip && !zbyva(klicIp(ip), CHYB_DO_CAPTCHY, now)) return true;
  return false;
}

// Odmítnutý pokus se nezapočte, takže neprodlužuje čekání. Po vyčerpání stropu účtu má IP bez chyby ještě jeden pokus.
export function smiPrihlaseni(id: string | null, ip: string | null, now = Date.now()) {
  if (!id) return true;
  if (!zbyva(klicDvojice(id, ip), dvojice, now)) return false;
  return zbyva(klicId(id) + ":ucet", ucet, now) || bezChyby(id, ip, now);
}

export function zaznamenejChybu(identifikator: string | null, ip: string | null, now = Date.now()): void {
  if (identifikator) {
    povolit(klicDvojice(identifikator, ip), dvojice, now);
    povolit(klicId(identifikator) + ":ucet", ucet, now);
    povolit(klicId(identifikator), CHYB_DO_CAPTCHY, now);
  }
  if (ip) povolit(klicIp(ip), CHYB_DO_CAPTCHY, now);
}

/** Úspěšné přihlášení nuluje jen vlastní dvojici účet a IP; chyby odjinud se tím nesmažou. */
export function zaznamenejUspech(identifikator: string | null, ip: string | null = null): void {
  if (identifikator) vynuluj(klicDvojice(identifikator, ip));
}

/** Údaj z těla přihlášení podle cesty; pole navíc se neberou v úvahu. Ostatní cesty (druhý faktor) nemají žádný. */
export function identifikatorPrihlaseni(path: string, body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const b = body as { username?: unknown; email?: unknown };
  const v = path === "/sign-in/email" ? b.email : path === "/sign-in/username" ? b.username : null;
  return typeof v === "string" && v.trim() ? v.trim().toLowerCase() : null;
}
