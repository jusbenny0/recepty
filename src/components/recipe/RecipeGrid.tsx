"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { Search, X, Heart } from "lucide-react";
import { RecipeCard, RecipeCardItem } from "@/components/recipe/RecipeCard";
import { TimerBar } from "@/components/recipe/TimerBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn, compareRecipeTitles, normalizeText } from "@/lib/utils";
import { tagLabel } from "@/lib/tag-labels";

interface RecipeGridProps {
  initialRecipes: RecipeCardItem[];
  currentUserId?: string | null;
}

// Filtry seznamu (hledání, štítek, jen oblíbené) přežijí návrat z detailu v rámci
// jedné návštěvy — záměrně sessionStorage, ne localStorage (viz PLAN Z3).
const FILTERS_STORAGE_KEY = "recepty_list_filters";

interface StoredFilters {
  searchQuery: string;
  selectedTag: string | null;
  onlyFavorites: boolean;
}

export function RecipeGrid({ initialRecipes, currentUserId }: RecipeGridProps) {
  const [favoriteOverrides, setFavoriteOverrides] = useState<Record<number, boolean>>({});
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  // Obnovit filtry ze sessionStorage po mountu. Toto je legitimní synchronizace
  // s externím úložištěm (ne odvozený stav z props) — proto setState v efektu;
  // nižší blik je přijatelný (viz PLAN Z3).
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(FILTERS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<StoredFilters>;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- obnova z externího úložiště při mountu, ne odvozený stav
      if (typeof parsed.searchQuery === "string") setSearchQuery(parsed.searchQuery);
      if (typeof parsed.selectedTag === "string" || parsed.selectedTag === null) {
        setSelectedTag(parsed.selectedTag ?? null);
      }
      if (typeof parsed.onlyFavorites === "boolean") setOnlyFavorites(parsed.onlyFavorites);
    } catch {
      // sessionStorage nedostupné (soukromý režim apod.) — tiše ignorovat.
    }
  }, []);

  // Uložit filtry při každé změně.
  useEffect(() => {
    try {
      const data: StoredFilters = { searchQuery, selectedTag, onlyFavorites };
      sessionStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignorovat
    }
  }, [searchQuery, selectedTag, onlyFavorites]);

  // Compute recipes with local optimistic favorite overrides
  const recipes = useMemo(() => {
    return initialRecipes.map((r) => {
      if (favoriteOverrides[r.id] !== undefined) {
        return { ...r, is_favorite: favoriteOverrides[r.id] };
      }
      return r;
    });
  }, [initialRecipes, favoriteOverrides]);

  // Handle favorite toggle from child card
  const handleFavoriteToggle = (id: number, newFav: boolean) => {
    setFavoriteOverrides((prev) => ({ ...prev, [id]: newFav }));
  };

  // Extract all unique tags
  const allTags = useMemo(() => {
    const set = new Set<string>();
    recipes.forEach((r) => {
      r.tags?.forEach((t) => {
        if (t.trim()) set.add(t.trim().toLowerCase());
      });
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, "cs"));
  }, [recipes]);

  // Oblíbené recepty (pro horizontální řadu nad mřížkou) — bez ohledu na aktivní filtry
  const favoriteRecipes = useMemo(() => {
    return recipes
      .filter((r) => r.is_favorite)
      .sort((a, b) => compareRecipeTitles(a.title, b.title));
  }, [recipes]);

  // Filter and sort recipes: favorites first, then Czech alphabetical order
  const filteredRecipes = useMemo(() => {
    const q = normalizeText(searchQuery);

    return recipes
      .filter((r) => {
        // Tag filter
        if (selectedTag) {
          const hasTag = r.tags?.some(
            (t) => t.trim().toLowerCase() === selectedTag.toLowerCase()
          );
          if (!hasTag) return false;
        }

        // Favorites filter
        if (onlyFavorites && !r.is_favorite) {
          return false;
        }

        // Search query filter (title, description, tags, suroviny) — bez ohledu na diakritiku
        if (q) {
          const matchTitle = normalizeText(r.title).includes(q);
          const matchDesc = r.description ? normalizeText(r.description).includes(q) : false;
          const matchTag = r.tags?.some((t) => normalizeText(t).includes(q));
          const matchIngredient = r.ingredients?.some((ing) => normalizeText(ing.name).includes(q));
          if (!matchTitle && !matchDesc && !matchTag && !matchIngredient) return false;
        }

        return true;
      })
      .sort((a, b) => {
        // Favorites always at the top
        const aFav = Boolean(a.is_favorite);
        const bFav = Boolean(b.is_favorite);
        if (aFav && !bFav) return -1;
        if (!aFav && bFav) return 1;
        // …pak abecedně (česky, bez diakritiky)
        return compareRecipeTitles(a.title, b.title);
      });
  }, [recipes, searchQuery, selectedTag, onlyFavorites]);

  const hasActiveFilters = Boolean(searchQuery || selectedTag || onlyFavorites);
  const showFavoriteShelf = favoriteRecipes.length > 0 && !hasActiveFilters;

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedTag(null);
    setOnlyFavorites(false);
  };

  if (recipes.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <p className="font-heading text-xl font-semibold text-ink">
          {!currentUserId
            ? "V kuchařce zatím nejsou žádné veřejné recepty."
            : "Váš receptář je zatím prázdný."}
        </p>
        <Link href={currentUserId ? "/recepty/novy" : "/login"}>
          <Button size="default">{currentUserId ? "Přidat recept" : "Přihlásit se"}</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Běžící minutka z detailu: plovoucí pilulka zpět na recept */}
      <div className="fixed bottom-4 right-4 z-30 pb-safe">
        <TimerBar compact />
      </div>
      {/* Hledání a ovládání */}
      <div className="space-y-3">
        <div className="flex gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-3" />
            <Input
              type="text"
              placeholder="Recept nebo surovina"
              aria-label="Hledat recept, surovinu nebo štítek"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={cn("h-12 bg-wash pl-11", searchQuery ? "pr-12" : "pr-4")}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-ink-3 hover:text-ink cursor-pointer"
                aria-label="Vymazat hledání"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setOnlyFavorites((prev) => !prev)}
            aria-pressed={onlyFavorites}
            className={cn(
              "inline-flex h-12 min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-sm border-[1.5px] px-3.5 sm:px-5 text-base font-semibold transition-colors cursor-pointer",
              onlyFavorites ? "border-green bg-green text-white" : "border-line bg-wash text-ink hover:bg-rule-strong"
            )}
          >
            <Heart className={cn("h-5 w-5", onlyFavorites && "fill-white")} />
            <span className="sm:hidden">Oblíbené</span>
            <span className="hidden sm:inline">Jen oblíbené</span>
          </button>
        </div>

        {/* Filtr štítků — pilulky */}
        {allTags.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            <button
              type="button"
              onClick={() => setSelectedTag(null)}
              aria-pressed={selectedTag === null}
              className={cn(
                "min-h-[44px] shrink-0 whitespace-nowrap rounded-sm border-[1.5px] px-4 text-base font-semibold transition-colors cursor-pointer",
                selectedTag === null ? "border-green bg-green text-white" : "border-line bg-wash text-ink hover:bg-rule-strong"
              )}
            >
              Všechny
            </button>
            {allTags.map((tag) => {
              const isSelected = selectedTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag(isSelected ? null : tag)}
                  aria-pressed={isSelected}
                  className={cn(
                    "min-h-[44px] shrink-0 whitespace-nowrap rounded-sm border-[1.5px] px-4 text-base font-semibold transition-colors cursor-pointer",
                    isSelected ? "border-green bg-green text-white" : "border-line bg-wash text-ink hover:bg-rule-strong"
                  )}
                >
                  {tagLabel(tag)}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Oblíbené — horizontální řada, jen pokud uživatel nějaké oblíbené má */}
      {showFavoriteShelf && (
        <div className="space-y-3">
          <h2 className="font-heading text-xl font-semibold text-ink">Oblíbené</h2>
          <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-none">
            {favoriteRecipes.map((recipe) => (
              <div key={recipe.id} className="w-[220px] shrink-0 sm:w-[260px]">
                <RecipeCard
                  recipe={recipe}
                  currentUserId={currentUserId}
                  onTagClick={(tag) => setSelectedTag(tag.toLowerCase())}
                  onFavoriteToggle={handleFavoriteToggle}
                  size="large"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mřížka nebo prázdný výsledek */}
      <div className="space-y-3">
        {showFavoriteShelf && <h2 className="font-heading text-xl font-semibold text-ink">Všechny recepty</h2>}
        {filteredRecipes.length === 0 ? (
          <div className="flex flex-col items-center gap-4 py-16 text-center">
            <p className="font-heading text-xl font-semibold text-ink">
              {searchQuery
                ? `Pro „${searchQuery}“ nebyl nalezen žádný recept.`
                : selectedTag
                ? `Pod štítkem „${tagLabel(selectedTag)}“ zatím není žádný recept.`
                : onlyFavorites
                ? !currentUserId
                  ? "Pro zobrazení oblíbených receptů se prosím přihlaste."
                  : "Zatím nemáte označené žádné oblíbené recepty."
                : "Zadaným kritériím neodpovídá žádný recept."}
            </p>
            {hasActiveFilters && (
              <Button type="button" variant="outline" onClick={resetFilters}>
                Zrušit filtry
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-3 lg:grid-cols-3 lg:gap-5 xl:grid-cols-4">
            {filteredRecipes.map((recipe, index) => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                currentUserId={currentUserId}
                onTagClick={(tag) => setSelectedTag(tag.toLowerCase())}
                onFavoriteToggle={handleFavoriteToggle}
                priority={index < 4}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
