/**
 * Návrat po přihlášení (D5): `/login?navrat=…` smí vést jen na stránku pozvánky do skupiny nebo složky.
 * Nic jiného (ani jiné vnitřní cesty), aby přihlášení nešlo zneužít k přesměrování jinam.
 */
export function bezpecnyNavrat(raw: string | null | undefined): string | null {
  if (!raw) return null;
  return /^\/(?:slozka-)?pozvanka\/[A-Za-z0-9_-]{43}$/.test(raw) ? raw : null;
}
