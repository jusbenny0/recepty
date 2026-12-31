/**
 * Odesílání e-mailů (D4, docs/PRODUKCE.md kap. 3.2).
 *
 * - S `RESEND_API_KEY`: Resend přes fetch (bez SDK a nové závislosti), timeout 10 s.
 * - Bez klíče: jen řádek do logu. Odkaz s tokenem se do logu píše jen mimo produkci (dev a testy),
 *   v produkci jen šablona, účet a doména adresy. Celá adresa ani token se do produkčního logu nikdy nedostanou
 *   (kap. 8: „do logu nikdy tokeny, hesla ani celé e-maily“).
 * - Adresy v doménách `.local` (`<jméno>@recepty.local` ze stávajících účtů) se neposílají nikdy, ani s klíčem.
 * - Nikdy nevyhodí výjimku: chyba odeslání se jen zaloguje (Better Auth volá odeslání uvnitř požadavku).
 *
 * Proměnné prostředí se čtou při každém volání (klíč jde doplnit do `.env` a stačí restart).
 */
import type { EmailZprava } from "@/lib/email-sablony";

export type VysledekEmailu = "lokalni-preskoceno" | "jen-log" | "odeslano" | "chyba";

const RESEND_URL = "https://api.resend.com/emails";
const VYCHOZI_OD = "Receptář <no-reply@send.bmq.cz>";
const VYCHOZI_ODPOVED = "adam@bmq.cz";
const TIMEOUT_MS = 10_000;

export function kontaktProOdpoved() {
  return process.env.EMAIL_REPLY_TO?.trim() || VYCHOZI_ODPOVED;
}

const jeProdukce = () => process.env.NODE_ENV === "production";

/** Adresa, na kterou se nic neposílá: bez @, nebo v doméně `.local` (např. `jmeno@recepty.local`). */
export function jeLokalniAdresa(email: string | null | undefined): boolean {
  if (!email) return true;
  const at = email.lastIndexOf("@");
  if (at < 1) return true;
  const domena = email.slice(at + 1).trim().toLowerCase();
  return !domena || domena === "local" || domena.endsWith(".local");
}

/** Skutečná adresa (ne vymyšlená `@recepty.local`). */
export const maSkutecnyEmail = (email: string | null | undefined) => !jeLokalniAdresa(email);

/**
 * Půjde e-mail k uživateli opravdu doručit? V produkci jen s `RESEND_API_KEY`. Mimo produkci ano
 * (odkaz skončí v logu serveru, odkud ho vývojář nebo test přečte).
 */
export function emailyZapnute(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim()) || !jeProdukce();
}

/** Do logu jen doména adresy. */
function domenaAdresy(email: string): string {
  const at = email.lastIndexOf("@");
  return at >= 0 ? email.slice(at + 1).toLowerCase() : "?";
}

type Odposlech = (zprava: EmailZprava, vysledek: VysledekEmailu) => void;
let odposlech: Odposlech | null = null;

/** Jen pro testy ve stejném procesu (scripts/test-email.ts). V produkci se nevolá nikdy. */
export function nastavOdposlechProTesty(fn: Odposlech | null): void {
  if (jeProdukce()) return;
  odposlech = fn;
}

export interface MoznostiOdeslani {
  /** Jen pro testy: náhrada globálního fetch. */
  fetchImpl?: typeof fetch;
  /** Id účtu do logu (ne adresa). */
  userId?: string;
}

export async function posliEmail(zprava: EmailZprava, moznosti: MoznostiOdeslani = {}): Promise<VysledekEmailu> {
  const vysledek = await odesli(zprava, moznosti);
  if (odposlech && !jeProdukce()) {
    try {
      odposlech(zprava, vysledek);
    } catch {
      // test nesmí shodit odeslání
    }
  }
  return vysledek;
}

async function odesli(zprava: EmailZprava, { fetchImpl, userId }: MoznostiOdeslani): Promise<VysledekEmailu> {
  const kdo = `${userId ? `účet ${userId}, ` : ""}adresa na ${domenaAdresy(zprava.to)}`;
  const popis = `[email] ${zprava.sablona} (${kdo})`;

  if (jeLokalniAdresa(zprava.to)) {
    console.info(`${popis}: neodesláno, adresa bez skutečné domény.`);
    return "lokalni-preskoceno";
  }

  const klic = process.env.RESEND_API_KEY?.trim();
  if (!klic) {
    // Odkaz obsahuje jednorázový token: do logu jen mimo produkci.
    const odkaz = jeProdukce() ? "" : ` Odkaz: ${zprava.odkaz}`;
    console.info(`${popis}: neodesláno, chybí RESEND_API_KEY (jen log).${odkaz}`);
    return "jen-log";
  }

  try {
    const res = await (fetchImpl ?? fetch)(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${klic}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM?.trim() || VYCHOZI_OD,
        to: [zprava.to],
        subject: zprava.subject,
        html: zprava.html,
        text: zprava.text,
        reply_to: kontaktProOdpoved(),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      // Tělo odpovědi se neloguje (může obsahovat adresu).
      console.error(`${popis}: Resend odmítl odeslání (HTTP ${res.status}).`);
      return "chyba";
    }
    console.info(`${popis}: odesláno.`);
    return "odeslano";
  } catch (err) {
    const nazev = err instanceof Error ? err.name : "chyba";
    console.error(`${popis}: odeslání selhalo (${nazev}).`);
    return "chyba";
  }
}
