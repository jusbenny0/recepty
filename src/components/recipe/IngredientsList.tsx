"use client";

import React, { useCallback, useState } from "react";
import { Check } from "lucide-react";
import { Ingredient } from "@/db/schema";
import { cn } from "@/lib/utils";

interface IngredientsListProps {
  recipeId?: number;
  ingredients: Ingredient[];
  large?: boolean;
  storageKey?: string;
}

export function IngredientsList({
  recipeId,
  ingredients,
  large = false,
  storageKey,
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
    const next = new Set(ingredients.map((_, idx) => idx));
    setCheckedIndices(next);
    persist(next);
  };

  const checkedCount = checkedIndices.size;
  const total = ingredients.length;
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
            <span className="nums ml-2 align-middle text-xs font-semibold text-ink-3">
              {checkedCount}/{total}
            </span>
          )}
        </h3>
        <div className="flex items-center gap-3">
          {!allChecked && total > 0 && (
            <button
              type="button"
              onClick={checkAll}
              className="min-h-[44px] cursor-pointer text-sm font-semibold text-green hover:underline underline-offset-4"
            >
              {large ? "Odškrtnout vše" : "Vše"}
            </button>
          )}
          {hasChecked && (
            <button
              type="button"
              onClick={resetChecked}
              className="min-h-[44px] cursor-pointer text-sm font-semibold text-ink-3 hover:text-ink hover:underline underline-offset-4"
            >
              {large ? "Zrušit odškrtnutí" : "Zrušit"}
            </button>
          )}
        </div>
      </div>

      <ul>
        {ingredients.map((ing, idx) => {
          const isChecked = checkedIndices.has(idx);
          const quantity = [ing.amount, ing.unit].filter(Boolean).join(" ");
          return (
            <li
              key={idx}
              onClick={() => toggleCheck(idx)}
              role="checkbox"
              aria-checked={isChecked}
              className={cn(
                "flex min-h-[44px] cursor-pointer select-none items-center gap-3.5 border-b border-rule py-3 last:border-0",
                large && "min-h-[56px] py-4"
              )}
            >
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors",
                  isChecked ? "border-green bg-green text-white" : "border-rule-strong bg-paper"
                )}
                aria-hidden="true"
              >
                {isChecked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
              </span>
              <span
                className={cn(
                  "nums w-16 shrink-0 font-semibold",
                  large ? "text-base" : "text-sm",
                  isChecked ? "text-ink-3" : "text-ink"
                )}
              >
                {quantity}
              </span>
              <span
                className={cn(
                  "flex-1",
                  large ? "text-base sm:text-lg" : "text-sm sm:text-base",
                  isChecked ? "text-ink-3 line-through" : "text-ink"
                )}
              >
                {ing.name}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-ink-3">
        Kliknutím na surovinu si ji při vaření odškrtnete. Stav zůstává uložený.
      </p>
    </div>
  );
}
