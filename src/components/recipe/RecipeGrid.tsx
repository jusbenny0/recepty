"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { Search, Plus, UtensilsCrossed, Heart, X, Sparkles, LogIn } from "lucide-react";
import { RecipeCard, RecipeCardItem } from "@/components/recipe/RecipeCard";
import { Button } from "@/components/ui/button";
import { getTagColor } from "@/lib/tag-colors";
import { cn } from "@/lib/utils";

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
    return Array.from(set).sort();
  }, [recipes]);

  // Filter and sort recipes: favorites first, then by matching search & tags
  const filteredRecipes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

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

        // Search query filter (title, description, tags)
        if (q) {
          const matchTitle = r.title.toLowerCase().includes(q);
          const matchDesc = r.description?.toLowerCase().includes(q);
          const matchTag = r.tags?.some((t) => t.toLowerCase().includes(q));
          if (!matchTitle && !matchDesc && !matchTag) return false;
        }

        return true;
      })
      .sort((a, b) => {
        // Favorites always at the top
        const aFav = Boolean(a.is_favorite);
        const bFav = Boolean(b.is_favorite);
        if (aFav && !bFav) return -1;
        if (!aFav && bFav) return 1;
        return 0; // maintain existing order
      });
  }, [recipes, searchQuery, selectedTag, onlyFavorites]);

  const hasActiveFilters = Boolean(searchQuery || selectedTag || onlyFavorites);

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedTag(null);
    setOnlyFavorites(false);
  };

  if (recipes.length === 0) {
    if (!currentUserId) {
      return (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200/80 bg-white p-8 sm:p-14 text-center shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#f0fdf4] text-[#16a34a] border border-[#16a34a]/20 mb-4">
            <UtensilsCrossed className="h-8 w-8" />
          </span>
          <h2 className="font-heading text-2xl font-bold text-[#0f3653]">
            Zatím žádné veřejné recepty
          </h2>
          <p className="mt-2 max-w-sm text-sm text-slate-500 leading-relaxed">
            V kuchařce zatím nejsou žádné veřejné recepty. Přihlaste se ke svému účtu a prohlédněte si své rodinné recepty nebo začněte přidávat nové.
          </p>
          <Link href="/login" className="mt-6">
            <Button size="lg" className="font-bold shadow-xs gap-2">
              <LogIn className="h-5 w-5" />
              <span>Přihlásit se do účtu</span>
            </Button>
          </Link>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200/80 bg-white p-8 sm:p-14 text-center shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#f0fdf4] text-[#16a34a] border border-[#16a34a]/20 mb-4">
          <UtensilsCrossed className="h-8 w-8" />
        </span>
        <h2 className="font-heading text-2xl font-bold text-[#0f3653]">
          Zatím žádné recepty
        </h2>
        <p className="mt-2 max-w-sm text-sm text-slate-500 leading-relaxed">
          Váš receptář je prázdný. Přidejte svůj první recept s fotografií a začněte tvořit svou rodinnou kuchařku.
        </p>
        <Link href="/recepty/novy" className="mt-6">
          <Button size="lg" className="font-bold shadow-xs">
            <Plus className="h-5 w-5" />
            <span>Přidat první recept</span>
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Search Bar & Filter Controls */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Search input */}
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Hledat v receptech a štítcích..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-11 rounded-xl border border-slate-200 bg-white pl-10 pr-10 text-sm text-[#0f3653] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#16a34a] focus:border-transparent shadow-xs transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 h-9 w-9 flex items-center justify-center rounded-lg cursor-pointer"
                aria-label="Vymazat hledání"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Quick Only Favorites Toggle */}
          <button
            type="button"
            onClick={() => setOnlyFavorites((prev) => !prev)}
            className={cn(
              "h-11 px-4 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer select-none shrink-0 min-h-[44px] active:scale-[0.98]",
              onlyFavorites
                ? "bg-rose-50 border-rose-200 text-rose-600 shadow-xs"
                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
            )}
          >
            <Heart
              className={cn(
                "h-4 w-4 transition-colors",
                onlyFavorites ? "fill-[#f43f5e] text-[#f43f5e]" : "text-slate-400"
              )}
            />
            <span>Jen oblíbené</span>
          </button>
        </div>

        {/* Tag chips bar */}
        {allTags.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1.5 scrollbar-none pt-0.5">
            <button
              type="button"
              onClick={() => setSelectedTag(null)}
              className={cn(
                "h-11 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer min-h-[44px] flex items-center justify-center active:scale-[0.98]",
                selectedTag === null
                  ? "bg-[#0f3653] text-white shadow-xs"
                  : "bg-white border border-slate-200/90 text-slate-600 hover:bg-slate-50"
              )}
            >
              Všechny štítky
            </button>
            {allTags.map((tag) => {
              const isSelected = selectedTag === tag;
              const tagStyle = getTagColor(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag(isSelected ? null : tag)}
                  className={cn(
                    "h-11 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer border min-h-[44px] flex items-center justify-center active:scale-[0.98]",
                    isSelected
                      ? "bg-[#15803d] border-[#15803d] text-white shadow-xs"
                      : cn(tagStyle.bg, tagStyle.text, tagStyle.border, tagStyle.hover)
                  )}
                >
                  #{tag}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Grid or Empty Filter Result */}
      {filteredRecipes.length === 0 ? (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-8 sm:p-12 text-center shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 mx-auto">
            <Sparkles className="h-6 w-6" />
          </span>
          <div className="space-y-1">
            <h3 className="font-heading text-lg font-bold text-[#0f3653]">
              Žádný recept neodpovídá
            </h3>
            <p className="text-sm text-slate-500 max-w-sm mx-auto">
              {searchQuery
                ? `Pro hledaný výraz „${searchQuery}“ nebyl nalezen žádný výsledek.`
                : selectedTag
                ? `Pod štítkem #${selectedTag} zatím není žádný recept.`
                : onlyFavorites
                ? !currentUserId
                  ? "Pro zobrazení oblíbených receptů se prosím přihlaste."
                  : "Zatím nemáte označené žádné oblíbené recepty."
                : "Zadaným kritériím neodpovídá žádný recept."}
            </p>
          </div>
          {hasActiveFilters && (
            <Button
              type="button"
              variant="outline"
              size="default"
              onClick={resetFilters}
              className="font-semibold"
            >
              Zrušit filtry
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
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
  );
}
