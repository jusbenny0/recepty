"use client";

import React, { useState, useEffect, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Edit3,
  Heart,
  ChefHat,
  X,
  Minus,
  Plus,
  RotateCcw,
  Lock,
  Check,
} from "lucide-react";
import { Navbar, type NavbarUser } from "@/components/Navbar";
import { IngredientsList } from "@/components/recipe/IngredientsList";
import { NoteList } from "@/components/recipe/NoteList";
import { VariationPanel } from "@/components/recipe/VariationPanel";
import { DeleteRecipeButton } from "@/components/recipe/DeleteRecipeButton";
import { Button } from "@/components/ui/button";
import { Ingredient, RecipeVariation, StickyNote } from "@/db/schema";
import { getPhotoUrl } from "@/lib/photo-utils";
import { scaleIngredients } from "@/lib/ingredients";
import { composeIngredients } from "@/lib/variations";
import { getTagColor } from "@/lib/tag-colors";
import { cn } from "@/lib/utils";

interface RecipeData {
  id: number;
  title: string;
  description: string | null;
  instructions: string;
  photo_key: string;
  ingredients: Ingredient[];
  tags: string[];
  servings: number;
  is_favorite: boolean;
  user_id?: string | null;
  visibility?: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface RecipeDetailViewProps {
  recipe: RecipeData;
  notes: StickyNote[];
  initialVariations: RecipeVariation[];
  initialVariationId: number | null;
  user: NavbarUser;
  canEdit?: boolean;
  canManageNotes?: boolean;
  isLoggedIn?: boolean;
}

function parseInstructionSteps(instructions: string): string[] {
  if (!instructions || !instructions.trim()) return [];
  const text = instructions.replace(/\r\n/g, "\n").trim();
  const rawBlocks = text.includes("\n\n")
    ? text.split(/\n\s*\n+/)
    : text.split(/\n+/);

  const steps = rawBlocks
    .map((block) => {
      return block.replace(/^(?:krok\s*\d+[:.]?|\d+[\.\)]\s*|-\s*)/i, "").trim();
    })
    .filter((block) => block.length > 0);

  return steps.length > 0 ? steps : [text];
}

