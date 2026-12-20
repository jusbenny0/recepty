"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { X, Search, Heart, Users } from "lucide-react";
import { tagKeys, tagLabel } from "@/lib/tag-labels";
import { cn, compareRecipeTitles, normalizeText } from "@/lib/utils";
import { Input } from "@/components/ui/input";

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
  /** D5: popisek filtru „recepty ze skupin“: název jediné skupiny účtu (Rodina), při víc skupinách „Skupiny“ */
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
export function SidebarDrawer({ open, onClose, recipes, groupFilterLabel = "Rodina" }: SidebarDrawerProps) {
  const [query, setQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [onlyFav, setOnlyFav] = useState(false);
  const [onlyPublic, setOnlyPublic] = useState(false);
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
    const t = setTimeout(() => inputRef.current?.focus(), 150);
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

  // Štítky podle klíče (tagKey), aby „bez-masa“ a „Bezmasé“ ze starých dat nebyly dva filtry
  const allTags = useMemo(() => {
    const set = new Set<string>();
    normalized.forEach(({ keys }) => keys.forEach((k) => set.add(k)));
    return Array.from(set).sort((a, b) => tagLabel(a).localeCompare(tagLabel(b), "cs"));
  }, [normalized]);

  // Počty receptů per tag (badge na štítcích) — předpočítané
  const tagCounts = useMemo(() => {
    const map = new Map<string, number>();
    normalized.forEach(({ keys }) => keys.forEach((k) => map.set(k, (map.get(k) ?? 0) + 1)));
    return map;
  }, [normalized]);

  const filtered = useMemo(() => {
    const q = normalize(query);
    return normalized
      .filter(({ r, title, tags, keys }) => {
        if (onlyFav && !r.is_favorite) return false;
        if (onlyPublic && r.visibility === "private") return false;
        if (selectedTag && !keys.includes(selectedTag)) return false;
        if (q && !(title.includes(q) || tags.some((t) => t.includes(q)))) return false;
        return true;
      })
      .map(({ r }) => r)
      // Abecedně jako v kuchařské knize (české řazení, bez ohledu na diakritiku/háčky)
      .sort((a, b) => compareRecipeTitles(a.title, b.title));
  }, [normalized, query, selectedTag, onlyFav, onlyPublic]);

  const hasFilters = Boolean(query || selectedTag || onlyFav || onlyPublic);

  const resetFilters = useCallback(() => {
    setQuery("");
    setSelectedTag(null);
    setOnlyFav(false);
    setOnlyPublic(false);
  }, []);

  // Keyboard navigation: ↑/↓ přes položky, Enter otevírá (Link je sám focusable)
  const listRef = useRef<HTMLOListElement>(null);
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
        className="fixed left-0 top-0 z-50 flex h-full w-[340px] max-w-[90vw] flex-col bg-paper pt-safe pb-[var(--safe-bottom)] pl-[var(--safe-left)] shadow-[8px_0_24px_rgba(42,26,18,0.12)]"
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
          {/* Rychlé filtry */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyFav((v) => !v)}
              aria-pressed={onlyFav}
              className={cn(
                "inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border-[1.5px] px-3 text-sm font-semibold transition-colors cursor-pointer",
                onlyFav ? "border-green bg-green text-white" : "border-line bg-wash text-ink-2 hover:bg-rule-strong"
              )}
            >
              <Heart className={cn("h-4 w-4", onlyFav && "fill-white")} />
              Oblíbené
            </button>
            <button
              type="button"
              onClick={() => setOnlyPublic((v) => !v)}
              aria-pressed={onlyPublic}
              className={cn(
                "inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border-[1.5px] px-3 text-sm font-semibold transition-colors cursor-pointer",
                onlyPublic ? "border-green bg-green text-white" : "border-line bg-wash text-ink-2 hover:bg-rule-strong"
              )}
            >
              <Users className="h-4 w-4 shrink-0" />
              <span className="max-w-[16ch] truncate">{groupFilterLabel}</span>
            </button>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[44px] px-1 text-sm font-semibold text-green hover:underline cursor-pointer"
              >
                Zrušit
              </button>
            )}
          </div>
          {/* Štítky s počty */}
          {allTags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {allTags.map((tag) => {
                const active = selectedTag === tag;
                const count = tagCounts.get(tag) ?? 0;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedTag(active ? null : tag)}
                    aria-pressed={active}
                    className={cn(
                      "inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border-[1.5px] px-3 text-sm font-semibold transition-colors cursor-pointer",
                      active ? "border-green bg-green text-white" : "border-line bg-wash text-ink-2 hover:bg-rule-strong"
                    )}
                  >
                    {tagLabel(tag)}
                    <span className={cn("nums text-sm font-normal", active ? "text-white" : "text-ink-3")}>{count}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Seznam receptů: číslovaný rejstřík */}
        <nav className="flex-1 overflow-y-auto overscroll-contain px-4 py-2" aria-label="Recepty v obsahu">
          {filtered.length === 0 ? (
            <div className="space-y-2 py-8 text-center">
              <p className="text-sm text-ink-3">Nic neodpovídá filtru.</p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-[44px] text-sm font-semibold text-green hover:underline cursor-pointer"
                >
                  Zrušit filtry
                </button>
              )}
            </div>
          ) : (
            <ol ref={listRef} onKeyDown={onListKeyDown}>
              {filtered.map((r, idx) => (
                <li key={r.id}>
                  <Link
                    href={`/recepty/${r.id}`}
                    onClick={onClose}
                    className="group flex min-h-[44px] items-center gap-3 rounded-sm py-2 px-2 -mx-2 hover:bg-wash focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf"
                  >
                    <span className="w-6 shrink-0 text-right text-sm tabular-nums text-ink-3">
                      {idx + 1}
                    </span>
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
          )}
        </nav>
      </aside>
    </>
  );
}
