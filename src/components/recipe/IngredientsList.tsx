"use client";

import React, { useState } from "react";
import { Check, RotateCcw } from "lucide-react";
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

      if (persistenceKey) {
        try {
          localStorage.setItem(
            persistenceKey,
            JSON.stringify(Array.from(next))
          );
        } catch {
          // ignore
        }
      }

      return next;
    });
  };

  const resetChecked = () => {
    setCheckedIndices(new Set());
    if (persistenceKey) {
      try {
        localStorage.removeItem(persistenceKey);
      } catch {
        // ignore
      }
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className={cn("font-heading font-bold text-[#0f3653]", large ? "text-xl sm:text-2xl" : "text-lg")}>
          Suroviny
        </h3>
        {checkedIndices.size > 0 && (
          <button
            type="button"
            onClick={resetChecked}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803d] hover:text-emerald-900 cursor-pointer min-h-[44px] px-3 py-1.5 rounded-xl bg-[#f0fdf4] border border-[#15803d]/20 hover:bg-emerald-100 transition-colors active:scale-[0.98]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Zrušit odškrtnutí</span>
          </button>
        )}
      </div>

      <ul className="divide-y divide-slate-100 rounded-3xl border border-slate-200/70 bg-white shadow-[0_8px_30px_rgb(0,0,0,0.04)] overflow-hidden">
        {ingredients.map((ing, idx) => {
          const isChecked = checkedIndices.has(idx);
          return (
            <li
              key={idx}
              onClick={() => toggleCheck(idx)}
              className={cn(
                "flex items-center gap-3.5 px-4 sm:px-5 cursor-pointer transition-colors hover:bg-slate-50 select-none active:scale-[0.98]",
                large ? "py-4 min-h-[56px]" : "py-3.5 min-h-[48px]",
                isChecked ? "bg-slate-50/70 text-slate-400" : "text-[#0f3653]"
              )}
            >
              <div
                className={cn(
                  "shrink-0 items-center justify-center rounded-lg border flex transition-all",
                  large ? "h-6 w-6" : "h-5 w-5",
                  isChecked
                    ? "border-[#16a34a] bg-[#4ade80] text-[#0f3653]"
                    : "border-slate-300 bg-white"
                )}
              >
                {isChecked && (
                  <Check className={cn("stroke-[3]", large ? "h-4 w-4" : "h-3.5 w-3.5")} />
                )}
              </div>
              <div className={cn("flex-1", large ? "text-base sm:text-lg" : "text-sm sm:text-base")}>
                <span className={cn(isChecked && "line-through opacity-70")}>
                  {ing.amount && (
                    <span className="font-bold mr-1.5 text-[#0f3653]">{ing.amount}</span>
                  )}
                  {ing.unit && <span className="mr-1.5 font-medium">{ing.unit}</span>}
                  <span>{ing.name}</span>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-slate-400">
        Kliknutím na surovinu si ji při vaření odškrtnete. Stav zůstává uložený.
      </p>
    </div>
  );
}
