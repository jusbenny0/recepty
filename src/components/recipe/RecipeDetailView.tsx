"use client";

import React, { useState, useEffect, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Edit3,
  Heart,
  Printer,
  ChefHat,
  X,
  Minus,
  Plus,
  Check,
  Timer,
} from "lucide-react";
import { Navbar, type NavbarUser } from "@/components/Navbar";
import { IngredientsList } from "@/components/recipe/IngredientsList";
import { NoteList } from "@/components/recipe/NoteList";
import { VariationPanel } from "@/components/recipe/VariationPanel";
import { DeleteRecipeButton } from "@/components/recipe/DeleteRecipeButton";
import { TimerBar } from "@/components/recipe/TimerBar";
import { Button } from "@/components/ui/button";
import { Ingredient, RecipeVariation, StickyNote } from "@/db/schema";
import { getPhotoUrl } from "@/lib/photo-utils";
import { scaleIngredients } from "@/lib/ingredients";
import { composeIngredients } from "@/lib/variations";
import { cn } from "@/lib/utils";
import { findDurations } from "@/lib/timers";
import { parseInstructionSteps } from "@/lib/steps";
import { cookingSentence } from "@/lib/cooking-text";
import type { CookingInfo } from "@/lib/cooking";
import { RecipePrintSheet } from "@/components/recipe/RecipePrintSheet";
import { CookTodayButton } from "@/components/recipe/CookTodayButton";
import { ShareRecipeButton, type ShareState } from "@/components/recipe/ShareRecipeButton";
import { RecipeEditorsButton, type EditorInfo } from "@/components/recipe/RecipeEditorsButton";
import { CopyRecipeButton } from "@/components/recipe/CopyRecipeButton";
import {
  startTimer,
  useTimersForRecipe,
  getRemainingMs,
  formatRemaining,
  type TimerRecord,
} from "@/lib/timers-store";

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
  prep_minutes?: number | null;
  photo_placeholder?: boolean;
}

interface RecipeDetailViewProps {
  recipe: RecipeData;
  notes: StickyNote[];
  initialVariations: RecipeVariation[];
  initialVariationId: number | null;
  ownerName?: string | null;
  user: NavbarUser;
  canEdit?: boolean;
  /** smazat recept smí jen vlastník a admin (editor ne) */
  canDelete?: boolean;
  /** „Kdo smí upravovat“: vlastník a admin */
  canManageEditors?: boolean;
  /** editoři receptu (vidí je vlastník, editoři a admin) */
  editors?: EditorInfo[];
  /** kopie receptu: „Podle receptu …“ (id null = originál zmizel nebo ho nevidíte) */
  copiedFrom?: { id: number | null; title: string; owner: string | null } | null;
  /** divák je vlastník receptu: „Uložit kopii“ se neukazuje (E3) */
  isOwner?: boolean;
  /** moje už uložená kopie tohoto receptu: místo „Uložit kopii“ odkaz „Vaše kopie“ (E3) */
  myCopyId?: number | null;
  canManageNotes?: boolean;
  isLoggedIn?: boolean;
  /** Údaje o vaření (plán 5.5) */
  cooking?: CookingInfo | null;
  /** Můj dnešní záznam „Vařím“ u tohoto receptu (pro „Dnes vaříte · vrátit“) */
  todayDecisionId?: number | null;
  /** Sdílecí odkaz (plán 5.8): null = žádný; canShare = smí vytvořit */
  share?: ShareState | null;
  canShare?: boolean;
  /** host webu pro patičku tisku, např. recepty.bmq.cz */
  siteHost?: string;
}

// Česká čísla: "1 porce", "2-4 porce", "5+ porcí" / "1 krok", "2-4 kroky", "5+ kroků"
function pluralizeServings(n: number): string {
  if (n === 1) return "porce";
  if (n >= 2 && n <= 4) return "porce";
  return "porcí";
}
// „pro 1 porci“, „pro 2-4 porce“, „pro 5+ porcí“ (4. pád)
function servingsAccusative(n: number): string {
  if (n === 1) return "porci";
  if (n >= 2 && n <= 4) return "porce";
  return "porcí";
}
function pluralizeSteps(n: number): string {
  if (n === 1) return "krok";
  if (n >= 2 && n <= 4) return "kroky";
  return "kroků";
}

