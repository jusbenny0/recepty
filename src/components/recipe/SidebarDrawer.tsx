"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { X, Search, Heart, Globe } from "lucide-react";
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
}

/** Normalizace pro diacritics-insensitive hledání (ěščřžýáíé → escrzyaie). */
function normalize(s: string): string {
  return normalizeText(s);
}

/**
 * Vysouvací sidebar (klik na logo) — obsah kuchařky: hledání, filtry (štítky, oblíbené,
 * veřejné/soukromé) a prokliky na všechny recepty.
 */
export function SidebarDrawer({ open, onClose, recipes }: SidebarDrawerProps) {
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

  const allTags = useMemo(() => {
    const set = new Set<string>();
    recipes.forEach((r) => r.tags?.forEach((t) => t.trim() && set.add(t.trim().toLowerCase())));
    return Array.from(set).sort();
  }, [recipes]);

  // Počty receptů per tag (badge na štítcích) — předpočítané
  const tagCounts = useMemo(() => {
    const map = new Map<string, number>();
    recipes.forEach((r) =>
      r.tags?.forEach((t) => {
        const key = t.trim().toLowerCase();
        if (key) map.set(key, (map.get(key) ?? 0) + 1);
      })
    );
    return map;
  }, [recipes]);

  const filtered = useMemo(() => {
    const q = normalize(query);
    return normalized
      .filter(({ r, title, tags }) => {
        if (onlyFav && !r.is_favorite) return false;
        if (onlyPublic && r.visibility !== "public") return false;
        if (selectedTag && !tags.includes(selectedTag)) return false;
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
        className="fixed left-0 top-0 z-50 flex h-full w-[340px] max-w-[90vw] flex-col bg-paper shadow-[12px_0_32px_rgba(35,120,74,0.14)]"
        style={{ animation: "sidebar-slide-in 220ms cubic-bezier(0.16, 1, 0.3, 1) forwards" }}
        role="dialog"
        aria-modal="true"
        aria-label="Obsah kuchařky"
      >
        {/* Hlavička */}
        <div className="flex h-16 shrink-0 items-center justify-between px-4">
          <span className="font-heading text-lg font-bold text-ink">
            Obsah
            <span className="ml-2 text-sm font-normal text-ink-3">{filtered.length}</span>
          </span>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-full text-ink-3 hover:bg-wash hover:text-ink cursor-pointer"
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
              className="h-11 bg-wash border-transparent pl-10 pr-9"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-ink-3 hover:text-ink cursor-pointer"
                aria-label="Vymazat hledání"
              >
                <X className="h-3.5 w-3.5" />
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
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                onlyFav ? "bg-green text-white" : "bg-wash text-ink-2 hover:bg-rule-strong"
              )}
            >
              <Heart className={cn("h-3 w-3", onlyFav && "fill-white")} />
              Oblíbené
            </button>
            <button
              type="button"
              onClick={() => setOnlyPublic((v) => !v)}
              aria-pressed={onlyPublic}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                onlyPublic ? "bg-green text-white" : "bg-wash text-ink-2 hover:bg-rule-strong"
              )}
            >
              <Globe className="h-3 w-3" />
              Veřejné
            </button>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-semibold text-green hover:underline cursor-pointer"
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
                      "inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                      active ? "bg-green text-white" : "bg-wash text-ink-2 hover:bg-rule-strong"
                    )}
                  >
                    #{tag}
                    <span className={cn("text-[10px]", active ? "text-white/80" : "text-ink-3")}>{count}</span>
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
                  className="text-xs font-semibold text-green hover:underline cursor-pointer"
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
                    className="group flex min-h-[44px] items-center gap-3 rounded-full py-2 px-2 -mx-2 hover:bg-wash focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf"
                  >
                    <span className="w-6 shrink-0 text-right text-[13px] tabular-nums text-ink-3">
                      {idx + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-heading text-[15px] font-semibold text-ink group-hover:underline underline-offset-2">
                      {r.title}
                    </span>
                    {r.is_favorite && (
                      <Heart className="h-3.5 w-3.5 shrink-0 fill-heart text-heart" aria-label="Oblíbený" />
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
