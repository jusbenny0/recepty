"use client";

import React, { useState } from "react";
import { ChevronUp, ChevronDown, Trash2, Edit2, Check, X, Loader2, Lightbulb } from "lucide-react";
import { PastelColor, PASTEL_COLORS } from "@/db/schema";
import { cn } from "@/lib/utils";

/**
 * Lístečky jsou jediné místo "papíru" v appce (docs/DESIGN.md). Pět volitelných
 * barev ze schématu se vizuálně mapuje na tři tlumené odstíny papíru a pásky,
 * žádná pastelová duha.
 */
export const PASTEL_COLOR_CONFIG: Record<
  PastelColor,
  { bg: string; tape: string; swatch: string; name: string }
> = {
  yellow: { bg: "bg-note", tape: "bg-note-tape", swatch: "bg-note", name: "Žlutá" },
  orange: { bg: "bg-note", tape: "bg-note-tape", swatch: "bg-[#f3e4c2]", name: "Oranžová" },
  green: { bg: "bg-wash", tape: "bg-green/35", swatch: "bg-wash", name: "Zelená" },
  blue: { bg: "bg-wash", tape: "bg-green/35", swatch: "bg-[#e6ecdf]", name: "Modrá" },
  pink: { bg: "bg-[#f3ece3]", tape: "bg-heart/30", swatch: "bg-[#f3ece3]", name: "Růžová" },
};

interface StickyNoteProps {
  note: {
    id: number;
    recipe_id: number;
    color: string;
    text: string;
    sort_order: number;
  };
  isFirst: boolean;
  isLast: boolean;
  onMoveUp: () => Promise<void>;
  onMoveDown: () => Promise<void>;
  onEdit: (text: string, color: PastelColor) => Promise<void>;
  onDelete: () => Promise<void>;
  /** Jen pro čtení — skryje ovládání (přesun/úprava/mazání) uživatelům, kteří nejsou autorem receptu. */
  readOnly?: boolean;
}

export function StickyNote({
  note,
  isFirst,
  isLast,
  onMoveUp,
  onMoveDown,
  onEdit,
  onDelete,
  readOnly = false,
}: StickyNoteProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(note.text);
  const [editColor, setEditColor] = useState<PastelColor>(
    (PASTEL_COLORS.includes(note.color as PastelColor)
      ? note.color
      : "yellow") as PastelColor
  );
  const [loadingAction, setLoadingAction] = useState<string | null>(null);

  const currentColor = (
    PASTEL_COLORS.includes(note.color as PastelColor) ? note.color : "yellow"
  ) as PastelColor;

  const handleSave = async () => {
    if (!editText.trim()) return;
    setLoadingAction("save");
    try {
      await onEdit(editText.trim(), editColor);
      setIsEditing(false);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingAction(null);
    }
  };

  const handleMoveUp = async () => {
    if (isFirst || loadingAction) return;
    setLoadingAction("move");
    try {
      await onMoveUp();
    } finally {
      setLoadingAction(null);
    }
  };

  const handleMoveDown = async () => {
    if (isLast || loadingAction) return;
    setLoadingAction("move");
    try {
      await onMoveDown();
    } finally {
      setLoadingAction(null);
    }
  };

  const handleDelete = async () => {
    if (loadingAction) return;
    if (confirm("Opravdu chcete smazat tento lísteček?")) {
      setLoadingAction("delete");
      try {
        await onDelete();
      } finally {
        setLoadingAction(null);
      }
    }
  };

  return (
    <div className="relative rounded-sm border border-rule-strong bg-paper p-5 sm:p-6">

      {isEditing ? (
        <div className="space-y-4">
          {/* Text input */}
          <textarea
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            className="w-full rounded-sm border-[1.5px] border-line bg-paper p-3.5 text-base text-ink focus:outline-none focus:ring-2 focus:ring-leaf"
            rows={3}
            autoFocus
          />

          {/* Edit Actions */}
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => {
                setIsEditing(false);
                setEditText(note.text);
                setEditColor(currentColor);
              }}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-sm px-4 text-base font-semibold text-ink-2 hover:bg-paper/60"
            >
              <X className="h-4 w-4" />
              <span>Zrušit</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={loadingAction === "save"}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-sm bg-green px-5 text-base font-semibold text-white hover:bg-green-hover"
            >
              {loadingAction === "save" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              <span>Uložit</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {/* Note Text */}
          <div className="flex items-start gap-2.5 pr-2">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-green" />
            <div className="break-words text-base leading-relaxed whitespace-pre-wrap text-ink sm:text-[17px]">
              {note.text}
            </div>
          </div>

          {/* Bottom Bar: Action Buttons (skryté v režimu jen pro čtení) */}
          {!readOnly && (
            <div className="mt-1 flex flex-wrap items-center justify-between border-t border-ink/10 pt-3">
              {/* Reorder Buttons (Arrows) */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleMoveUp}
                  disabled={isFirst || loadingAction !== null}
                  className={cn(
                    "flex h-11 w-11 cursor-pointer items-center justify-center rounded-sm text-ink hover:bg-ink/5",
                    isFirst && "pointer-events-none opacity-25"
                  )}
                  title="Posunout nahoru"
                  aria-label="Posunout nahoru"
                >
                  <ChevronUp className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={handleMoveDown}
                  disabled={isLast || loadingAction !== null}
                  className={cn(
                    "flex h-11 w-11 cursor-pointer items-center justify-center rounded-sm text-ink hover:bg-ink/5",
                    isLast && "pointer-events-none opacity-25"
                  )}
                  title="Posunout dolů"
                  aria-label="Posunout dolů"
                >
                  <ChevronDown className="h-5 w-5" />
                </button>
              </div>

              {/* Edit & Delete Buttons (44px touch targets) */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  disabled={loadingAction !== null}
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-sm text-ink hover:bg-ink/5"
                  title="Upravit lísteček"
                  aria-label="Upravit lísteček"
                >
                  <Edit2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={loadingAction !== null}
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-sm text-danger hover:bg-danger-wash"
                  title="Smazat lísteček"
                  aria-label="Smazat lísteček"
                >
                  {loadingAction === "delete" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
