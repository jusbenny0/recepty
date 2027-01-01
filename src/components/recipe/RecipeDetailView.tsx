"use client";

import { TopBar, topBarButtonClassName } from "@/components/ios/TopBar";
import { Segmented } from "@/components/ios/Segmented";
import React, { useState, useEffect, useMemo } from "react";
import Image from "next/image";
import { flushSync } from "react-dom";
import { PhotoCredit } from "./PhotoCredit";
import { PhotoGallery } from "./PhotoGallery";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Pencil,
  Heart,
  Printer,
  ChefHat,
  X,
  Minus,
  Plus,
  Check,
  Timer,
  ChevronLeft,
  ChevronRight,
  Lock,
} from "lucide-react";
import { Navbar, type NavbarUser } from "@/components/Navbar";
import { IngredientsList } from "@/components/recipe/IngredientsList";
import { NoteList } from "@/components/recipe/NoteList";
import { VariationPanel } from "@/components/recipe/VariationPanel";
import { DeleteRecipeButton } from "@/components/recipe/DeleteRecipeButton";
import { TimerBar } from "@/components/recipe/TimerBar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Ingredient, RecipeVariation, StickyNote } from "@/db/schema";
import { getPhotoUrl, type RecipePhoto } from "@/lib/photo-utils";
import { scaleIngredients } from "@/lib/ingredients";
import { composeIngredients } from "@/lib/variations";
import { cn } from "@/lib/utils";
import { findDurations } from "@/lib/timers";
import { parseInstructionSteps } from "@/lib/steps";
import { cookedFact, cookingNote, formatPrepMinutes } from "@/lib/cooking-text";
import { tagKeys, tagLabel } from "@/lib/tag-labels";
import { ActionList, ActionRow, ActionRowLink } from "@/components/ui/action-list";
import { PhotoPlaceholder } from "@/components/recipe/PhotoPlaceholder";
import { RecipeFacts, type RecipeFact } from "@/components/recipe/RecipeFacts";
import type { CookingInfo } from "@/lib/cooking";
import { RecipePrintSheet } from "@/components/recipe/RecipePrintSheet";
import { CookTodayButton } from "@/components/recipe/CookTodayButton";
import { ShareRecipeButton, type ShareState } from "@/components/recipe/ShareRecipeButton";
import { RecipeEditorsButton, type EditorInfo } from "@/components/recipe/RecipeEditorsButton";
import { CopyRecipeButton } from "@/components/recipe/CopyRecipeButton";
import { ShoppingListButton } from "@/components/recipe/ShoppingListButton";
import { surovinyProKroky, vazbyProVariantu, vypisSurovin, type VazbyKroku } from "@/lib/vazby-kroku";
import { Pridame } from "@/components/recipe/Pridame";
import { cookWrittenText, createCookStarter } from "@/lib/start-cooking";
import {
  nastavZvukMinutky,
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
  step_ingredients?: VazbyKroku | null;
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
  photo_source?: string | null;
  photo_credit?: string | null;
}

