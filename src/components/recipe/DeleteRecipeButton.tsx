"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, Loader2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionRow } from "@/components/ui/action-list";

interface DeleteRecipeButtonProps {
  recipeId: number;
  recipeTitle: string;
}

export function DeleteRecipeButton({
  recipeId,
  recipeTitle,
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
      <ActionRow onClick={() => setIsOpen(true)}>
        <Trash2 />
        <span>Smazat recept</span>
      </ActionRow>

      {/* Overlay mimo prvky s backdrop-blur/transform — fixed se musí vztahovat k viewportu */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="smazat-title"
            className="w-full max-w-md space-y-4 rounded-sm bg-paper p-6 sm:p-8"
          >
            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm bg-danger-wash text-danger">
                <AlertTriangle className="h-6 w-6" />
              </span>
              <div>
                <h3 id="smazat-title" className="font-heading text-lg font-semibold text-ink">
                  Smazat recept?
                </h3>
                <p className="text-base text-ink-2">Tato akce je nevratná.</p>
              </div>
            </div>

            <p className="text-base leading-relaxed text-ink-2 break-words [overflow-wrap:anywhere]">
              Opravdu chcete smazat recept{" "}
              <strong className="font-semibold text-ink break-words [overflow-wrap:anywhere]">
                „{recipeTitle}“
              </strong>
              ? Spolu s receptem budou smazány i všechny variace, poznámky a fotografie.
            </p>

            {error && <p className="text-base font-medium text-danger">{error}</p>}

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
