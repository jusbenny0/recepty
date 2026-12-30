"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { X, Search, Heart } from "lucide-react";
import { tagKeys } from "@/lib/tag-labels";
import { compareRecipeTitles, normalizeText } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { pismenaMrizky, pismenoNazvu } from "@/lib/pismeno";
import { cn } from "@/lib/utils";

export interface SidebarRecipe {
  id: number;
  title: string;
  photo_key: string;
  tags: string[];
  is_favorite: boolean;
  visibility: string;
}

interface SidebarDrawerProps {
  open: boolean;
  onClose: () => void;
  recipes: SidebarRecipe[];
  /** Nepoužívá se (filtry jsou od 21. 12. jen na hlavní stránce). D5: popisek filtru „recepty ze skupin“: název jediné skupiny účtu (Rodina), při víc skupinách „Skupiny“ */
  groupFilterLabel?: string;
}

/** Normalizace pro diacritics-insensitive hledání (ěščřžýáíé → escrzyaie). */
function normalize(s: string): string {
  return normalizeText(s);
}

/**
 * Vysouvací sidebar (klik na logo) — obsah kuchařky: hledání, filtry (štítky, oblíbené,
 * rodinné/soukromé) a prokliky na všechny recepty.
 */
export function SidebarDrawer({ open, onClose, recipes }: SidebarDrawerProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  // Přednanonormalizovaná data (jednou, ne při každém stisku klávesy)
  const normalized = useMemo(
    () =>
      recipes.map((r) => ({
        r,
        title: normalize(r.title),
        tags: r.tags?.map((t) => normalize(t)) ?? [],
        keys: tagKeys(r.tags),
      })),
    [recipes]
  );

  // Fokus do hledání při otevření (a11y: fokus do draweru)
  useEffect(() => {
    if (!open) return;
    // na telefonu by klávesnice hned zakryla seznam: fokus na „Zavřít“
    const phone = window.matchMedia("(max-width: 639px)").matches;
    const t = setTimeout(() => (phone ? closeBtnRef : inputRef).current?.focus(), 150);
    return () => clearTimeout(t);
  }, [open]);

  // Escape zavírá; focus trap uvnitř draweru; lock scrollu pozadí
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key === "Tab") {
        const focusables = document.querySelectorAll<HTMLElement>(
          "aside[role=dialog] a[href], aside[role=dialog] button, aside[role=dialog] input"
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  // Zpětná vazba 21. 12.: štítky a rychlé filtry jsou na hlavní stránce, tady jen obsah a hledání
  // (hledá se v názvu i ve štítcích).
  const filtered = useMemo(() => {
    const q = normalize(query);
    return normalized
      .filter(({ title, tags }) => !q || title.includes(q) || tags.some((t) => t.includes(q)))
      .map(({ r }) => r)
      // Abecedně jako v kuchařské knize (české řazení, bez ohledu na diakritiku/háčky)
      .sort((a, b) => compareRecipeTitles(a.title, b.title));
  }, [normalized, query]);

  // Abecední rejstřík (sestra 21. 12.): oddíly podle písmena bez diakritiky, mřížka „Skočit na písmeno“.
  const oddily = useMemo(() => {
    const map = new Map<string, SidebarRecipe[]>();
    filtered.forEach((r) => {
      const p = pismenoNazvu(r.title);
      map.set(p, [...(map.get(p) ?? []), r]);
    });
    // pořadí oddílů A–Z, „#“ na konec; uvnitř zůstává české řazení z `filtered`
    return Array.from(map.entries()).sort(([a], [b]) => (a === "#" ? 1 : b === "#" ? -1 : a.localeCompare(b)));
  }, [filtered]);
  const pocty = useMemo(() => new Map(oddily.map(([p, list]) => [p, list.length])), [oddily]);
  const navRef = useRef<HTMLElement>(null);
  const [aktivni, setAktivni] = useState<string | null>(null);
  const skocNa = (p: string) => {
    setAktivni(p);
    const el = navRef.current?.querySelector<HTMLElement>(`[data-pismeno="${p}"]`);
    if (el && navRef.current) navRef.current.scrollTo({ top: el.offsetTop, behavior: "smooth" }); // nav je relative = offsetParent
  };

  const hasFilters = Boolean(query);
  const resetFilters = useCallback(() => setQuery(""), []);

  // Keyboard navigation: ↑/↓ přes položky, Enter otevírá (Link je sám focusable)
  const listRef = useRef<HTMLDivElement>(null);
  const onListKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = Array.from(listRef.current?.querySelectorAll<HTMLElement>("a[href]") ?? []);
    if (!items.length) return;
    const idx = items.indexOf(document.activeElement as HTMLElement);
    const next =
      e.key === "ArrowDown"
        ? items[Math.min(idx + 1, items.length - 1)] ?? items[0]
        : items[Math.max(idx - 1, 0)] ?? items[items.length - 1];
    next?.focus();
  };

  if (!open) return null;

  return (
    <>
      {/* Overlay */}
      <div
        className="fixed inset-0 z-50 bg-ink/40"
        style={{ animation: "zoom-fade-in 200ms ease-out forwards" }}
        onClick={onClose}
        aria-hidden
      />
      {/* Drawer: jediný tichý stín tónovaný do zelené */}
      <aside
        className="sidebar-sheet fixed left-0 top-0 z-50 flex h-full w-[340px] max-w-[90vw] flex-col bg-paper pt-safe pb-[var(--safe-bottom)] pl-[var(--safe-left)] shadow-[8px_0_24px_rgba(42,26,18,0.12)]"
        style={{ animation: "sidebar-slide-in 220ms cubic-bezier(0.16, 1, 0.3, 1) forwards" }}
        role="dialog"
        aria-modal="true"
        aria-label="Obsah kuchařky"
      >
        {/* Hlavička */}
        <div className="flex h-16 shrink-0 items-center justify-between px-4">
          <span className="font-heading text-lg font-semibold text-ink">
            Obsah
            <span className="ml-2 text-sm font-normal text-ink-3">{filtered.length}</span>
          </span>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-sm text-ink-3 hover:bg-wash hover:text-ink cursor-pointer"
            aria-label="Zavřít obsah"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Hledání */}
        <div className="shrink-0 px-4 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
            <Input
              ref={inputRef}
              type="text"
              placeholder="Hledat v obsahu"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-12 bg-wash pl-10 pr-11"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-sm text-ink-3 hover:text-ink cursor-pointer"
                aria-label="Vymazat hledání"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Seznam receptů: číslovaný rejstřík */}
        <nav ref={navRef} className="relative flex-1 overflow-y-auto overscroll-contain px-4 py-2" aria-label="Recepty v obsahu">
          {filtered.length === 0 ? (
            <div className="space-y-2 py-8 text-center">
              <p className="text-sm text-ink-3">Nic neodpovídá hledání.</p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-[44px] text-sm font-semibold text-green hover:underline cursor-pointer"
                >
                  Zrušit hledání
                </button>
              )}
            </div>
          ) : (
            <div ref={listRef} onKeyDown={onListKeyDown}>
              {oddily.map(([p, list]) => {
                const zacatek = filtered.indexOf(list[0]);
                return (
                  <section key={p} data-pismeno={p} aria-label={`Písmeno ${p}`}>
                    <h3 className="sticky top-0 z-10 flex items-baseline gap-2 border-b-[1.5px] border-ink bg-paper pb-1 pt-2 font-heading text-2xl font-bold text-ink">
                      {p}
                      <span className="text-sm font-normal text-ink-3">{list.length}</span>
                    </h3>
                    <ol start={zacatek + 1}>
                      {list.map((r, i) => (
                        <li key={r.id}>
                          <Link
                            href={`/recepty/${r.id}`}
                            onClick={onClose}
                            className="group flex min-h-[44px] items-center gap-3 rounded-sm py-2 px-2 -mx-2 hover:bg-wash focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf"
                          >
                            <span className="w-6 shrink-0 text-right text-sm tabular-nums text-ink-3">{zacatek + i + 1}</span>
                            <span className="min-w-0 flex-1 truncate font-heading text-base font-semibold text-ink group-hover:underline underline-offset-2">
                              {r.title}
                            </span>
                            {r.is_favorite && (
                              <Heart className="h-4 w-4 shrink-0 fill-heart text-heart" aria-label="Oblíbený" />
                            )}
                          </Link>
                        </li>
                      ))}
                    </ol>
                  </section>
                );
              })}
            </div>
          )}
        </nav>

        {/* Abeceda pod seznamem (sestra 22. 12.): drží u spodního okraje, seznam nad ní roluje sám */}
        {!query && (
          <div className="shrink-0 border-t-[1.5px] border-rule px-4 pb-3 pt-3">
            <p className="mb-2 text-sm font-semibold text-ink-3">Skočit na písmeno</p>
            <div className="grid grid-cols-7 gap-1.5">
              {pismenaMrizky(pocty).map((p) => {
                const ma = (pocty.get(p) ?? 0) > 0;
                return (
                  <button
                    key={p}
                    type="button"
                    disabled={!ma}
                    onClick={() => skocNa(p)}
                    aria-label={ma ? `Recepty na ${p}` : `Na ${p} není žádný recept`}
                    className={cn(
                      "h-11 rounded-sm border-[1.5px] text-lg font-bold transition-colors",
                      !ma && "cursor-default border-rule bg-transparent font-normal text-ink-3/50",
                      ma && aktivni === p && "cursor-pointer border-green bg-green text-white",
                      ma && aktivni !== p && "cursor-pointer border-line bg-wash text-ink hover:bg-rule-strong"
                    )}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
