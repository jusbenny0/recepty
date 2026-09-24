"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Heart, Layers3, Globe } from "lucide-react";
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
  variations_count?: number;
  first_variation_id?: number | null;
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
  const [isFavorite, setIsFavorite] = useState(Boolean(recipe.is_favorite));
  const [isUpdatingFav, setIsUpdatingFav] = useState(false);
  const [isPopping, setIsPopping] = useState(false);
  const isForeignPublic = Boolean(currentUserId && recipe.user_id !== currentUserId && recipe.visibility === "public");
  const variationCount = recipe.variations_count ?? 0;
  const tags = recipe.tags || [];

  const handleFavoriteClick = async () => {
    if (isUpdatingFav) return;
    if (!currentUserId) { router.push("/login"); return; }
    const next = !isFavorite;
    setIsFavorite(next); setIsUpdatingFav(true);
    if (next) { setIsPopping(true); setTimeout(() => setIsPopping(false), 240); }
    try {
      const response = await fetch(`/api/recipes/${recipe.id}/favorite`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ is_favorite: next }),
      });
      if (!response.ok) throw new Error("Chyba při ukládání");
      onFavoriteToggle?.(recipe.id, next);
    } catch (error) { console.error(error); setIsFavorite(!next); }
    finally { setIsUpdatingFav(false); }
  };

  return (
    <Card className="group relative overflow-hidden rounded-3xl border border-slate-200/70 bg-white shadow-[0_8px_30px_rgb(0,0,0,0.04)] transition-all duration-200 hover:border-[#4ade80]/50 hover:shadow-[0_14px_36px_rgba(74,222,128,0.14)] desktop-card-hover flex flex-col h-full active:scale-[0.98]">
      <Link href={`/recepty/${recipe.id}`} className="absolute inset-0 z-10 rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-[#16a34a] focus-visible:ring-inset" aria-label={`Otevřít recept ${recipe.title}`} />
      <div className="relative aspect-4/3 w-full overflow-hidden bg-slate-100">
        <Image src={getPhotoUrl(recipe.photo_key, { thumb: true })} alt={recipe.title} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" className="object-cover transition-transform duration-300 group-hover:scale-103 desktop-card-photo-zoom" unoptimized />
        {isForeignPublic && <div className="absolute top-3 left-3 z-20 flex items-center gap-1.5 rounded-xl bg-white/95 px-2.5 py-1 text-xs font-semibold text-[#15803d] shadow-xs border border-[#15803d]/20"><Globe className="h-3.5 w-3.5" />Veřejný</div>}
        <button type="button" onClick={handleFavoriteClick} aria-label={isFavorite ? "Odebrat z oblíbených" : "Přidat do oblíbených"} className="absolute top-3 right-3 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-white/90 shadow-xs border border-slate-200/60 hover:bg-white active:scale-[0.98] cursor-pointer">
          <Heart className={cn("h-5 w-5", isFavorite ? "fill-[#f43f5e] text-[#f43f5e]" : "text-slate-400 hover:text-[#f43f5e]", isPopping && "animate-heart-pop")} />
        </button>
      </div>
      <div className="flex flex-col flex-1 p-5 sm:p-6">
        <h2 className="font-heading text-lg sm:text-xl font-bold text-[#0f3653] group-hover:text-[#16a34a] transition-colors line-clamp-1 break-words [overflow-wrap:anywhere]">{recipe.title}</h2>
        {(variationCount > 0 || tags.length > 0) && <div className="relative z-20 flex flex-wrap items-center gap-1.5 mt-3 pt-1">
          {variationCount > 0 && recipe.first_variation_id && <Link href={`/recepty/${recipe.id}?v=${recipe.first_variation_id}#variace`} className="inline-flex items-center gap-1 rounded-full bg-[#f0fdf4] px-2.5 py-1 text-xs font-semibold text-[#15803d] border border-[#16a34a]/25 hover:bg-green-100 focus-visible:ring-2 focus-visible:ring-[#16a34a]">
            <Layers3 className="h-3 w-3" />{variationCount} {variationCount === 1 ? "variace" : variationCount < 5 ? "variace" : "variací"}
          </Link>}
          {tags.slice(0, 2).map((tag) => {
            const style = getTagColor(tag);
            return onTagClick ? <button type="button" key={tag} onClick={() => onTagClick(tag)} className={cn("inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border", style.bg, style.text, style.border, style.hover)}>#{tag}</button>
              : <span key={tag} className={cn("inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border", style.bg, style.text, style.border)}>#{tag}</span>;
          })}
          {tags.length > 2 && <span className="text-xs text-slate-400 font-medium">+{tags.length - 2}</span>}
        </div>}
      </div>
    </Card>
  );
}