export function RecipeDetailView({
  recipe,
  notes,
  initialVariations,
  initialVariationId,
  ownerName = null,
  user,
  canEdit = true,
  canDelete = canEdit,
  canManageEditors = false,
  editors = [],
  copiedFrom = null,
  isOwner = false,
  myCopyId = null,
  canManageNotes = true,
  isLoggedIn = false,
  cooking = null,
  todayDecisionId = null,
  share = null,
  canShare = false,
  siteHost = "recepty.bmq.cz",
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
  const [variationHighlight, setVariationHighlight] = useState(false);
  const [showTimerPanel, setShowTimerPanel] = useState(false);

  // Minutky tohoto receptu (modulový store, bez provideru). Používá se
  // k zobrazení pruhu nad spodní lištou i k dynamickému odsazení obsahu.
  const recipeTimers = useTimersForRecipe(recipe.id);

  // Signál pro IngredientsList, aby zahodil svá odškrtnutí (tlačítko „Začít znovu“)
  const [ingredientsResetSignal, setIngredientsResetSignal] = useState(0);

  const selectedVariation = variations.find((item) => item.id === selectedVariationId) ?? null;
  const variationKey = selectedVariation ? String(selectedVariation.id) : "base";

  // Odškrtané kroky postupu v běžném zobrazení receptu (mimo režim vaření).
  // Při změně variace se stav načte přes "adjust state during render" (bez efektu).
  const detailStepsKey = `${recipe.id}_${variationKey}`;
  const [detailStepsState, setDetailStepsState] = useState<{ key: string; done: Set<number> }>({
    key: detailStepsKey,
    done: new Set<number>(),
  });
  if (detailStepsState.key !== detailStepsKey) {
    let done = new Set<number>();
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(`recepty_detail_${detailStepsKey}_steps_done`);
        const parsed = stored ? JSON.parse(stored) : [];
        done = new Set(Array.isArray(parsed) ? parsed : []);
      } catch {
        done = new Set<number>();
      }
    }
    setDetailStepsState({ key: detailStepsKey, done });
  }
  const detailStepsDone = detailStepsState.done;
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

  const toggleDetailStep = (index: number) => {
    setDetailStepsState((prev) => {
      const next = new Set(prev.done);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      try {
        localStorage.setItem(
          `recepty_detail_${detailStepsKey}_steps_done`,
          JSON.stringify(Array.from(next))
        );
      } catch {
        // ignore
      }
      return { key: prev.key, done: next };
    });
  };

  const resetEverything = () => {
    setDetailStepsState({ key: detailStepsKey, done: new Set<number>() });
    setDimmedSteps(new Set());
    setActiveStep(0);
    setIngredientsResetSignal((n) => n + 1);
    try {
      localStorage.removeItem(`recepty_detail_${detailStepsKey}_steps_done`);
      localStorage.removeItem(`recepty_cooking_${recipe.id}_${variationKey}_steps_dimmed`);
      localStorage.removeItem(`recepty_cooking_${recipe.id}_${variationKey}_checked`);
    } catch {
      // ignore
    }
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

  const markStepDoneAndAdvance = (stepIndex: number) => {
    setDimmedSteps((prev) => {
      const next = new Set(prev);
      next.add(stepIndex);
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

  // Krok dál: oznaci aktuální krok za hotový a posune na další (pro tlačítko i klávesy).
  const goToNextStep = () => {
    setActiveStep((prev) => {
      markStepDoneAndAdvance(prev);
      return Math.min(prev + 1, Math.max(instructionSteps.length - 1, 0));
    });
  };

  const goToPrevStep = () => {
    setActiveStep((prev) => Math.max(prev - 1, 0));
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
        goToNextStep();
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        setActiveStep(0);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCookingMode, instructionSteps.length]);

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

  // Deep-link z karty (#variace / ?v=…): srovnat scroll na panel variací a chvíli ho zvýraznit.
  // Pouhá kotva je nespolehlivá — lazy obrázky mění výšku dokumentu až po prvním vykreslení.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const wantsVariations = window.location.hash === "#variace" || initialVariationId !== null;
    if (!wantsVariations) return;
    let cancelled = false;
    const scrollToPanel = () => {
      const el = document.getElementById("variace");
      if (!el || cancelled) return;
      const top = el.getBoundingClientRect().top + window.scrollY - 76;
      window.scrollTo({ top: Math.max(top, 0), behavior: "smooth" });
    };
    const raf = window.requestAnimationFrame(scrollToPanel);
    const t1 = window.setTimeout(scrollToPanel, 300);
    const t2 = window.setTimeout(() => {
      scrollToPanel();
      setVariationHighlight(true);
    }, 800);
    const t3 = window.setTimeout(() => setVariationHighlight(false), 3200);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [initialVariationId]);

  // ==========================================
  // COOKING MODE FULLSCREEN VIEW
  // Celoobrazovková bílá plocha pro vaření u linky. Žádný transform/backdrop-blur
  // na tomto kořeni — spodní lišta uvnitř je position:fixed a musí se počítat
  // vůči viewportu, ne vůči animovanému předkovi.
  // ==========================================
  if (isCookingMode) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-paper">
        <div className="sticky top-0 z-20 bg-paper">
        <header className="border-b border-rule bg-paper px-4 py-3 sm:px-8">
          <div className="flex items-center gap-3 sm:justify-between">
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-heading text-lg font-semibold text-ink sm:text-xl">
                {recipe.title}
                {selectedVariation ? ` · ${selectedVariation.name}` : ""}
              </h1>
              {wakeLockActive && (
                <p className="truncate text-xs text-ink-3">Obrazovka zůstane rozsvícená</p>
              )}
            </div>

            <div className="hidden shrink-0 items-center gap-2 sm:flex">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowTimerPanel((v) => !v)}
                aria-pressed={showTimerPanel}
                className="gap-1.5"
              >
                <Timer className="h-4 w-4" />
                <span>Minutka</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setServings((prev) => Math.max(1, prev - 1))}
                aria-label="Snížit porce"
              >
                <Minus className="h-4 w-4" />
              </Button>
              <span className="nums w-6 shrink-0 text-center text-base font-semibold text-ink">
                {servings}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setServings((prev) => prev + 1)}
                aria-label="Zvýšit porce"
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setIsCookingMode(false)}
              aria-label="Zavřít režim vaření"
              className="shrink-0 sm:ml-1"
            >
              <X className="h-5 w-5" />
            </Button>
          </div>

          <div className="mt-2 flex items-center justify-between gap-3 sm:hidden">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowTimerPanel((v) => !v)}
              aria-pressed={showTimerPanel}
              className="gap-1.5"
            >
              <Timer className="h-4 w-4" />
              <span>+ Minutka</span>
            </Button>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setServings((prev) => Math.max(1, prev - 1))}
                aria-label="Snížit porce"
              >
                <Minus className="h-4 w-4" />
              </Button>
              <span className="nums w-6 shrink-0 text-center text-base font-semibold text-ink">
                {servings}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setServings((prev) => prev + 1)}
                aria-label="Zvýšit porce"
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </header>

        {showTimerPanel && (
          <div className="flex flex-wrap items-center gap-2 border-b border-rule bg-wash px-4 py-3 sm:px-8">
            <span className="text-sm font-semibold text-ink">+ Minutka:</span>
            {[5, 10, 15, 30].map((m) => (
              <Button
                key={m}
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  startTimer(recipe.id, `Minutka ${m} min`, m * 60);
                  setShowTimerPanel(false);
                }}
              >
                {m} min
              </Button>
            ))}
            <button
              type="button"
              onClick={() => setShowTimerPanel(false)}
              className="min-h-[44px] cursor-pointer px-2 text-sm font-semibold text-ink-3 hover:text-ink"
            >
              Zavřít
            </button>
          </div>
        )}
        </div>


        <main
          className={cn(
            "mx-auto w-full max-w-3xl flex-1 space-y-10 px-4 py-6 sm:px-8",
            recipeTimers.some((t) => t.doneAck) ? "pb-56" : "pb-40"
          )}
        >
          <div className="rounded-sm bg-wash p-5 sm:p-6">
            <IngredientsList
              key={`cooking-${variationKey}-${ingredientsResetSignal}`}
              recipeId={recipe.id}
              storageKey={`recepty_cooking_${recipe.id}_${variationKey}_checked`}
              ingredients={displayIngredients}
              large
            />
          </div>

          <div className="space-y-3">
            {instructionSteps.map((step, idx) => {
              const isDimmed = dimmedSteps.has(idx);
              const isActive = idx === activeStep && !isDimmed;
              const durations = findDurations(step);
              return (
                <div
                  key={idx}
                  onClick={() => toggleStepDim(idx)}
                  data-cooking-step={idx}
                  className={cn(
                    "flex cursor-pointer items-start gap-4 rounded-sm px-4 py-5 select-none",
                    isActive ? "animate-step-in bg-wash" : "bg-transparent",
                    isDimmed && "opacity-50"
                  )}
                >
                  <span
                    className={cn(
                      "nums flex h-10 w-10 shrink-0 items-center justify-center rounded-sm font-heading text-xl font-semibold",
                      isDimmed || isActive ? "bg-green text-white" : "bg-wash text-green"
                    )}
                  >
                    {isDimmed ? <Check className="h-5 w-5 stroke-[3]" /> : idx + 1}
                  </span>
                  <div className="max-w-[65ch] flex-1 space-y-3 pt-1.5">
                    <p
                      className={cn(
                        "text-[20px] leading-relaxed sm:text-[24px]",
                        isDimmed ? "text-ink-3 line-through" : "text-ink"
                      )}
                    >
                      {step}
                    </p>
                    {durations.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {durations.map((d, dIdx) => (
                          <StepTimerButton
                            key={dIdx}
                            recipeId={recipe.id}
                            sourceKey={`step-${variationKey}-${idx}-${dIdx}`}
                            label={`Krok ${idx + 1} · ${d.label}`}
                            seconds={d.seconds}
                            timer={recipeTimers.find(
                              (t) => t.sourceKey === `step-${variationKey}-${idx}-${dIdx}`
                            )}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {recipeTimers.length > 0 && (
            <p className="text-xs text-ink-3">
              Nechte appku otevřenou, jinak se ozve až po návratu.
            </p>
          )}

          {notes.length > 0 && (
            <NoteList recipeId={recipe.id} initialNotes={notes} canManage={canManageNotes} />
          )}
        </main>


        {/* Sticky lišta pro jednu ruku: minutky + Předchozí / Krok X z Y / Další krok */}
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-paper px-4 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-8">
          <div className="mx-auto w-full max-w-3xl">
            {recipeTimers.length > 0 && (
              <TimerBar recipeId={recipe.id} className="mb-2" />
            )}
            <div className="flex items-center gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={goToPrevStep}
                disabled={activeStep <= 0}
                className="flex-1"
              >
                Předchozí
              </Button>
              <span className="nums shrink-0 text-sm font-semibold text-ink-3">
                Krok {Math.min(activeStep + 1, Math.max(instructionSteps.length, 1))} z {instructionSteps.length}
              </span>
              <Button type="button" onClick={goToNextStep} className="flex-1">
                Další krok
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }


  // ==========================================
  // NORMAL RECIPE DETAIL VIEW
  // ==========================================
  const metaParts: string[] = [];
  if (ownerName && !canDelete) metaParts.push(`Recept od ${ownerName}`);
  metaParts.push(`${baseServings} ${pluralizeServings(baseServings)}`);
  metaParts.push(`${instructionSteps.length} ${pluralizeSteps(instructionSteps.length)}`);
  metaParts.push(recipe.visibility === "private" ? "Soukromý" : "Veřejný");
  const cookingLine = cookingSentence(cooking);

  return (
    <>
    <div className="print-hide flex min-h-screen flex-col bg-paper">
      <Navbar showAddButton={false} user={user} />

      <main className="mx-auto w-full max-w-[1200px] flex-1 space-y-10 px-5 py-6 pb-28 lg:px-10 lg:py-10 lg:pb-16">
        {/* Back Link & Desktop Favorite */}
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/recepty"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-ink-3 transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Zpět na přehled</span>
          </Link>

          <div className="hidden items-center lg:flex">
            <Button
              type="button"
              variant="ghost"
              onClick={handleToggleFavorite}
              aria-label={isFavorite ? "Odebrat z oblíbených" : "Přidat do oblíbených"}
              className="gap-2 text-ink-3 hover:text-heart"
            >
              <Heart
                className={cn(
                  "h-4 w-4 transition-colors",
                  isFavorite ? "fill-heart text-heart" : "text-ink-3",
                  isPopping && "animate-heart-pop"
                )}
              />
              <span>{isFavorite ? "Oblíbené" : "Do oblíbených"}</span>
            </Button>
          </div>
        </div>

        {/* Hero: fotka + název, meta, popis, štítky */}
        <div className="grid grid-cols-1 gap-8 pb-2 lg:grid-cols-2 lg:items-end lg:gap-12">
          <div className="order-2 flex flex-col gap-4 lg:order-1">
            <div>
              <h1 className="font-heading text-[28px] font-semibold leading-[1.1] tracking-[-0.01em] text-ink break-words [overflow-wrap:anywhere] lg:text-[40px]">
                {recipe.title}
              </h1>
              <p className="mt-2 text-sm text-ink-3">{metaParts.join(" · ")}</p>
              {cookingLine && <p className="mt-1 text-sm text-ink-3">{cookingLine}</p>}
              {copiedFrom && (
                <p className="mt-1 text-sm text-ink-3 break-words [overflow-wrap:anywhere]">
                  Podle receptu{" "}
                  {copiedFrom.id !== null ? (
                    <Link
                      href={`/recepty/${copiedFrom.id}`}
                      className="font-semibold text-ink-2 underline decoration-rule-strong underline-offset-4 hover:text-ink hover:decoration-green"
                    >
                      {copiedFrom.title}
                    </Link>
                  ) : (
                    <span className="font-semibold text-ink-2">{copiedFrom.title}</span>
                  )}
                  {copiedFrom.owner && <> od {copiedFrom.owner}</>}
                </p>
              )}
              {editors.length > 0 && (
                <p className="mt-1 text-sm text-ink-3 break-words [overflow-wrap:anywhere]">
                  Upravují také: {editors.map((e) => e.displayUsername || e.username).filter(Boolean).join(", ")}
                </p>
              )}
            </div>

            {recipe.description && (
              <p className="break-words text-[16px] leading-relaxed text-ink-2 [overflow-wrap:anywhere] sm:text-[17px]">
                {recipe.description}
              </p>
            )}

            {recipe.tags && recipe.tags.length > 0 && (
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {recipe.tags.map((tag, idx) => (
                  <span key={idx} className="text-sm text-ink-2">
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-start gap-2 pt-1">
              <CookTodayButton recipeId={recipe.id} todayDecisionId={todayDecisionId} />
              <Button type="button" variant="secondary" size="sm" onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                <span>Tisk</span>
              </Button>
              <ShareRecipeButton recipeId={recipe.id} initialShare={share} canShare={canShare} />
              {isLoggedIn && !isOwner && (myCopyId || recipe.visibility !== "private" || canDelete) && (
                <CopyRecipeButton recipeId={recipe.id} recipeTitle={recipe.title} myCopyId={myCopyId} />
              )}
            </div>

            {canEdit && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Link href={`/recepty/${recipe.id}/upravit`}>
                  <Button type="button" variant="outline" size="sm">
                    <Edit3 className="h-4 w-4" />
                    <span>Upravit</span>
                  </Button>
                </Link>
                {canManageEditors && (
                  <RecipeEditorsButton recipeId={recipe.id} ownerId={recipe.user_id ?? null} initialEditors={editors} />
                )}
                {canDelete && (
                  <DeleteRecipeButton recipeId={recipe.id} recipeTitle={recipe.title} variant="desktop" />
                )}
              </div>
            )}
          </div>

          <div className="order-1 lg:order-2">
            <div className="relative aspect-4/3 w-full overflow-hidden rounded-sm bg-wash">
              <Image
                src={photoUrl}
                alt={recipe.title}
                fill
                priority
                className="object-cover"
                unoptimized
              />
            </div>
            {selectedVariation && (
              <p className="mt-2 text-xs text-ink-3">
                {selectedVariation.photo_key
                  ? `Fotka: ${selectedVariation.name}`
                  : `${selectedVariation.name} · základní fotka`}
              </p>
            )}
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
            highlight={variationHighlight}
          />
        )}

        {/* Recipe Body: Ingredients & Instructions + Notes */}
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Column: Servings Stepper + Ingredients (lg:col-span-4) */}
          <div className="space-y-6 rounded-sm bg-wash p-6 lg:sticky lg:top-24 lg:col-span-4 lg:p-8">
            {/* Servings Stepper */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-ink">Počet porcí</span>
                {servings !== baseServings && (
                  <button
                    type="button"
                    onClick={() => setServings(baseServings)}
                    className="min-h-[44px] cursor-pointer text-xs font-semibold text-green hover:underline"
                  >
                    Původní ({baseServings})
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setServings((prev) => Math.max(1, prev - 1))}
                  aria-label="Snížit porce"
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <span
                  className={cn(
                    "nums w-10 text-center text-xl font-semibold",
                    servings !== baseServings ? "text-green" : "text-ink"
                  )}
                >
                  {servings}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setServings((prev) => prev + 1)}
                  aria-label="Zvýšit porce"
                >
                  <Plus className="h-4 w-4" />
                </Button>
                <span className="text-sm text-ink-3">{pluralizeServings(servings)}</span>
              </div>
            </div>

            <div className="pt-4">
              <IngredientsList
                key={`detail-${variationKey}-${ingredientsResetSignal}`}
                recipeId={recipe.id}
                storageKey={`recepty_cooking_${recipe.id}_${variationKey}_checked`}
                ingredients={displayIngredients}
              />
            </div>
          </div>

          {/* Right Column: Instructions & Notes (lg:col-span-8) */}
          <div className="space-y-10 lg:col-span-8">
            {/* Instructions */}
            <section className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-heading text-[20px] font-semibold text-ink lg:text-[22px]">
                  {selectedVariation?.instructions_override ? "Postup podle variace" : "Postup přípravy"}
                </h2>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={resetEverything}
                    className="min-h-[44px] cursor-pointer text-sm font-semibold text-ink-3 hover:text-ink hover:underline underline-offset-4"
                  >
                    Začít znovu
                  </button>
                  <Button
                    type="button"
                    onClick={() => setIsCookingMode(true)}
                    className="hidden gap-2 lg:inline-flex"
                  >
                    <ChefHat className="h-4 w-4 stroke-[2.5]" />
                    <span>Začít vařit</span>
                  </Button>
                </div>
              </div>

              {/* F5: množství v textu kroků se nepřepočítává */}
              {servings !== baseServings && (
                <p className="text-sm text-ink-3">
                  Množství v postupu platí pro {baseServings} {servingsAccusative(baseServings)}.
                </p>
              )}

              {/* Numbered Steps — odškrtnutelné i mimo režim vaření */}
              <div className="space-y-2">
                {instructionSteps.map((step, idx) => {
                  const isDone = detailStepsDone.has(idx);
                  const durations = findDurations(step);
                  return (
                    <div
                      key={idx}
                      role="button"
                      tabIndex={0}
                      onClick={() => toggleDetailStep(idx)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          toggleDetailStep(idx);
                        }
                      }}
                      aria-pressed={isDone}
                      className={cn(
                        "flex min-h-[44px] w-full cursor-pointer items-start gap-4 rounded-sm px-3 py-3 text-left select-none transition-colors",
                        isDone ? "bg-transparent" : "hover:bg-wash"
                      )}
                    >
                      <span
                        className={cn(
                          "nums flex h-10 w-10 shrink-0 items-center justify-center rounded-sm font-heading text-xl font-semibold",
                          isDone ? "bg-green text-white" : "bg-wash text-green"
                        )}
                      >
                        {isDone ? <Check className="h-5 w-5 stroke-[3]" /> : idx + 1}
                      </span>
                      <div className="max-w-[65ch] flex-1 space-y-3 pt-1.5">
                        <p
                          className={cn(
                            "text-[16px] leading-relaxed lg:text-[17px]",
                            isDone ? "text-ink-3 line-through" : "text-ink"
                          )}
                        >
                          {step}
                        </p>
                        {durations.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {durations.map((d, dIdx) => (
                              <StepTimerButton
                                key={dIdx}
                                recipeId={recipe.id}
                                sourceKey={`step-${variationKey}-${idx}-${dIdx}`}
                                label={`Krok ${idx + 1} · ${d.label}`}
                                seconds={d.seconds}
                                timer={recipeTimers.find(
                                  (t) => t.sourceKey === `step-${variationKey}-${idx}-${dIdx}`
                                )}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-ink-3">
                Klepnutím na krok si ho odškrtnete. Hodí se i při vaření bez režimu vaření.
              </p>
            </section>

            {/* Sticky Notes & Variations — čitelné pro všechny, kdo recept vidí; spravuje jen autor/admin */}
            {(canManageNotes || notes.length > 0) && (
              <NoteList recipeId={recipe.id} initialNotes={notes} canManage={canManageNotes} />
            )}
          </div>
        </div>
      </main>

      {/* Pruh běžících minutek nad spodní lištou (mobil i desktop) */}
      {recipeTimers.length > 0 && (
        <div className="fixed inset-x-0 bottom-[64px] z-30 border-t border-rule bg-paper px-3 py-2 lg:bottom-0 lg:px-10 lg:py-3">
          <TimerBar recipeId={recipe.id} className="mx-auto max-w-[1200px]" />
        </div>
      )}

      {/* Mobile Sticky Bottom Action Bar: jediné CTA vaření + srdce */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2.5 border-t border-rule bg-paper p-3 pb-safe lg:hidden">
        <Button
          type="button"
          onClick={() => setIsCookingMode(true)}
          className="flex-1 gap-2"
        >
          <ChefHat className="h-4 w-4 stroke-[2.5]" />
          <span>Začít vařit</span>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={handleToggleFavorite}
          aria-label={isFavorite ? "Odebrat z oblíbených" : "Přidat do oblíbených"}
        >
          <Heart
            className={cn(
              "h-5 w-5 transition-colors",
              isFavorite ? "fill-heart text-heart" : "text-ink-3",
              isPopping && "animate-heart-pop"
            )}
          />
        </Button>
      </div>
    </div>
    <RecipePrintSheet
      title={selectedVariation ? `${recipe.title} (${selectedVariation.name})` : recipe.title}
      servings={servings}
      prepMinutes={recipe.prep_minutes ?? null}
      ingredients={displayIngredients}
      steps={instructionSteps}
      photoUrl={recipe.photo_placeholder ? null : getPhotoUrl(selectedVariation?.photo_key || recipe.photo_key, { thumb: true })}
      shareUrl={share?.url ?? null}
      qrSvg={share?.qr_svg ?? null}
      siteHost={siteHost}
    />
    </>
  );
}

// Velké tlačítko pod krokem postupu: "Spustit minutku 20 min". Když pro
// tento krok už minutka běží, ukazuje zbývající čas místo spouštění nové.
// stopPropagation, ať klik na tlačítko nezaklikne i celý krok jako hotový.
function StepTimerButton({
  recipeId,
  sourceKey,
  label,
  seconds,
  timer,
}: {
  recipeId: number;
  sourceKey: string;
  label: string;
  seconds: number;
  timer?: TimerRecord;
}) {
  const minutesLabel = formatDurationLabel(seconds);

  if (timer && !timer.doneAck) {
    const remaining = getRemainingMs(timer);
    return (
      <button
        type="button"
        onClick={(e) => e.stopPropagation()}
        className="flex h-12 min-h-[48px] items-center gap-2 rounded-sm bg-wash px-5 text-[15px] font-semibold text-green"
      >
        <Timer className="h-5 w-5 shrink-0" />
        <span className="nums">Minutka běží · {formatRemaining(remaining)}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        startTimer(recipeId, label, seconds, sourceKey);
      }}
      className="flex h-12 min-h-[48px] items-center gap-2 rounded-sm bg-wash px-5 text-[15px] font-semibold text-green transition-colors hover:bg-rule-strong"
    >
      <Timer className="h-5 w-5 shrink-0" />
      <span>Spustit minutku {minutesLabel}</span>
    </button>
  );
}

function formatDurationLabel(seconds: number): string {
  if (seconds % 3600 === 0 && seconds >= 3600) {
    const hours = seconds / 3600;
    return `${hours} ${hours === 1 ? "hod" : "hod"}`;
  }
  if (seconds >= 60) {
    const minutes = Math.round(seconds / 60);
    return `${minutes} min`;
  }
  return `${seconds} s`;
}