export function RecipeDetailView({
  recipe,
  notes,
  initialVariations,
  initialVariationId,
  user,
  canEdit = true,
  canManageNotes = true,
  isLoggedIn = false,
}: RecipeDetailViewProps) {
  const router = useRouter();
  const [isFavorite, setIsFavorite] = useState(Boolean(recipe.is_favorite));
  const [isUpdatingFav, setIsUpdatingFav] = useState(false);
  const [isPopping, setIsPopping] = useState(false);
  const [servings, setServings] = useState<number>(recipe.servings || 4);
  const [isCookingMode, setIsCookingMode] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [variations, setVariations] = useState(initialVariations);
  const [selectedVariationId, setSelectedVariationId] = useState<number | null>(initialVariationId);

  const selectedVariation = variations.find((item) => item.id === selectedVariationId) ?? null;
  const variationKey = selectedVariation ? String(selectedVariation.id) : "base";
  const baseServings = recipe.servings || 4;
  const photoUrl = getPhotoUrl(selectedVariation?.photo_key || recipe.photo_key);
  const composedIngredients = useMemo(
    () => composeIngredients(recipe.ingredients, selectedVariation?.changes),
    [recipe.ingredients, selectedVariation]
  );
  const effectiveInstructions = selectedVariation?.instructions_override || recipe.instructions;

  const selectVariation = (id: number | null) => {
    setSelectedVariationId(id);
    setActiveStep(0);
    try {
      const key = id === null ? "base" : String(id);
      const stored = localStorage.getItem(`recepty_cooking_${recipe.id}_${key}_steps_dimmed`);
      const parsed = stored ? JSON.parse(stored) : [];
      setDimmedSteps(new Set(Array.isArray(parsed) ? parsed : []));
    } catch { setDimmedSteps(new Set()); }
    const url = new URL(window.location.href);
    if (id === null) url.searchParams.delete("v"); else url.searchParams.set("v", String(id));
    history.replaceState(history.state, "", `${url.pathname}${url.search}${id === null ? "" : "#variace"}`);
  };

  const instructionSteps = useMemo(() => {
    return parseInstructionSteps(effectiveInstructions);
  }, [effectiveInstructions]);

  // Dimmed steps state for cooking mode
  const [dimmedSteps, setDimmedSteps] = useState<Set<number>>(() => {
    if (typeof window === "undefined" || !recipe?.id) return new Set();
    try {
      const stored = localStorage.getItem(`recepty_cooking_${recipe.id}_${variationKey}_steps_dimmed`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) return new Set(parsed);
      }
    } catch {
      // ignore
    }
    return new Set();
  });

  const toggleStepDim = (index: number) => {
    setDimmedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      try {
        localStorage.setItem(
          `recepty_cooking_${recipe.id}_${variationKey}_steps_dimmed`,
          JSON.stringify(Array.from(next))
        );
      } catch {
        // ignore
      }
      return next;
    });
  };

  const resetDimmedSteps = () => {
    setDimmedSteps(new Set());
    try {
      localStorage.removeItem(`recepty_cooking_${recipe.id}_${variationKey}_steps_dimmed`);
    } catch {
      // ignore
    }
  };

  // Recalculated ingredients based on current servings
  const displayIngredients = useMemo(() => {
    return scaleIngredients(composedIngredients, servings, baseServings);
  }, [composedIngredients, servings, baseServings]);

  // Optimistic favorite toggle
  const handleToggleFavorite = async () => {
    if (isUpdatingFav) return;

    if (!isLoggedIn) {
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
    } catch (err) {
      console.error(err);
      setIsFavorite(!nextFav); // revert
    } finally {
      setIsUpdatingFav(false);
    }
  };

  // Screen Wake Lock API for Cooking Mode with try/catch fallback
  useEffect(() => {
    if (!isCookingMode) {
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let wakeLockSentinel: any = null;

    const requestWakeLock = async () => {
      try {
        if ("wakeLock" in navigator && typeof navigator.wakeLock.request === "function") {
          wakeLockSentinel = await navigator.wakeLock.request("screen");
          setWakeLockActive(true);

          wakeLockSentinel.addEventListener("release", () => {
            setWakeLockActive(false);
          });
        } else {
          console.log("Wake Lock API není v tomto prohlížeči podporováno (tichý fallback).");
        }
      } catch (err) {
        console.warn("Wake Lock požadavek selhal nebo byl odmítnut (tichý fallback):", err);
        setWakeLockActive(false);
      }
    };

    requestWakeLock();

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && isCookingMode) {
        requestWakeLock();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (wakeLockSentinel) {
        wakeLockSentinel.release().catch(() => {});
      }
      setWakeLockActive(false);
    };
  }, [isCookingMode]);

  // Keyboard controls for cooking mode (desktop): Esc = exit, Space/ArrowDown = next step, R = reset
  useEffect(() => {
    if (!isCookingMode) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "Escape") {
        e.preventDefault();
        setIsCookingMode(false);
      } else if (e.key === " " || e.key === "Spacebar" || e.key === "ArrowDown") {
        e.preventDefault();
        setActiveStep((prev) => prev + 1);
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        setActiveStep(0);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isCookingMode]);

  // Scroll the active (keyboard-selected) step into view while cooking
  useEffect(() => {
    if (!isCookingMode || activeStep <= 0) return;
    const el = document.querySelector<HTMLElement>(
      `[data-cooking-step="${Math.min(activeStep, instructionSteps.length - 1)}"]`
    );
    if (el) {
      el.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }, [activeStep, isCookingMode, instructionSteps.length]);

  // ==========================================
  // COOKING MODE FULLSCREEN VIEW
  // ==========================================
  if (isCookingMode) {
    return (
      <div className="fixed inset-0 z-50 bg-[#f8fafc] overflow-y-auto flex flex-col animate-zoom-fade">
        {/* Top Control Bar: Dark green #15803d header with white text */}
        <header className="sticky top-0 z-20 border-b border-[#16a34a] px-4 sm:px-8 py-3 flex items-center justify-between gap-4 shadow-md bg-[#15803d] text-white">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white border border-white/20">
              <ChefHat className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-100">
                Režim vaření
                {wakeLockActive && (
                  <span className="rounded-md bg-white/20 border border-white/20 px-1.5 py-0.5 text-[10px] text-white font-semibold normal-case">
                    • Displej nezhasne
                  </span>
                )}
              </span>
              <h1 className="font-heading text-lg sm:text-xl font-bold text-white truncate">
                {recipe.title}{selectedVariation ? ` · ${selectedVariation.name}` : ""}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Servings stepper inside cooking mode header */}
            <div className="hidden sm:flex items-center gap-2 bg-[#166534] rounded-xl px-2 py-1 border border-white/10 text-white">
              <span className="text-xs font-medium text-emerald-100">Porce:</span>
              <button
                type="button"
                onClick={() => setServings((prev) => Math.max(1, prev - 1))}
                className="h-8 w-8 rounded-lg bg-white/20 hover:bg-white/30 flex items-center justify-center text-white active:scale-[0.98] font-bold cursor-pointer transition-transform"
                aria-label="Snížit porce"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="font-bold text-sm min-w-5 text-center text-white">
                {servings}
              </span>
              <button
                type="button"
                onClick={() => setServings((prev) => prev + 1)}
                className="h-8 w-8 rounded-lg bg-white/20 hover:bg-white/30 flex items-center justify-center text-white active:scale-[0.98] font-bold cursor-pointer transition-transform"
                aria-label="Zvýšit porce"
              >
                <Plus className="h-4 w-4" />
              </button>
              {servings !== baseServings && (
                <button
                  type="button"
                  onClick={() => setServings(baseServings)}
                  className="h-8 w-8 rounded-lg bg-white/20 hover:bg-white/30 flex items-center justify-center text-white active:scale-[0.98] cursor-pointer transition-transform"
                  title={`Obnovit původní počet porcí (${baseServings})`}
                  aria-label="Obnovit původní počet porcí"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={() => setIsCookingMode(false)}
              className="font-bold gap-2 min-h-[44px] shrink-0 bg-white/15 hover:bg-white/25 text-white border-white/30 hover:border-white/50 hover:text-white"
              aria-label="Ukončit vaření"
            >
              <X className="h-4 w-4" />
              <span className="hidden sm:inline">Ukončit vaření</span>
            </Button>
          </div>
        </header>

        {/* Cooking Content */}
        <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 md:p-8 pb-16 pb-safe space-y-8">
          {/* Mobile Servings Bar */}
          <div className="sm:hidden flex items-center justify-between rounded-3xl bg-white border border-slate-200/80 p-4 shadow-xs">
            <span className="text-sm font-semibold text-[#0f3653]">Počet porcí:</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setServings((prev) => Math.max(1, prev - 1))}
                className="h-11 w-11 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center font-bold text-[#0f3653] active:scale-[0.98] cursor-pointer transition-transform"
                aria-label="Snížit porce"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span
                className={cn(
                  "font-bold text-lg min-w-6 text-center transition-colors",
                  servings !== baseServings ? "text-[#16a34a]" : "text-[#0f3653]"
                )}
              >
                {servings}
              </span>
              <button
                type="button"
                onClick={() => setServings((prev) => prev + 1)}
                className="h-11 w-11 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center font-bold text-[#0f3653] active:scale-[0.98] cursor-pointer transition-transform"
                aria-label="Zvýšit porce"
              >
                <Plus className="h-4 w-4" />
              </button>
              {servings !== baseServings && (
                <button
                  type="button"
                  onClick={() => setServings(baseServings)}
                  className="h-11 px-3 rounded-xl border border-slate-200 bg-white flex items-center gap-1.5 font-semibold text-xs text-[#16a34a] active:scale-[0.98] cursor-pointer transition-transform"
                  title="Obnovit původní počet porcí"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Původní</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-8 items-start">
            {/* Suroviny (collapsible above steps) */}
            <div className="space-y-4">
              <IngredientsList
                key={`cooking-${variationKey}`}
                recipeId={recipe.id}
                storageKey={`recepty_cooking_${recipe.id}_${variationKey}_checked`}
                ingredients={displayIngredients}
                large={true}
              />
            </div>

            {/* Postup (Numbered steps with interactive dimming and 60ch typography) */}
            <div className="space-y-6">
              <section className="rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h2 className="font-heading text-2xl font-bold text-[#0f3653] flex items-center gap-2">
                    <span>{selectedVariation?.instructions_override ? "Postup podle variace" : "Postup přípravy"}</span>
                  </h2>
                  <div className="flex items-center gap-3">
                    <span className="hidden md:inline text-xs font-medium text-slate-400">
                      Mezerník = další krok · Esc = konec
                    </span>
                    {dimmedSteps.size > 0 && (
                      <button
                        type="button"
                        onClick={resetDimmedSteps}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0f3653] cursor-pointer min-h-[36px] px-2 rounded-lg hover:bg-slate-100 transition-colors"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Zrušit odškrtnutí</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-4">
                  {instructionSteps.map((step, idx) => {
                    const isDimmed = dimmedSteps.has(idx);
                    const isActive = idx === activeStep;
                    return (
                      <div
                        key={idx}
                        onClick={() => toggleStepDim(idx)}
                        data-cooking-step={idx}
                        className={cn(
                          "flex items-start gap-4 p-4 rounded-2xl transition-all duration-200 cursor-pointer select-none active:scale-[0.98]",
                          isDimmed
                            ? "opacity-35 bg-slate-100/60"
                            : isActive
                            ? "bg-[#f0fdf4] ring-2 ring-[#16a34a]/30"
                            : "hover:bg-slate-50"
                        )}
                      >
                        <span
                          className={cn(
                            "flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-heading font-bold text-sm transition-colors mt-1",
                            isDimmed
                              ? "bg-slate-200 text-slate-500"
                              : "bg-[#f0fdf4] text-[#16a34a] border border-[#16a34a]/20"
                          )}
                        >
                          {isDimmed ? <Check className="h-4 w-4 stroke-[3]" /> : idx + 1}
                        </span>
                        <p className="flex-1 font-medium text-lg sm:text-xl md:text-2xl leading-[1.75] max-w-[60ch] text-[#0f3653]">
                          {step}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Keyboard-controlled step progress hint */}
                {activeStep > 0 && activeStep < instructionSteps.length && (
                  <div className="flex items-center justify-center gap-2 pt-1 text-xs font-semibold text-[#15803d]">
                    <span>Krok {Math.min(activeStep + 1, instructionSteps.length)} z {instructionSteps.length}</span>
                  </div>
                )}
              </section>

              {/* Notes in cooking mode if any */}
              {notes.length > 0 && (
                <div className="rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
                  <NoteList recipeId={recipe.id} initialNotes={notes} canManage={canManageNotes} />
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ==========================================
  // NORMAL RECIPE DETAIL VIEW
  // ==========================================
  return (
    <div className="min-h-screen flex flex-col bg-[#f8fafc]">
      <Navbar showAddButton={false} user={user} />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 pb-28 md:pb-12 space-y-8">
        {/* Back Link & Desktop Actions */}
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/recepty"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-[#0f3653] min-h-[44px] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Zpět na přehled</span>
          </Link>

          {/* Desktop Actions */}
          <div className="hidden md:flex items-center gap-3">
            {/* The SINGLE primary CTA on the view: Vařit */}
            <Button
              type="button"
              onClick={() => setIsCookingMode(true)}
              className="font-bold shadow-xs gap-2"
            >
              <ChefHat className="h-4 w-4 stroke-[2.5]" />
              <span>Vařit</span>
            </Button>

            {/* Favorite toggle - secondary */}
            <button
              type="button"
              onClick={handleToggleFavorite}
              aria-label={isFavorite ? "Odebrat z oblíbených" : "Přidat do oblíbených"}
              className={cn(
                "inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all border min-h-[44px] cursor-pointer active:scale-[0.98]",
                isFavorite
                  ? "bg-rose-50 border-rose-200 text-rose-600 shadow-xs"
                  : "bg-white border-slate-200 text-[#0f3653] hover:bg-slate-50"
              )}
            >
              <Heart
                className={cn(
                  "h-4 w-4 transition-colors",
                  isFavorite ? "fill-[#f43f5e] text-[#f43f5e]" : "text-slate-400 hover:text-[#f43f5e]",
                  isPopping && "animate-heart-pop"
                )}
              />
              <span>{isFavorite ? "Oblíbené" : "Do oblíbených"}</span>
            </button>

            {canEdit && (
              <>
                <Link href={`/recepty/${recipe.id}/upravit`}>
                  <Button variant="outline" className="font-semibold">
                    <Edit3 className="h-4 w-4" />
                    <span>Upravit</span>
                  </Button>
                </Link>

                <DeleteRecipeButton
                  recipeId={recipe.id}
                  recipeTitle={recipe.title}
                  variant="desktop"
                />
              </>
            )}
          </div>
        </div>

        {/* Hero Section */}
        <div className="overflow-hidden rounded-3xl bg-white border border-slate-200/70 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-0">
            {/* Photo - max height on desktop so instructions don't start below the fold */}
            <div className="relative aspect-4/3 md:aspect-auto md:max-h-[380px] min-h-[260px] sm:min-h-[340px] md:min-h-0 w-full bg-slate-100">
              <Image
                src={photoUrl}
                alt={recipe.title}
                fill
                priority
                className="object-cover"
                unoptimized
              />
              {selectedVariation && (
                <div className="absolute bottom-3 left-3 z-10 rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold text-[#0f3653] shadow-xs border border-[#16a34a]/20">
                  {selectedVariation.photo_key ? selectedVariation.name : `${selectedVariation.name} · základní fotka`}
                </div>
              )}
              {/* Floating Favorite Button for Mobile */}
              <button
                type="button"
                onClick={handleToggleFavorite}
                aria-label={isFavorite ? "Odebrat z oblíbených" : "Přidat do oblíbených"}
                className="md:hidden absolute top-3.5 right-3.5 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/90 shadow-xs backdrop-blur-sm border border-slate-200/60 active:scale-[0.98] transition-transform cursor-pointer"
              >
                <Heart
                  className={cn(
                    "h-5 w-5 transition-colors",
                    isFavorite ? "fill-[#f43f5e] text-[#f43f5e]" : "text-slate-400 hover:text-[#f43f5e]",
                    isPopping && "animate-heart-pop"
                  )}
                />
              </button>
            </div>

            {/* Info */}
            <div className="flex flex-col justify-center p-6 sm:p-8 space-y-4">
              {recipe.visibility === "private" && (
                <div>
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                    <Lock className="h-3 w-3" />
                    Soukromý
                  </span>
                </div>
              )}

              <h1 className="font-heading text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[#0f3653] leading-tight break-words [overflow-wrap:anywhere]">
                {recipe.title}
              </h1>

              {recipe.description && (
                <p className="text-base text-slate-600 leading-relaxed break-words [overflow-wrap:anywhere]">
                  {recipe.description}
                </p>
              )}

              {/* Tags as small chips */}
              {recipe.tags && recipe.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {recipe.tags.map((tag, idx) => {
                    const tagStyle = getTagColor(tag);
                    return (
                      <span
                        key={idx}
                        className={cn(
                          "inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border",
                          tagStyle.bg,
                          tagStyle.text,
                          tagStyle.border
                        )}
                      >
                        #{tag}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {(variations.length > 0 || canEdit) && (
          <VariationPanel
            recipeId={recipe.id}
            baseIngredients={recipe.ingredients}
            variations={variations}
            selectedId={selectedVariationId}
            canManage={canEdit}
            onSelect={selectVariation}
            onChange={setVariations}
          />
        )}

        {/* Recipe Body: Ingredients & Instructions + Notes */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Servings Stepper + Ingredients (lg:col-span-5) */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
            {/* Servings Stepper Card */}
            <div className="rounded-3xl border border-slate-200/70 bg-white p-6 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[#0f3653]">
                  Počet porcí
                </span>
                {servings !== baseServings && (
                  <button
                    type="button"
                    onClick={() => setServings(baseServings)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803d] hover:text-emerald-900 cursor-pointer min-h-[44px] px-3 py-1.5 rounded-xl bg-[#f0fdf4] border border-[#15803d]/20 hover:bg-emerald-100 transition-colors active:scale-[0.98]"
                    title={`Obnovit původní počet porcí (${baseServings})`}
                    aria-label="Obnovit původní počet porcí"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Původní ({baseServings})</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setServings((prev) => Math.max(1, prev - 1))}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-[#0f3653] hover:bg-slate-100 active:scale-[0.98] font-bold text-lg cursor-pointer transition-transform"
                    aria-label="Snížit porce"
                  >
                    −
                  </button>
                  <span
                    className={cn(
                      "w-12 text-center font-heading text-2xl font-bold transition-colors",
                      servings !== baseServings ? "text-[#15803d]" : "text-[#0f3653]"
                    )}
                  >
                    {servings}
                  </span>
                  <button
                    type="button"
                    onClick={() => setServings((prev) => prev + 1)}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-[#0f3653] hover:bg-slate-100 active:scale-[0.98] font-bold text-lg cursor-pointer transition-transform"
                    aria-label="Zvýšit porce"
                  >
                    +
                  </button>
                </div>
                <span className="text-sm text-slate-500 font-medium">
                  {servings === 1 ? "porce" : servings < 5 ? "porce" : "porcí"}
                </span>
              </div>
            </div>

            {/* Ingredients List with persistence */}
            <IngredientsList
              key={`detail-${variationKey}`}
              recipeId={recipe.id}
              storageKey={`recepty_cooking_${recipe.id}_${variationKey}_checked`}
              ingredients={displayIngredients}
            />
          </div>

          {/* Right Column: Instructions & Notes (lg:col-span-7) */}
          <div className="lg:col-span-7 space-y-8">
            {/* Instructions */}
            <section className="rounded-3xl border border-slate-200/70 bg-white p-6 sm:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h2 className="font-heading text-xl font-bold text-[#0f3653]">
                  {selectedVariation?.instructions_override ? "Postup podle variace" : "Postup přípravy"}
                </h2>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsCookingMode(true)}
                  className="font-semibold gap-1.5 text-xs text-[#15803d] border-[#15803d]/30 hover:bg-[#f0fdf4] min-h-[44px]"
                >
                  <ChefHat className="h-3.5 w-3.5" />
                  <span>Spustit vaření</span>
                </Button>
              </div>

              {/* Numbered Steps */}
              <div className="space-y-4">
                {instructionSteps.map((step, idx) => (
                  <div key={idx} className="flex items-start gap-3.5 sm:gap-4">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f0fdf4] font-heading font-bold text-sm text-[#15803d] border border-[#15803d]/20 mt-0.5">
                      {idx + 1}
                    </span>
                    <p className="flex-1 text-[#0f3653] leading-[1.7] text-base sm:text-lg pt-0.5">
                      {step}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Sticky Notes & Variations — čitelné pro všechny, kdo recept vidí; spravuje jen autor/admin */}
            {(canManageNotes || notes.length > 0) && (
              <div className="rounded-3xl border border-slate-200/70 bg-white p-6 sm:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
                <NoteList recipeId={recipe.id} initialNotes={notes} canManage={canManageNotes} />
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Mobile Sticky Bottom Action Bar */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 p-3 pb-safe border-t border-slate-200/80 z-30 flex items-center gap-2.5 shadow-lg bg-white/95 backdrop-blur-md">
        {/* The single primary CTA on mobile: Vařit */}
        <Button
          type="button"
          onClick={() => setIsCookingMode(true)}
          className="flex-1 font-bold shadow-xs min-h-[44px] gap-2"
        >
          <ChefHat className="h-4 w-4 stroke-[2.5]" />
          <span>Vařit</span>
        </Button>

        <button
          type="button"
          onClick={handleToggleFavorite}
          aria-label={isFavorite ? "Odebrat z oblíbených" : "Přidat do oblíbených"}
          className={cn(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-all cursor-pointer min-h-[44px] active:scale-[0.98]",
            isFavorite
              ? "bg-rose-50 border-rose-200 text-rose-600 shadow-xs"
              : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
          )}
        >
          <Heart
            className={cn(
              "h-5 w-5 transition-colors",
              isFavorite ? "fill-rose-500 text-rose-500" : "text-slate-400 hover:text-rose-500",
              isPopping && "animate-heart-pop"
            )}
          />
        </button>

        {canEdit && (
          <>
            <Link href={`/recepty/${recipe.id}/upravit`}>
              <Button variant="outline" className="h-11 w-11 p-0 shrink-0 min-h-[44px]" title="Upravit recept">
                <Edit3 className="h-4 w-4" />
              </Button>
            </Link>

            <DeleteRecipeButton
              recipeId={recipe.id}
              recipeTitle={recipe.title}
              variant="mobile"
            />
          </>
        )}
      </div>
    </div>
  );
}
