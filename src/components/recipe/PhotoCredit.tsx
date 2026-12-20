/**
 * Řádek „Foto: autor, licence“ pod fotkou receptu doplněnou z webu (scripts/fotky-z-webu.ts).
 * Jen když je vyplněný zdroj (recipes.photo_source, http/https); odkaz vede na stránku souboru.
 */
export function photoCreditInfo(source?: string | null, credit?: string | null): { href: string; text: string } | null {
  if (!source) return null;
  let url: URL;
  try {
    url = new URL(source);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  return { href: url.href, text: credit?.trim() || url.hostname.replace(/^www\./, "") };
}

export function PhotoCredit({ source, credit, className }: { source?: string | null; credit?: string | null; className?: string }) {
  const info = photoCreditInfo(source, credit);
  if (!info) return null;
  return (
    <p className={className ?? "mt-2 text-sm text-ink-3"}>
      <a
        href={info.href}
        target="_blank"
        rel="noopener"
        className="underline decoration-line underline-offset-4 hover:text-ink-2"
      >
        Foto: {info.text}
      </a>
    </p>
  );
}
