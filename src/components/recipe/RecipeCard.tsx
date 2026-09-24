"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { StickyNote as StickyNoteIcon, Heart, Globe } from "lucide-react";
import { Card } from "@/components/ui/card";
import { getPhotoUrl } from "@/lib/photo-utils";
import { getTagColor } from "@/lib/tag-colors";
import { cn } from "@/lib/utils";

export interface RecipeCardItem {
  id: number;
  title: string;
  description: string | null;
  photo_key: string;
  tags?: string[];
  servings?: number;
  is_favorite?: boolean;
  notes_count?: number;
  user_id?: string | null;
  visibility?: string | null;
}

interface RecipeCardProps {
  recipe: RecipeCardItem;
  currentUserId?: string | null;
  onTagClick?: (tag: string) => void;
  onFavoriteToggle?: (id: number, isFavorite: boolean) => void;
}

export function RecipeCard({ recipe, currentUserId, onTagClick, onFavoriteToggle }: RecipeCardProps) {
  const router = useRouter();
  const photoUrl = getPhotoUrl(recipe.photo_key, { thumb: true });
  const [isFavorite, setIsFavorite] = useState(Boolean(recipe.is_favorite));
  const [isUpdatingFav, setIsUpdatingFav] = useState(false);
  const [isPopping, setIsPopping] = useState(false);

  const isForeignPublic = Boolean(
    currentUserId && recipe.user_id !== currentUserId && recipe.visibility === "public"
  );

  const handleFavoriteClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isUpdatingFav) return;

    if (!currentUserId) {
      router.push("/login");
      return;
    }

    const nextFav = !isFavorite;
    setIsFavorite(nextFav);
    setIsUpdatingFav(true);
    if (nextFav) {
      setIsPopping(true);
      setTimeout(() => setIsPopping(false), 240);
    }

    try {
      const res = await fetch(`/api/recipes/${recipe.id}/favorite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_favorite: nextFav }),
      });
      if (!res.ok) throw new Error("Chyba při ukládání");
      onFavoriteToggle?.(recipe.id, nextFav);
    } catch (err) {
      console.error(err);
      setIsFavorite(!nextFav);
    } finally {
      setIsUpdatingFav(false);
    }
  };

  const hasVariations = Boolean(recipe.notes_count && recipe.notes_count > 0);
  const tags = recipe.tags || [];

  return (
    <Link
      href={`/recepty/${recipe.id}`}
      className="group block outline-none focus-visible:ring-2 focus-visible:ring-[#16a34a] focus-visible:ring-offset-2 rounded-3xl h-full active:scale-[0.98] transition-transform duration-100"
    >
      <Card className="overflow-hidden rounded-3xl border border-slate-200/70 bg-white shadow-[0_8px_30px_rgb(0,0,0,0.04)] transition-all duration-200 hover:-translate-y-1 hover:border-[#4ade80]/50 hover:shadow-[0_14px_36px_rgba(74,222,128,0.14)] flex flex-col h-full">
        {/* Photo Container - 4:3 edge-to-edge */}
        <div className="relative aspect-4/3 w-full overflow-hidden bg-slate-100">
          <Image
            src={photoUrl}
            alt={recipe.title}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className="object-cover transition-transform duration-300 group-hover:scale-103"
            unoptimized
          />

          {/* Badge for foreign public recipe */}
          {isForeignPublic && (
            <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 rounded-xl bg-white/95 px-2.5 py-1 text-xs font-semibold text-[#15803d] shadow-xs backdrop-blur-sm border border-[#15803d]/20">
              <Globe className="h-3.5 w-3.5 text-[#15803d]" />
              <span>Veřejný</span>
            </div>
          )}

          {/* Heart / Favorite Button (min 44px target) */}
          <button
            type="button"
            onClick={handleFavoriteClick}
            aria-label={isFavorite ? "Odebrat z oblíbených" : "Přidat do oblíbených"}
            className="absolute top-3 right-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/90 shadow-xs backdrop-blur-sm border border-slate-200/60 hover:bg-white active:scale-[0.98] transition-all cursor-pointer"
          >
            <Heart
              className={cn(
                "h-5 w-5 transition-colors",
                isFavorite
                  ? "fill-[#f43f5e] text-[#f43f5e]"
                  : "text-slate-400 hover:text-[#f43f5e]",
                isPopping && "animate-heart-pop"
              )}
            />
          </button>
        </div>

        {/* Content - Title under photo, compact metadata (variations + max 2 tags), no description/date */}
        <div className="flex flex-col flex-1 p-5 sm:p-6">
          <h2 className="font-heading text-lg sm:text-xl font-bold text-[#0f3653] group-hover:text-[#16a34a] transition-colors line-clamp-1 break-words [overflow-wrap:anywhere]">
            {recipe.title}
          </h2>

          {/* Compact metadata: variations badge + max 2 tags */}
          {(hasVariations || tags.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5 mt-3 pt-1">
              {hasVariations && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 border border-amber-200/70">
                  <StickyNoteIcon className="h-3 w-3 text-amber-600 fill-amber-200" />
                  <span>
                    {recipe.notes_count}{" "}
                    {recipe.notes_count === 1
                      ? "variace"
                      : recipe.notes_count! < 5
                      ? "variace"
                      : "variací"}
                  </span>
                </span>
              )}

              {tags.slice(0, 2).map((tag, idx) => {
                const tagStyle = getTagColor(tag);
                return (
                  <span
                    key={idx}
                    onClick={(e) => {
                      if (onTagClick) {
                        e.preventDefault();
                        e.stopPropagation();
                        onTagClick(tag);
                      }
                    }}
                    className={cn(
                      "inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors",
                      tagStyle.bg,
                      tagStyle.text,
                      tagStyle.border,
                      onTagClick && `${tagStyle.hover} cursor-pointer`
                    )}
                  >
                    #{tag}
                  </span>
                );
              })}

              {tags.length > 2 && (
                <span className="text-xs text-slate-400 font-medium self-center pl-0.5">
                  +{tags.length - 2}
                </span>
              )}
            </div>
          )}
        </div>
      </Card>
    </Link>
  );
}
