"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, CookingPot, Plus, Shield, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Spodní lišta na telefonu: nejvýš pět položek (Správa jen správci). „Obsah“ otevře rejstřík
 * na místě; mimo seznam receptů vede na seznam, který ho otevře (/recepty?obsah).
 */
export function TabBar({
  isAdmin,
  badge,
  onContents,
  empty = false,
}: {
  isAdmin: boolean;
  badge: number;
  onContents?: () => void;
  /** Žádný recept: „Obsah“ by nic neukázal, tak v liště není. */
  empty?: boolean;
}) {
  const path = usePathname();
  const item = (active: boolean) =>
    cn(
      "relative flex min-h-14 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1 px-0.5 text-[min(0.8125rem,3.6vw)] font-semibold leading-none",
      active ? "text-green" : "text-ink-3"
    );
  const tab = (href: string, label: string, Icon: typeof Plus, extra?: React.ReactNode) => (
    <Link href={href} className={item(path === href)} aria-current={path === href ? "page" : undefined}>
      <Icon className="h-6 w-6 shrink-0" aria-hidden="true" />
      <span>{label}</span>
      {extra}
    </Link>
  );

  return (
    <nav
      data-tabbar
      aria-label="Hlavní nabídka"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-rule-strong bg-wash px-safe-1 pb-[var(--safe-bottom)] print:hidden sm:hidden"
    >
      {tab("/recepty", "Recepty", CookingPot)}
      {empty ? null : onContents ? (
        <button type="button" onClick={onContents} className={item(false)}>
          <BookOpen className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span>Obsah</span>
        </button>
      ) : (
        // obyčejný odkaz: parametr si seznam přečte při načtení
        // eslint-disable-next-line @next/next/no-html-link-for-pages -- záměrně celé načtení
        <a href="/recepty?obsah" className={item(false)}>
          <BookOpen className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span>Obsah</span>
        </a>
      )}
      {tab("/recepty/novy", "Přidat", Plus)}
      {tab("/nastaveni", "Nastavení", Settings)}
      {isAdmin &&
        tab(
          "/admin",
          "Správa",
          Shield,
          badge > 0 && (
            <span
              className="nums absolute right-1/2 top-1 flex h-5 min-w-5 translate-x-5 items-center justify-center rounded-full bg-green px-1 text-xs text-white"
              title="Žádosti o nové heslo"
            >
              {badge}
              <span className="sr-only"> žádosti o nové heslo</span>
            </span>
          )
        )}
    </nav>
  );
}
