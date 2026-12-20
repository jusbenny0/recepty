"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Heart } from "lucide-react";
import { getPhotoUrl } from "@/lib/photo-utils";
import { Ingredient } from "@/db/schema";
import { cn } from "@/lib/utils";
import { tagKeys, tagLabel } from "@/lib/tag-labels";
import { PhotoPlaceholder } from "@/components/recipe/PhotoPlaceholder";

export interface RecipeCardItem {
  id: number;
  title: string;
  description: string | null;
  photo_key: string;
  /** Recept nemá vlastní fotku: místo vygenerovaného obrázku s názvem hrnec v ploše. */
  photo_placeholder?: boolean;
  ingredients?: Ingredient[];
  tags?: string[];
  servings?: number;
  is_favorite?: boolean;
  notes_count?: number;
  variations_count?: number;
  first_variation_id?: number | null;
  user_id?: string | null;
  visibility?: string | null;
  owner_name?: string | null;
  /** Recept je v ochranné lhůtě po vaření (plán 5.5): v meta řádku „vařeno nedávno“. */
  cooked_recently?: boolean;
  /** E1: divák má vlastní kopii tohoto receptu (originál se mu nelosuje); odkaz „vaše kopie“. */
  my_copy_id?: number | null;
}

interface RecipeCardProps {
  recipe: RecipeCardItem;
  currentUserId?: string | null;
  onTagClick?: (tag: string) => void;
  onFavoriteToggle?: (id: number, isFavorite: boolean) => void;
  /** Větší karta pro horizontálně scrollovací řadu „Oblíbené". */
  size?: "default" | "large";
  /** Přednostní načtení fotky (bez lazy loadingu) — první karty nad fold. */
  priority?: boolean;
}

export function RecipeCard({
  recipe,
  currentUserId,
  onTagClick,
  onFavoriteToggle,
  size = "default",
  priority = false,
}: RecipeCardProps) {
  const router = useRouter();
  const [isFavorite, setIsFavorite] = useState(Boolean(recipe.is_favorite));
  const [isUpdatingFav, setIsUpdatingFav] = useState(false);
  const [isPopping, setIsPopping] = useState(false);
  // cizí skupinový recept (D2; dřív „veřejný“): ukázat autora
  const isForeignPublic = Boolean(
    currentUserId && recipe.user_id !== currentUserId && recipe.visibility !== "private"
  );
  const variationCount = recipe.variations_count ?? 0;
  const tags = tagKeys(recipe.tags).slice(0, 2);
  const authorLabel = isForeignPublic ? recipe.owner_name : null;
  const cookedRecently = Boolean(recipe.cooked_recently);
  const myCopyId = recipe.my_copy_id ?? null;
  const hasMeta = Boolean(authorLabel) || (variationCount > 0 && Boolean(recipe.first_variation_id)) || tags.length > 0 || cookedRecently || myCopyId !== null;

  // Meta řádek: autor · kopie · verze · vařeno nedávno · štítky slovy („Oběd · Klasika“, ne „#obed #klasika“)
  const linkClass = "relative z-20 hover:text-green hover:underline underline-offset-2";
  const metaItems: React.ReactNode[] = [];
  if (authorLabel) metaItems.push(<span>{authorLabel}</span>);
  if (myCopyId !== null)
    metaItems.push(
      <Link href={`/recepty/${myCopyId}`} className={linkClass}>
        máte kopii
      </Link>
    );
  if (variationCount > 0 && recipe.first_variation_id)
    metaItems.push(
      <Link href={`/recepty/${recipe.id}?v=${recipe.first_variation_id}#variace`} className={linkClass}>
        {variationCount + 1} {variationCount + 1 < 5 ? "verze" : "verzí"}
      </Link>
    );
  if (cookedRecently) metaItems.push(<span>vařeno nedávno</span>);
  for (const tag of tags)
    metaItems.push(
      <button type="button" onClick={() => onTagClick?.(tag)} className={linkClass}>
        {tagLabel(tag)}
      </button>
    );

  const handleFavoriteClick = async () => {
    if (isUpdatingFav) return;
    if (!currentUserId) {
      router.push("/login");
      return;
    }
    const next = !isFavorite;
    setIsFavorite(next);
    setIsUpdatingFav(true);
    if (next) {
      setIsPopping(true);
      setTimeout(() => setIsPopping(false), 240);
    }
    try {
      const response = await fetch(`/api/recipes/${recipe.id}/favorite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_favorite: next }),
      });
      if (!response.ok) throw new Error("Chyba při ukládání");
      onFavoriteToggle?.(recipe.id, next);
    } catch (error) {
      console.error(error);
      setIsFavorite(!next);
    } finally {
      setIsUpdatingFav(false);
    }
  };

  return (
    <div className="group relative flex h-full flex-col overflow-hidden rounded-sm border border-rule bg-wash">
      <Link
        href={`/recepty/${recipe.id}`}
        className="absolute inset-0 z-10 rounded-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf"
        aria-label={`Otevřít recept ${recipe.title}`}
      />
      <div className="relative aspect-4/3 w-full overflow-hidden bg-rule-strong">
        {recipe.photo_placeholder ? (
          <PhotoPlaceholder className="absolute inset-0" />
        ) : (
          <Image
            src={getPhotoUrl(recipe.photo_key, { thumb: true })}
            alt={recipe.title}
            fill
            sizes={size === "large" ? "280px" : "(max-width: 1024px) 50vw, 25vw"}
            className="object-cover"
            unoptimized
            priority={priority}
          />
        )}
        <button
          type="button"
          onClick={handleFavoriteClick}
          aria-label={isFavorite ? "Odebrat z oblíbených" : "Přidat do oblíbených"}
          className="absolute right-1.5 top-1.5 z-20 flex h-11 w-11 items-center justify-center rounded-sm border-[1.5px] border-line bg-paper text-ink-2 hover:text-heart cursor-pointer"
        >
          <Heart
            className={cn(
              "h-5 w-5",
              isFavorite && "fill-heart text-heart",
              isPopping && "animate-heart-pop"
            )}
          />
        </button>
      </div>
      <div className="flex flex-1 flex-col px-3 pb-4 pt-3 sm:px-4">
        <h2
          className={cn(
            "font-heading font-semibold leading-snug text-ink line-clamp-2 break-words hyphens-auto group-hover:underline underline-offset-2",
            size === "large" ? "text-lg" : "text-base sm:text-[17px] lg:text-[18px]"
          )}
        >
          {recipe.title}
        </h2>
        {hasMeta && (
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[15px] text-ink-3">
            {metaItems.map((item, i) => (
              <React.Fragment key={i}>
                {i > 0 && <span aria-hidden>·</span>}
                {item}
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
