"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, Loader2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

interface DeleteRecipeButtonProps {
  recipeId: number;
  recipeTitle: string;
  variant?: "desktop" | "mobile";
}

export function DeleteRecipeButton({
  recipeId,
  recipeTitle,
  variant = "desktop",
}: DeleteRecipeButtonProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDelete = async () => {
    setIsDeleting(true);
    setError(null);

    try {
      const res = await fetch(`/api/recipes/${recipeId}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Nepodařilo se smazat recept");
      }

      router.push("/recepty");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chyba při mazání receptu");
      setIsDeleting(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="destructiveOutline"
        onClick={() => setIsOpen(true)}
        className={variant === "mobile" ? "h-11 w-11 p-0 shrink-0 min-h-[44px]" : "min-h-[44px]"}
        title="Smazat recept"
        aria-label="Smazat recept"
      >
        <Trash2 className="h-4 w-4" />
        {variant === "desktop" && <span>Smazat</span>}
      </Button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xl space-y-4">
            <div className="flex items-center gap-3.5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                <AlertTriangle className="h-6 w-6" />
              </span>
              <div>
                <h3 className="font-heading text-lg font-bold text-[#0f3653]">
                  Smazat recept?
                </h3>
                <p className="text-xs text-slate-500">Tato akce je nevratná.</p>
              </div>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed break-words [overflow-wrap:anywhere]">
              Opravdu chcete smazat recept{" "}
              <strong className="text-[#0f3653] font-semibold break-words [overflow-wrap:anywhere]">
                „{recipeTitle}“
              </strong>
              ? Spolu s receptem budou smazány i všechny variace, poznámky a fotografie.
            </p>

            {error && (
              <p className="text-xs text-red-600 font-medium">{error}</p>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsOpen(false)}
                disabled={isDeleting}
              >
                Zrušit
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={handleDelete}
                disabled={isDeleting}
                className="font-bold"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Mažu...</span>
                  </>
                ) : (
                  <span>Smazat recept</span>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
