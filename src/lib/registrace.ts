/**
 * Vypínač registrace (D7, docs/PRODUKCE.md kap. 10). Registrace je otevřená jen když:
 * - `.env` má `REGISTRACE=zapnuta` (Adamovo „ano“ ke spuštění), a zároveň
 * - jdou doručit e-maily (`emailyZapnute()`: v produkci jen s `RESEND_API_KEY`).
 * Bez e-mailů by nový účet nikdy nepotvrdil adresu (`requireEmailVerification`) a nepřihlásil se, proto ani
 * zapnutý vypínač registraci neotevře. Better Auth čte nastavení při startu: změna `.env` chce restart služby.
 */
import { emailyZapnute } from "@/lib/email";

export function registraceZapnutaVEnv(): boolean {
  return (process.env.REGISTRACE ?? "").trim() === "zapnuta";
}

export function registraceOtevrena(): boolean {
  return registraceZapnutaVEnv() && emailyZapnute();
}
