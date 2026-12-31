/**
 * Návrat po přihlášení (D5): `/login?navrat=…` smí vést jen na pozvánku nebo do nastavení.
 * Nic jiného (ani jiné vnitřní cesty), aby přihlášení nešlo zneužít k přesměrování jinam.
 */
export function bezpecnyNavrat(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (/^\/nastaveni(?:\/(?:profil|zabezpeceni|sdileni|vareni|emaily|data|napoveda))?(?:\?[^#\r\n]*)?$/.test(raw)) return raw;
  return /^\/(?:sekce-)?pozvanka\/[A-Za-z0-9_-]{43}$/.test(raw) ? raw : null;
}
