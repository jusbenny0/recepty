"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { Search, X, Heart } from "lucide-react";
import { RecipeCard, RecipeCardItem } from "@/components/recipe/RecipeCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn, compareRecipeTitles, normalizeText } from "@/lib/utils";

interface RecipeGridProps {
  initialRecipes: RecipeCardItem[];
  currentUserId?: string | null;
}

export function RecipeGrid({ initialRecipes, currentUserId }: RecipeGridProps) {
  const [favoriteOverrides, setFavoriteOverrides] = useState<Record<number, boolean>>({});
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [onlyFavorites, setOnlyFavorites] = useState(false);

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
        <p className="font-heading text-xl font-bold text-ink">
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
      {/* Hledání a ovládání */}
      <div className="space-y-3">
        <div className="flex gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
            <Input
              type="text"
              placeholder="Recept nebo surovina"
              aria-label="Hledat recept, surovinu nebo štítek"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={cn("h-12 bg-wash pl-11 border-transparent", searchQuery ? "pr-11" : "pr-4")}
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
              "inline-flex h-12 min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-full px-4 sm:px-5 text-sm font-bold transition-colors cursor-pointer",
              onlyFavorites ? "bg-green text-white" : "bg-wash text-ink-2 hover:bg-rule-strong"
            )}
          >
            <Heart className={cn("h-4 w-4", onlyFavorites && "fill-white")} />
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
              className={cn(
                "shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition-colors cursor-pointer",
                selectedTag === null ? "bg-green text-white" : "bg-wash text-ink-2 hover:bg-rule-strong"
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
                  className={cn(
                    "shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition-colors cursor-pointer",
                    isSelected ? "bg-green text-white" : "bg-wash text-ink-2 hover:bg-rule-strong"
                  )}
                >
                  #{tag}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Oblíbené — horizontální řada, jen pokud uživatel nějaké oblíbené má */}
      {showFavoriteShelf && (
        <div className="space-y-3">
          <h2 className="font-heading text-xl font-bold text-ink">Oblíbené</h2>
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
        {showFavoriteShelf && <h2 className="font-heading text-xl font-bold text-ink">Všechny recepty</h2>}
        {filteredRecipes.length === 0 ? (
          <div className="flex flex-col items-center gap-4 py-16 text-center">
            <p className="font-heading text-xl font-bold text-ink">
              {searchQuery
                ? `Pro „${searchQuery}“ nebyl nalezen žádný recept.`
                : selectedTag
                ? `Pod štítkem #${selectedTag} zatím není žádný recept.`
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
            {filteredRecipes.map((recipe) => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                currentUserId={currentUserId}
                onTagClick={(tag) => setSelectedTag(tag.toLowerCase())}
                onFavoriteToggle={handleFavoriteToggle}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
