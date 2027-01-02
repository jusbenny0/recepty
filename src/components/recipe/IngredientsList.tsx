"use client";

import React, { useCallback, useState } from "react";
import { Check } from "lucide-react";
import { Ingredient } from "@/db/schema";
import { cn } from "@/lib/utils";
import { jeNadpis, nazevNadpisu, pocetVeSkupine, surovinText } from "@/lib/ingredients";
import { handleIngredientCheckboxKeyDown, isNestedIngredientControl } from "@/lib/ingredient-checkbox";

interface IngredientsListProps {
  recipeId?: number;
  ingredients: Ingredient[];
  large?: boolean;
  storageKey?: string;
  /** Přepínač porcí přímo pod nadpisem Suroviny (vzorek appky; vzor Kitchen Stories). */
  servingsControl?: React.ReactNode;
}

export function IngredientsList({
  recipeId,
  ingredients,
  large = false,
  storageKey,
  servingsControl,
}: IngredientsListProps) {
  const persistenceKey = storageKey ?? (recipeId ? `recepty_cooking_${recipeId}_checked` : null);

  const persist = useCallback(
    (next: Set<number>) => {
      if (!persistenceKey) return;
      try {
        if (next.size === 0) {
          localStorage.removeItem(persistenceKey);
        } else {
          localStorage.setItem(persistenceKey, JSON.stringify(Array.from(next)));
        }
      } catch {
        // ignore (privátní režim / plný storage)
      }
    },
    [persistenceKey]
  );

  const [checkedIndices, setCheckedIndices] = useState<Set<number>>(() => {
    if (typeof window === "undefined" || !persistenceKey) return new Set();
    try {
      const stored = localStorage.getItem(persistenceKey);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          return new Set(parsed);
        }
      }
    } catch {
      // ignore
    }
    return new Set();
  });

  const toggleCheck = (index: number) => {
    setCheckedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      persist(next);
      return next;
    });
  };

  const resetChecked = () => {
    setCheckedIndices(new Set());
    persist(new Set());
  };

  const checkAll = () => {
    const next = new Set(ingredients.flatMap((ing, idx) => (jeNadpis(ing) ? [] : [idx])));
    setCheckedIndices(next);
    persist(next);
  };

  // nadpisy skupin (Těsto:, Krém:) se nezaškrtávají ani nepočítají; indexy zůstávají do celého seznamu
  const checkedCount = ingredients.filter((ing, idx) => !jeNadpis(ing) && checkedIndices.has(idx)).length;
  const total = ingredients.filter((ing) => !jeNadpis(ing)).length;
  const allChecked = total > 0 && checkedCount === total;
  const hasChecked = checkedCount > 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          className={cn(
            "font-heading font-semibold text-ink",
            large ? "text-[20px] sm:text-[22px]" : "text-[18px] sm:text-[20px]"
          )}
        >
          Suroviny
          {hasChecked && (
            <span className="nums ml-2 align-middle text-base font-semibold text-ink-3">
              {checkedCount}/{total}
            </span>
          )}
        </h3>
        <div className="flex items-center gap-3">
          {!allChecked && total > 0 && (
            <button
              type="button"
              onClick={checkAll}
              className="min-h-[44px] cursor-pointer px-1 text-base font-semibold text-green hover:underline underline-offset-4"
            >
              {large ? "Odškrtnout vše" : "Vše"}
            </button>
          )}
          {hasChecked && (
            <button
              type="button"
              onClick={resetChecked}
              className="min-h-[44px] cursor-pointer px-1 text-base font-semibold text-ink-2 hover:text-ink hover:underline underline-offset-4"
            >
              {large ? "Zrušit odškrtnutí" : "Zrušit"}
            </button>
          )}
        </div>
      </div>

      {servingsControl}

      <ul>
        {ingredients.map((ing, idx) => {
          if (jeNadpis(ing)) {
            return (
              <li
                key={idx}
                className={cn(
                  "flex items-baseline gap-3 border-b-2 border-ink pb-2",
                  idx === 0 ? "pt-1" : "pt-7"
                )}
              >
                <span className={cn("font-heading font-semibold text-ink", large ? "text-[22px]" : "text-[20px]")}>
                  {nazevNadpisu(ing)}
                </span>
                <span className="nums text-base text-ink-3">{surovinText(pocetVeSkupine(ingredients, idx))}</span>
              </li>
            );
          }
          const isChecked = checkedIndices.has(idx);
          const quantity = [ing.amount, ing.unit].filter(Boolean).join(" ");
          return (
            <li
              key={idx}
              onClick={(event) => {
                if (!isNestedIngredientControl(event.target, event.currentTarget)) toggleCheck(idx);
              }}
              onKeyDown={(event) => handleIngredientCheckboxKeyDown(event, () => toggleCheck(idx))}
              role="checkbox"
              aria-checked={isChecked}
              tabIndex={0}
              className={cn(
                "flex min-h-[44px] cursor-pointer select-none items-center gap-3.5 border-b border-rule py-3 last:border-0",
                large && "min-h-[56px] py-4"
              )}
            >
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border-[1.5px] transition-colors",
                  isChecked ? "border-green bg-green text-white" : "border-line bg-paper"
                )}
                aria-hidden="true"
              >
                {isChecked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
              </span>
              <span
                className={cn(
                  "nums w-[5.5rem] shrink-0 font-semibold max-sm:w-[min(5.5rem,30%)] max-sm:[overflow-wrap:anywhere]",
                  large ? "text-lg" : "text-base",
                  isChecked ? "text-ink-3" : "text-ink"
                )}
              >
                {quantity}
              </span>
              <span
                className={cn(
                  "min-w-0 flex-1 break-words",
                  large ? "text-lg sm:text-xl" : "text-base sm:text-[17px]",
                  isChecked ? "text-ink-3 line-through" : "text-ink"
                )}
              >
                {ing.name}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-ink-3">
        Kliknutím na surovinu si ji při vaření odškrtnete. Stav zůstává uložený.
      </p>
    </div>
  );
}