interface RecipeDetailViewProps {
  keepAwake?: boolean;
  timerSound?: boolean;
  recipe: RecipeData;
  /** všechny fotky receptu, hlavní první */
  photos?: RecipePhoto[];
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
  viaCollectionOnly?: boolean;
  canCopy?: boolean;
  canShare?: boolean;
  /** D2: název skupiny receptu (u skupinového receptu), např. „Rodina“ */
  groupName?: string | null;
  /** O3: admin aplikace vidí cizí soukromý recept jen díky roli admina → štítek „Soukromé“ */
  adminPrivateLabel?: boolean;
  /** host webu pro patičku tisku, např. recepty.bmq.cz */
  siteHost?: string;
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

function subscribeDesktop(notify: () => void) {
  const media = window.matchMedia("(min-width: 64rem)");
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

export function RecipeDetailView({
  keepAwake = true,
  timerSound = true,
  recipe,
  photos = [],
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
  viaCollectionOnly = false,
  canCopy = false,
  canShare = false,
  groupName = null,
  adminPrivateLabel = false,
  siteHost = "recepty.bmq.cz",
}: RecipeDetailViewProps) {
  const router = useRouter();
  const desktopActions = React.useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia("(min-width: 64rem)").matches,
    () => false
  );
  const [printReady, setPrintReady] = useState(false);
  const [isFavorite, setIsFavorite] = useState(Boolean(recipe.is_favorite));
  const [isUpdatingFav, setIsUpdatingFav] = useState(false);
  const [isPopping, setIsPopping] = useState(false);
  const [servings, setServings] = useState<number>(recipe.servings || 4);
  const [isCookingMode, setIsCookingMode] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const previousCookingStep = React.useRef<number | null>(null);
  const [variations, setVariations] = useState(initialVariations);
  const [selectedVariationId, setSelectedVariationId] = useState<number | null>(initialVariationId);
  const [variationHighlight, setVariationHighlight] = useState(false);
  // Telefon: přepínač Suroviny | Postup (detail) a Postup | Suroviny (vaření). Na počítači je vidět obojí.
  const [cast, setCast] = useState<"suroviny" | "postup">("suroviny");
  const [vareniCast, setVareniCast] = useState<"suroviny" | "postup">("postup");
  const [showTimerPanel, setShowTimerPanel] = useState(false);
  // „Začít vařit“ zapíše vaření jako „Vařím“ v appce; jeden starter = nejvýš jeden POST naráz.
  const [startCook] = useState(() => createCookStarter(recipe.id));
  const [cookBusy, setCookBusy] = useState(false);
  // Krátké potvrzení dole („Zapsáno, že dnes vaříte…“ s Vrátit, „Dobrou chuť“, chyba).
  const [toast, setToast] = useState<{ text: string; undoId?: number } | null>(null);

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

  const showToast = (text: string, undoId?: number) => setToast({ text, undoId });

  // „Začít vařit“: zapsat vaření (dnes jen jednou) a otevřít režim vaření. Když zápis selže,
  // režim se neotevře a ukáže se chyba (jako v appce).
  const handleStartCooking = async () => {
    if (cookBusy) return;
    setCookBusy(true);
    const res = await startCook(todayDecisionId);
    setCookBusy(false);
    if (res.kind === "error") {
      showToast(res.message);
      return;
    }
    setIsCookingMode(true);
    if (res.kind === "written") {
      if (res.created) showToast(cookWrittenText(recipe.title), res.decisionId);
      router.refresh(); // fakt „Vařeno“ a „Dnes vaříte · vrátit“ ze serveru
    }
  };

  const undoCooking = async (decisionId: number) => {
    setToast(null);
    try {
      const res = await fetch(`/api/decisions/${decisionId}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      router.refresh();
    } catch {
      showToast("Vrácení se neuložilo. Zkuste to znovu.");
    }
  };

  // „Hotovo“ na posledním kroku: režim zavřít a postup vynulovat (appka maže uložený stav vaření).
  const finishCooking = () => {
    setIsCookingMode(false);
    setDimmedSteps(new Set());
    setActiveStep(0);
    try {
      localStorage.removeItem(`recepty_cooking_${recipe.id}_${variationKey}_steps_dimmed`);
    } catch {
      // ignore
    }
    showToast("Dobrou chuť.");
    window.scrollTo({ top: 0 });
  };

  // Recalculated ingredients based on current servings
  const displayIngredients = useMemo(() => {
    return scaleIngredients(composedIngredients, servings, baseServings);
  }, [composedIngredients, servings, baseServings]);

  // Suroviny u kroku („Potřebujeme: …“): odhad upravený ruční volbou; indexy nad nepřepočtenými surovinami
  // (přepočet skloňuje názvy), zobrazují se přepočtené displayIngredients[i].
  const stepIngredientIdx = useMemo(
    () => surovinyProKroky(instructionSteps, composedIngredients,
      vazbyProVariantu(recipe.step_ingredients ?? null, recipe.ingredients, selectedVariation?.changes.ingredients)),
    [instructionSteps, composedIngredients, recipe.step_ingredients, recipe.ingredients, selectedVariation]
  );
  const stepIngredients = (idx: number): Ingredient[] =>
    (stepIngredientIdx[idx] ?? []).map((i) => displayIngredients[i]).filter(Boolean);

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

  // Potvrzení dole zmizí samo: se „Vrátit“ po 12 s, ostatní po 8 s.
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), toast.undoId ? 12000 : 8000);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => nastavZvukMinutky(timerSound), [timerSound]);

  // Po opuštění vaření uvolnit i opožděný výsledek žádosti.
  useEffect(() => {
    if (!isCookingMode || !keepAwake || !navigator.wakeLock?.request) return;
    let sentinel: WakeLockSentinel | undefined;
    let konec = false;
    let ceka = false;
    async function rozsvitit() {
      if (document.visibilityState !== "visible" || ceka || (sentinel && !sentinel.released)) return;
      ceka = true;
      try {
        const lock = await navigator.wakeLock.request("screen");
        if (konec) return await lock.release();
        sentinel = lock;
        setWakeLockActive(true);
        lock.addEventListener("release", () => {
          if (!konec && sentinel === lock) setWakeLockActive(false);
        });
      } catch {
        // Prohlížeč může žádost odmítnout např. při spoření baterie.
      } finally {
        ceka = false;
      }
    }
    void rozsvitit();
    document.addEventListener("visibilitychange", rozsvitit);
    return () => {
      konec = true;
      document.removeEventListener("visibilitychange", rozsvitit);
      sentinel?.release().catch(() => {});
      setWakeLockActive(false);
    };
  }, [isCookingMode, keepAwake]);

  // Keyboard controls for cooking mode (desktop): Esc = exit, arrows = previous/next step, R = reset
  useEffect(() => {
    if (!isCookingMode) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const desktop = window.matchMedia("(min-width: 64rem)").matches;
      if (desktop && (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
        target?.closest('select, [role="textbox"], [role="slider"], [role="spinbutton"]'))) return;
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
      } else if (desktop && (e.key === "ArrowLeft" || e.key === "ArrowUp")) {
        e.preventDefault();
        goToPrevStep();
      } else if (e.key === "ArrowDown" || (desktop && e.key === "ArrowRight") ||
        ((e.key === " " || e.key === "Spacebar") && !(desktop && target?.closest('button, [role="button"], a')))) {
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
    const previousStep = previousCookingStep.current;
    previousCookingStep.current = isCookingMode ? activeStep : null;
    if (!isCookingMode) return;
    const desktop = window.matchMedia("(min-width: 64rem)").matches;
    const phone = window.matchMedia("(max-width: 639px)").matches;
    const returningToFirstStep = activeStep === 0 && (previousStep ?? 0) > 0;
    if (!desktop && activeStep === 0 && !(phone && returningToFirstStep)) return;
    const el = document.querySelector<HTMLElement>(
      `[data-cooking-step="${Math.min(activeStep, instructionSteps.length - 1)}"]`
    );
    if (el && phone) {
      el.closest("[data-vareni]")?.scrollTo({ top: 0 });
    } else if (el) {
      el.scrollIntoView({
        block: desktop ? "nearest" : "center",
        behavior: desktop && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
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
  const toastView = toast && (
    <div
      className={cn(
        "pointer-events-none fixed inset-x-0 z-40 flex justify-center px-safe-4",
        isCookingMode
          ? recipeTimers.length > 0
            ? "bottom-[calc(8.5rem+var(--safe-bottom))]"
            : "bottom-[calc(5.5rem+var(--safe-bottom))]"
          : recipeTimers.length > 0
            ? "bottom-[calc(8.5rem+max(1rem,var(--safe-bottom)))] lg:bottom-24"
            : "bottom-[calc(5.5rem+max(1rem,var(--safe-bottom)))] lg:bottom-8"
      )}
    >
      <div
        role="status"
        className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-sm bg-ink px-4 py-3 text-base text-white shadow-lg"
      >
        <p className="min-w-0 flex-1 break-words">{toast.text}</p>
        {toast.undoId ? (
          <button
            type="button"
            onClick={() => void undoCooking(toast.undoId!)}
            className="min-h-[44px] shrink-0 cursor-pointer rounded-sm px-2 font-semibold text-white underline underline-offset-4"
          >
            Vrátit
          </button>
        ) : null}
      </div>
    </div>
  );

  const porceId = isCookingMode ? "porce-label-vareni" : "porce-label";
  const servingsControl = (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-y border-rule py-2">
      <div className="flex items-baseline gap-3">
        <span id={porceId} className="text-base text-ink-2">Porce</span>
        {servings !== baseServings && (
          <button
            type="button"
            onClick={() => setServings(baseServings)}
            className="min-h-[44px] cursor-pointer text-base font-semibold text-green hover:underline underline-offset-4"
          >
            Původní ({baseServings})
          </button>
        )}
      </div>
      <div className="flex items-center gap-2" role="group" aria-labelledby={porceId}>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => setServings((prev) => Math.max(1, prev - 1))}
          aria-label="Snížit porce"
        >
          <Minus />
        </Button>
        <span
          className={cn("nums w-10 text-center text-2xl font-semibold", servings !== baseServings ? "text-green" : "text-ink")}
          aria-live="polite"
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
          <Plus />
        </Button>
      </div>
    </div>
  );

  if (isCookingMode) {
    const stepCount = instructionSteps.length;
    const currentStep = Math.min(activeStep + 1, Math.max(stepCount, 1));
    const isLastStep = activeStep >= stepCount - 1;
    return (
      <div data-vareni className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-paper px-inset-safe lg:overflow-hidden">
        <div className="sticky top-0 z-20 bg-paper pt-safe">
        <header className="border-b border-rule bg-paper px-4 pt-3 pb-3 sm:px-8 max-sm:border-0 max-sm:pt-2">
          <div className="mx-auto flex w-full max-w-3xl items-start gap-3 max-sm:flex-row-reverse max-sm:items-center">
            <div className="min-w-0 flex-1">
              <h1 className="line-clamp-2 font-heading text-lg font-semibold leading-snug text-ink sm:text-xl max-sm:text-right max-sm:text-base">
                {recipe.title}
                {selectedVariation ? ` · ${selectedVariation.name}` : ""}
              </h1>
              {wakeLockActive && (
                <p className="truncate text-sm text-ink-3 max-sm:hidden">Obrazovka zůstane rozsvícená</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsCookingMode(false)}
              className="flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-sm px-2 text-base font-semibold text-ink hover:bg-wash max-sm:-ml-2 max-sm:text-green"
            >
              <X className="h-5 w-5" />
              <span>Zavřít</span>
            </button>
          </div>

          {/* Ukazatel kroků a „Krok 1 z 5“ (vzorek appky; vzor Recime) */}
          <div className="mx-auto mt-3 w-full max-w-3xl">
            <div
              className="flex gap-1.5"
              role="progressbar"
              aria-valuemin={1}
              aria-valuemax={Math.max(stepCount, 1)}
              aria-valuenow={currentStep}
              aria-label={`Krok ${currentStep} z ${stepCount}`}
            >
              {instructionSteps.map((_, idx) => (
                <span
                  key={idx}
                  className={cn("h-1.5 flex-1 rounded-sm", idx <= activeStep ? "bg-ink" : "bg-rule-strong")}
                />
              ))}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <p className="nums text-ink-2" aria-hidden="true">
                <span className="font-heading text-[26px] font-semibold text-ink">Krok {currentStep}</span>{" "}
                <span className="text-lg">z {stepCount}</span>
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowTimerPanel((v) => !v)}
                  aria-pressed={showTimerPanel}
                  className="gap-1.5 px-3"
                >
                  <Timer />
                  <span>Minutka</span>
                </Button>
                <span id="vareni-porce" className="ml-1 text-base text-ink-2 max-sm:hidden">Porce</span>
                <div className="flex items-center gap-1 max-sm:hidden" role="group" aria-labelledby="vareni-porce">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => setServings((prev) => Math.max(1, prev - 1))}
                    aria-label="Snížit porce"
                  >
                    <Minus />
                  </Button>
                  <span className="nums w-8 shrink-0 text-center text-lg font-semibold text-ink">
                    {servings}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => setServings((prev) => prev + 1)}
                    aria-label="Zvýšit porce"
                  >
                    <Plus />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </header>

        <div className="mx-auto w-full max-w-3xl px-4 pb-2 sm:hidden">
          <Segmented
            label="Co ukázat"
            value={vareniCast}
            onChange={setVareniCast}
            options={[
              { value: "postup", label: "Postup" },
              { value: "suroviny", label: "Suroviny" },
            ]}
          />
        </div>

        {showTimerPanel && (
          <div className="border-b border-rule bg-wash px-4 py-3 sm:px-8">
            <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-2">
              <span className="text-base font-semibold text-ink">Minutka:</span>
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
                className="min-h-[44px] cursor-pointer px-2 text-base font-semibold text-ink-2 hover:text-ink"
              >
                Zavřít
              </button>
            </div>
          </div>
        )}
        </div>


        <main
          className={cn(
            "mx-auto w-full max-w-3xl flex-1 space-y-10 px-4 py-6 sm:px-8 lg:grid lg:min-h-0 lg:max-w-[1200px] lg:grid-cols-[360px_minmax(0,1fr)] lg:grid-rows-1 lg:gap-8 lg:space-y-0 lg:pb-6",
            recipeTimers.some((t) => t.doneAck) ? "pb-56" : "pb-40"
          )}
        >
          <div className={cn("rounded-sm border border-rule bg-wash p-5 sm:p-6 lg:max-h-full lg:self-start lg:overflow-y-auto", vareniCast !== "suroviny" && "max-sm:hidden")}>
            <div className="sm:hidden">{servingsControl}</div>
            <IngredientsList
              key={`cooking-${variationKey}-${ingredientsResetSignal}`}
              recipeId={recipe.id}
              storageKey={`recepty_cooking_${recipe.id}_${variationKey}_checked`}
              ingredients={displayIngredients}
              large
            />
          </div>

          <div className="space-y-10 lg:overflow-y-auto">
            <ol className={cn("space-y-3 max-sm:!mt-0", vareniCast !== "postup" && "max-sm:hidden")}>
              {instructionSteps.map((step, idx) => {
                const isDimmed = dimmedSteps.has(idx);
                const isActive = idx === activeStep && !isDimmed;
                const durations = findDurations(step);
                return (
                  <li
                    key={idx}
                    onClick={() => toggleStepDim(idx)}
                    data-cooking-step={idx}
                    aria-current={idx === activeStep ? "step" : undefined}
                    className={cn(
                      "flex cursor-pointer items-start gap-4 rounded-sm border-[1.5px] px-4 py-5 select-none max-sm:flex-col max-sm:border-transparent max-sm:bg-wash",
                      idx !== Math.min(activeStep, stepCount - 1) && "max-sm:hidden",
                      isActive ? "animate-step-in border-line bg-wash" : "border-transparent bg-transparent",
                      isDimmed && "opacity-60"
                    )}
                  >
                    <span
                      className={cn(
                        "nums flex h-11 w-11 shrink-0 items-center justify-center rounded-sm border-[1.5px] font-heading text-xl font-semibold",
                        isDimmed || isActive ? "border-green bg-green text-white" : "border-line bg-paper text-ink"
                      )}
                    >
                      {isDimmed ? <Check className="h-5 w-5 stroke-[3]" /> : idx + 1}
                    </span>
                    <div className="min-w-0 max-w-[65ch] flex-1 space-y-4 pt-1.5 max-sm:w-full max-sm:pt-0">
                      <p
                        className={cn(
                          "text-[1.5rem] leading-relaxed",
                          isDimmed ? "text-ink-2 line-through" : "text-ink"
                        )}
                      >
                        {step}
                      </p>
                      <Pridame items={stepIngredients(idx)} large muted={isDimmed} />
                      {durations.length > 0 && (
                        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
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
                              large
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>

            {recipeTimers.length > 0 && (
              <p className="text-base text-ink-2">
                Nechte appku otevřenou, jinak se ozve až po návratu.
              </p>
            )}

            {notes.length > 0 && (
              <NoteList recipeId={recipe.id} initialNotes={notes} canManage={canManageNotes} />
            )}
          </div>
        </main>


        {/* Lišta pro jednu ruku: minutky + Předchozí krok / Další krok (2 : 1) */}
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-paper px-safe-4 pt-2 lg:static lg:shrink-0 pb-[calc(0.75rem+var(--safe-bottom))] sm:px-safe-8">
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
                className="flex-1 gap-1 px-2 sm:px-3 max-sm:h-auto max-sm:min-h-12 max-sm:min-w-0 max-sm:flex-auto max-sm:whitespace-normal max-sm:py-2 max-sm:leading-tight"
              >
                <ChevronLeft className="hidden sm:block" />
                <span>Předchozí krok</span>
              </Button>
              {isLastStep ? (
                <Button type="button" onClick={finishCooking} className="flex-[1.4] gap-1 px-2 sm:flex-[2] sm:px-5 max-sm:h-auto max-sm:min-h-12 max-sm:min-w-0 max-sm:flex-auto max-sm:whitespace-normal max-sm:py-2 max-sm:leading-tight">
                  <Check className="hidden sm:block" />
                  <span>Hotovo</span>
                </Button>
              ) : (
                <Button type="button" onClick={goToNextStep} className="flex-[1.4] gap-1 px-2 sm:flex-[2] sm:px-5 max-sm:h-auto max-sm:min-h-12 max-sm:min-w-0 max-sm:flex-auto max-sm:whitespace-normal max-sm:py-2 max-sm:leading-tight">
                  <span>Další krok</span>
                  <ChevronRight className="hidden sm:block" />
                </Button>
              )}
            </div>
          </div>
        </div>
        {toastView}
      </div>
    );
  }


  // ==========================================
  // NORMAL RECIPE DETAIL VIEW
  // ==========================================
  // Fakta pod názvem (vzorek appky): Doba · Vařeno. Porce jsou přímo u Surovin.
  const prepText = formatPrepMinutes(recipe.prep_minutes ?? null);
  const facts: RecipeFact[] = [];
  if (prepText) facts.push({ label: "Doba", value: prepText });
  facts.push({ label: "Vařeno", value: cookedFact(cooking) });
  // Dnes už zapsáno: jen otevřít postup (text z appky), jinak zapsat a otevřít.
  const startCookingLabel = cookBusy ? "Ukládám…" : todayDecisionId ? "Otevřít postup" : "Začít vařit";
  // Zbytek dřívějšího meta řádku zůstává jako tichý řádek pod fakty.
  const metaParts: string[] = [];
  if (ownerName && !canDelete) metaParts.push(`Autorka: ${ownerName}`);
  metaParts.push(`${instructionSteps.length} ${pluralizeSteps(instructionSteps.length)}`);
  metaParts.push(groupName ?? (recipe.visibility === "private" ? "Soukromý" : "Skupina"));
  const note = cookingNote(cooking);
  if (note) metaParts.push(note);
  const tagText = tagKeys(recipe.tags).map(tagLabel).join(" · ");
  const showPhotoPlaceholder = Boolean(recipe.photo_placeholder) && !selectedVariation?.photo_key;
  const extraPhotos = photos.slice(1);
  const showCopy = isLoggedIn && !isOwner && (canCopy || Boolean(myCopyId));
  const showShare = Boolean(share) || canShare;

  const editAction = canEdit && (
    <ActionRowLink href={`/recepty/${recipe.id}/upravit`}>
      <Pencil />
      <span>Upravit recept</span>
    </ActionRowLink>
  );
  const recipeActions = (
    <>
      <ShoppingListButton
        recipeId={recipe.id}
        title={selectedVariation ? `${recipe.title} (${selectedVariation.name})` : recipe.title}
        ingredients={composedIngredients}
        baseServings={baseServings}
        servings={servings}
      />
      {showShare && <ShareRecipeButton recipeId={recipe.id} initialShare={share} canShare={canShare} />}
      <ActionRow onClick={printRecipe}>
        <Printer />
        <span>Vytisknout</span>
      </ActionRow>
    </>
  );

  // Otevřený detail mohl mezitím ztratit přístup. Tiskový list hosta vznikne až po nové kontrole.
  async function printRecipe() {
    if (viaCollectionOnly) {
      const res = await fetch(`/api/recipes/${recipe.id}`, { cache: "no-store" }).catch(() => null);
      if (!res?.ok) {
        if (res?.status === 404) router.refresh();
        else showToast("Přístup se nepodařilo ověřit. Zkuste to znovu.");
        return;
      }
      flushSync(() => setPrintReady(true));
      window.addEventListener("afterprint", () => setPrintReady(false), { once: true });
    }
    window.print();
  }

  return (
    <>
    <div className="print-hide flex min-h-screen flex-col bg-paper">
      <Navbar showAddButton={false} user={user} phone="none" />
      <TopBar
        title={recipe.title}
        left={
          <Link href="/recepty" className={topBarButtonClassName}>
            <ChevronLeft className="h-6 w-6" aria-hidden="true" />
            Recepty
          </Link>
        }
        right={
          <button type="button" onClick={handleToggleFavorite} aria-pressed={isFavorite} className={topBarButtonClassName}>
            <Heart
              className={cn("h-5 w-5", isFavorite ? "fill-heart text-heart" : "text-green", isPopping && "animate-heart-pop")}
              aria-hidden="true"
            />
            {isFavorite ? "Oblíbený" : "Oblíbit"}
          </button>
        }
      />

      <main className="mx-auto w-full max-w-[1200px] flex-1 space-y-10 px-5 py-6 pb-32 lg:px-10 lg:py-10 lg:pb-16 max-sm:flex max-sm:flex-col max-sm:gap-5 max-sm:space-y-0 max-sm:px-4 max-sm:pt-0">
        {/* Zpět a (desktop) oblíbené */}
        <div className="flex items-center justify-between gap-4 max-sm:hidden">
          <Link
            href="/recepty"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-base font-semibold text-ink-2 transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>Zpět na přehled</span>
          </Link>

          <div className="hidden items-center lg:flex">
            <Button
              type="button"
              variant="ghost"
              onClick={handleToggleFavorite}
              aria-label={isFavorite ? "Odebrat z oblíbených" : "Přidat do oblíbených"}
              className="gap-2 text-ink-2 hover:text-heart"
            >
              <Heart
                className={cn(
                  "h-5 w-5 transition-colors",
                  isFavorite ? "fill-heart text-heart" : "text-ink-2",
                  isPopping && "animate-heart-pop"
                )}
              />
              <span>{isFavorite ? "Oblíbený" : "Do oblíbených"}</span>
            </Button>
          </div>
        </div>

        {/* Hero: fotka (nebo hrnec) + název, fakta, popis, štítky */}
        <div className="grid grid-cols-1 gap-6 pb-2 lg:grid-cols-2 lg:items-start lg:gap-12">
          <div className="order-2 flex flex-col gap-4 lg:order-1">
            <div className="space-y-3">
              {adminPrivateLabel && (
                <p>
                  <span
                    className="inline-flex items-center gap-1.5 rounded-sm border-[1.5px] border-line bg-wash px-2.5 py-1 text-sm font-semibold text-ink-2"
                    title="Cizí soukromý recept. Vidíte ho jen jako správce aplikace."
                  >
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    Soukromé
                  </span>
                </p>
              )}
              <h1 className="font-heading text-[2rem] sm:text-[30px] font-semibold leading-[1.1] tracking-[-0.01em] text-ink break-words [overflow-wrap:anywhere] lg:text-[42px]">
                {recipe.title}
              </h1>
              <RecipeFacts items={facts} />
              <p className="text-base text-ink-3">
                <span className="max-sm:hidden">{metaParts.join(" · ")}</span>
                {/* telefon: počet kroků je vidět na kartě Postup */}
                <span className="sm:hidden">
                  {[...metaParts.filter((m) => !m.startsWith(`${instructionSteps.length} `)), tagText].filter(Boolean).join(" · ")}
                </span>
              </p>
              {copiedFrom && (
                <p className="text-base text-ink-3 break-words [overflow-wrap:anywhere]">
                  Podle receptu{" "}
                  {copiedFrom.id !== null ? (
                    <Link
                      href={`/recepty/${copiedFrom.id}`}
                      className="font-semibold text-ink-2 underline decoration-line underline-offset-4 hover:text-ink hover:decoration-green"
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
                <p className="text-base text-ink-3 break-words [overflow-wrap:anywhere]">
                  Upravují také: {editors.map((e) => e.displayUsername || e.username).filter(Boolean).join(", ")}
                </p>
              )}
            </div>

            {recipe.description && (
              <p className="max-w-[65ch] break-words text-[1.0625rem] leading-relaxed text-ink-2 [overflow-wrap:anywhere] sm:text-lg">
                {recipe.description}
              </p>
            )}

            {tagText && <p className="text-base text-ink-2 max-sm:hidden">{tagText}</p>}

            <div className={cn("flex-wrap items-start gap-2 pt-1", todayDecisionId ? "flex" : "hidden lg:flex")}>
              <Button type="button" onClick={() => void handleStartCooking()} disabled={cookBusy} className="hidden gap-2 lg:inline-flex">
                <ChefHat className="stroke-[2.25]" />
                <span>{startCookingLabel}</span>
              </Button>
              <CookTodayButton todayDecisionId={todayDecisionId} />
            </div>
            {desktopActions && (
              <div
                role="group"
                aria-label="Akce s receptem"
                className="flex flex-wrap gap-x-3 [&>a]:w-auto [&>button]:w-auto [&>:is(a,button)]:min-h-11 [&>:is(a,button)]:gap-1.5 [&>:is(a,button)]:px-1 [&>:is(a,button)]:py-1 [&>:is(a,button)]:text-ink-2 [&>:is(a,button)]:hover:underline"
              >
                {editAction}
                {recipeActions}
              </div>
            )}
          </div>

          <div className="order-1 lg:order-2 max-sm:-mx-4 max-sm:[&_.rounded-sm]:rounded-none max-sm:[&_.aspect-4\/3]:aspect-[3/2]">
            {showPhotoPlaceholder ? (
              <PhotoPlaceholder className="aspect-[16/7] w-full rounded-sm lg:aspect-4/3" iconClassName="h-12 w-12 lg:h-16 lg:w-16" />
            ) : extraPhotos.length > 0 ? (
              <PhotoGallery
                key={photoUrl}
                alt={recipe.title}
                photos={[
                  {
                    src: photoUrl,
                    caption: selectedVariation?.photo_key ? null : <PhotoCredit source={recipe.photo_source} credit={recipe.photo_credit} />,
                  },
                  ...extraPhotos.map((f) => ({
                    src: getPhotoUrl(f.photo_key),
                    caption: <PhotoCredit source={f.photo_source} credit={f.photo_credit} />,
                  })),
                ]}
              />
            ) : (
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
            )}
            {!showPhotoPlaceholder && extraPhotos.length === 0 && !selectedVariation?.photo_key && (
              <PhotoCredit source={recipe.photo_source} credit={recipe.photo_credit} />
            )}
            {selectedVariation && (
              <p className="mt-2 text-sm text-ink-3">
                {selectedVariation.photo_key
                  ? `Fotka: ${selectedVariation.name}`
                  : `${selectedVariation.name} · základní fotka`}
              </p>
            )}
          </div>
        </div>

        {/* Telefon: bez variací je „Přidat variaci“ až na konci, ať je nahoře recept. */}
        {(variations.length > 0 || canEdit) && (
          <div className={cn(variations.length === 0 && "max-sm:order-last")}>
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
          </div>
        )}

        <Segmented
          label="Co ukázat"
          className="sm:hidden"
          value={cast}
          onChange={setCast}
          options={[
            { value: "suroviny", label: "Suroviny" },
            { value: "postup", label: "Postup" },
          ]}
        />

        {/* Suroviny (s porcemi) a postup + akce + lístečky */}
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12 max-sm:!mt-0 max-sm:gap-5">
          <div className={cn("rounded-sm border border-rule bg-wash p-5 max-sm:px-3 lg:sticky lg:top-24 lg:col-span-5 lg:p-7 xl:col-span-4", cast !== "suroviny" && "max-sm:hidden")}>
            <IngredientsList
              key={`detail-${variationKey}-${ingredientsResetSignal}`}
              recipeId={recipe.id}
              storageKey={`recepty_cooking_${recipe.id}_${variationKey}_checked`}
              ingredients={displayIngredients}
              servingsControl={servingsControl}
            />
          </div>

          <div className="space-y-10 lg:col-span-7 xl:col-span-8 max-sm:space-y-6">
            <section className={cn("space-y-5", cast !== "postup" && "max-sm:hidden")} aria-labelledby="postup-nadpis">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="postup-nadpis" className="font-heading text-[22px] font-semibold text-ink lg:text-[24px]">
                  {selectedVariation?.instructions_override ? "Postup podle variace" : "Postup"}
                </h2>
                <button
                  type="button"
                  onClick={resetEverything}
                  className="min-h-[44px] cursor-pointer px-1 text-base font-semibold text-ink-2 hover:text-ink hover:underline underline-offset-4"
                >
                  Začít znovu
                </button>
              </div>

              {/* cesta k úpravě hned u postupu; na mobilu je „Upravit recept“ až pod kroky */}
              {canEdit && !selectedVariation?.instructions_override && (
                <Link
                  href={`/recepty/${recipe.id}/upravit#postup`}
                  className={`${buttonVariants({ variant: "outline" })} min-h-[48px] w-full whitespace-normal py-2 sm:w-auto lg:hidden`}
                >
                  <Pencil className="h-5 w-5" aria-hidden />
                  Upravit kroky a jejich suroviny
                </Link>
              )}

              {/* F5: množství v textu kroků se nepřepočítává */}
              {servings !== baseServings && (
                <p className="text-base text-ink-2">
                  Množství v postupu platí pro {baseServings} {servingsAccusative(baseServings)}.
                </p>
              )}

              {/* Kroky: číslo ve čtverečku a linka mezi kroky (vzorek appky; vzor Crouton) */}
              <ol>
                {instructionSteps.map((step, idx) => {
                  const isDone = detailStepsDone.has(idx);
                  const isLast = idx === instructionSteps.length - 1;
                  const durations = findDurations(step);
                  return (
                    <li key={idx}>
                      <div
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
                        className="group flex w-full cursor-pointer gap-4 rounded-sm text-left select-none"
                      >
                        <div className="flex shrink-0 flex-col items-center">
                          <span
                            className={cn(
                              "nums flex h-10 w-10 shrink-0 items-center justify-center rounded-sm border-[1.5px] font-heading text-lg font-semibold transition-colors",
                              isDone ? "border-green bg-green text-white" : "border-line bg-paper text-ink group-hover:bg-wash"
                            )}
                          >
                            {isDone ? <Check className="h-5 w-5 stroke-[3]" /> : idx + 1}
                          </span>
                          {!isLast && <span className="my-1.5 w-[1.5px] flex-1 bg-rule-strong" aria-hidden="true" />}
                        </div>
                        <div className={cn("max-w-[65ch] flex-1 space-y-3 pt-1.5", isLast ? "pb-2" : "pb-7")}>
                          <p
                            className={cn(
                              "text-[1.0625rem] leading-relaxed lg:text-lg",
                              isDone ? "text-ink-3 line-through" : "text-ink"
                            )}
                          >
                            {step}
                          </p>
                          <Pridame items={stepIngredients(idx)} muted={isDone} />
                          {durations.length > 0 && (
                            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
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
                    </li>
                  );
                })}
              </ol>
              <p className="text-sm text-ink-3">
                Klepnutím na krok si ho odškrtnete. Hodí se i při vaření bez režimu vaření.
              </p>
            </section>

            {/* Vedlejší akce jako seznam řádků ve skupinách (vzorek appky; vzor Starling). Smazat zvlášť. */}
            <section className="max-w-[560px] space-y-3" aria-label="Další akce s receptem">
              {/* Oblíbené jen jako srdce ve spodní liště (mobil) a nahoře (desktop), Adam 19. 12. */}
              {(!desktopActions || showCopy) && (
                <ActionList label="Recept">
                  {!desktopActions && recipeActions}
                  {showCopy && <CopyRecipeButton recipeId={recipe.id} recipeTitle={recipe.title} myCopyId={myCopyId} />}
                </ActionList>
              )}

              {canEdit && (!desktopActions || canManageEditors) && (
                <ActionList label="Úpravy">
                  {!desktopActions && editAction}
                  {canManageEditors && (
                    <RecipeEditorsButton recipeId={recipe.id} ownerId={recipe.user_id ?? null} initialEditors={editors} />
                  )}
                </ActionList>
              )}

              {canDelete && (
                <ActionList label="Odstranění">
                  <DeleteRecipeButton recipeId={recipe.id} recipeTitle={recipe.title} />
                </ActionList>
              )}
            </section>

            {/* Lístečky: čitelné pro všechny, kdo recept vidí; spravuje jen autor/admin */}
            {(canManageNotes || notes.length > 0) && (
              <NoteList recipeId={recipe.id} initialNotes={notes} canManage={canManageNotes} />
            )}
          </div>
        </div>
      </main>

      {/* Pruh běžících minutek nad spodní lištou (mobil i desktop) */}
      {recipeTimers.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(61px+max(1rem,var(--safe-bottom)))] z-30 border-t border-rule bg-paper px-safe-3 py-2 lg:bottom-0 lg:px-safe-10 lg:py-3">
          <TimerBar recipeId={recipe.id} className="mx-auto max-w-[1200px]" />
        </div>
      )}

      {/* Spodní lišta na mobilu: Začít vařit + oblíbené (ikona s textem) */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2.5 border-t border-rule bg-paper px-safe-3 pt-3 pb-safe lg:hidden">
        <Button type="button" onClick={() => void handleStartCooking()} disabled={cookBusy} className="flex-1 gap-2">
          <ChefHat className="stroke-[2.25]" />
          <span>{startCookingLabel}</span>
        </Button>

        <button
          type="button"
          onClick={handleToggleFavorite}
          aria-pressed={isFavorite}
          className="flex h-12 min-w-[76px] cursor-pointer flex-col max-sm:hidden items-center justify-center gap-0.5 rounded-sm border-[1.5px] border-line bg-paper px-2 text-[13px] font-semibold leading-none text-ink-2"
        >
          <Heart
            className={cn(
              "h-5 w-5 transition-colors",
              isFavorite ? "fill-heart text-heart" : "text-ink-2",
              isPopping && "animate-heart-pop"
            )}
          />
          <span>{isFavorite ? "Oblíbený" : "Oblíbit"}</span>
        </button>
      </div>
      {toastView}
    </div>
    {(!viaCollectionOnly || printReady) && <RecipePrintSheet
      title={selectedVariation ? `${recipe.title} (${selectedVariation.name})` : recipe.title}
      servings={servings}
      prepMinutes={recipe.prep_minutes ?? null}
      ingredients={displayIngredients}
      steps={instructionSteps}
      stepNotes={stepIngredientIdx.map((idx) => vypisSurovin(displayIngredients, idx))}
      photoUrl={recipe.photo_placeholder ? null : getPhotoUrl(selectedVariation?.photo_key || recipe.photo_key, { thumb: true })}
      shareUrl={share?.url ?? null}
      qrSvg={share?.qr_svg ?? null}
      siteHost={siteHost}
    />}
    </>
  );
}

// Minutka u kroku jako ohraničený řádek (vzorek appky; vzor HelloFresh): ikona, „Spustit minutku“
// a pod tím čas. Když pro krok už minutka běží, ukazuje zbývající čas.
// stopPropagation, ať klik na minutku nezaklikne i celý krok jako hotový.
function StepTimerButton({
  recipeId,
  sourceKey,
  label,
  seconds,
  timer,
  large = false,
}: {
  recipeId: number;
  sourceKey: string;
  label: string;
  seconds: number;
  timer?: TimerRecord;
  large?: boolean;
}) {
  const running = Boolean(timer && !timer.doneAck);
  const rowClass = cn(
    "flex w-full min-h-[60px] items-center gap-3.5 rounded-sm border-[1.5px] px-4 py-2.5 text-left transition-colors sm:w-auto sm:min-w-[260px]",
    running ? "border-green bg-wash" : "border-line bg-paper hover:bg-wash cursor-pointer",
    large && "min-h-[68px]"
  );

  if (running && timer) {
    const remaining = getRemainingMs(timer);
    return (
      <button type="button" onClick={(e) => e.stopPropagation()} className={rowClass}>
        <Timer className="h-6 w-6 shrink-0 text-green" />
        <span className="flex flex-col">
          <span className={cn("font-semibold text-ink", large ? "text-lg" : "text-base")}>Minutka běží</span>
          <span className="nums text-base text-ink-2">zbývá {formatRemaining(remaining)}</span>
        </span>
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
      className={rowClass}
    >
      <Timer className="h-6 w-6 shrink-0 text-ink" />
      <span className="flex flex-col">
        <span className={cn("font-semibold text-ink", large ? "text-lg" : "text-base")}>Spustit minutku</span>
        <span className="nums text-base text-ink-2">{formatDurationLabel(seconds)}</span>
      </span>
    </button>
  );
}

function formatDurationLabel(seconds: number): string {
  const total = Math.round(seconds / 60);
  if (seconds < 60) return `${seconds} s`;
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  const h = hours === 1 ? "1 hodina" : hours >= 2 && hours <= 4 ? `${hours} hodiny` : `${hours} hodin`;
  const m = minutes === 1 ? "1 minuta" : minutes >= 2 && minutes <= 4 ? `${minutes} minuty` : `${minutes} minut`;
  if (hours === 0) return m;
  if (minutes === 0) return h;
  return `${h} ${m}`;
}
