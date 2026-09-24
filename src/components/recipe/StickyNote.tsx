"use client";

import React, { useState } from "react";
import { ChevronUp, ChevronDown, Trash2, Edit2, Check, X, Loader2 } from "lucide-react";
import { PastelColor, PASTEL_COLORS } from "@/db/schema";
import { cn } from "@/lib/utils";

export const PASTEL_COLOR_CONFIG: Record<
  PastelColor,
  { bg: string; border: string; text: string; swatch: string; stripe: string; name: string }
> = {
  yellow: {
    bg: "bg-[#fef9c3]",
    border: "border-[#fde047]/60",
    text: "text-[#0f3653]",
    swatch: "bg-[#fef08a]",
    stripe: "bg-[#f59e0b]",
    name: "Žlutá",
  },
  green: {
    bg: "bg-[#dcfce7]",
    border: "border-[#86efac]/60",
    text: "text-[#0f3653]",
    swatch: "bg-[#bbf7d0]",
    stripe: "bg-[#16a34a]",
    name: "Zelená",
  },
  blue: {
    bg: "bg-[#e0f2fe]",
    border: "border-[#7dd3fc]/60",
    text: "text-[#0f3653]",
    swatch: "bg-[#bae6fd]",
    stripe: "bg-[#0284c7]",
    name: "Modrá",
  },
  pink: {
    bg: "bg-[#fce7f3]",
    border: "border-[#f472b6]/60",
    text: "text-[#0f3653]",
    swatch: "bg-[#fbcfe8]",
    stripe: "bg-[#f43f5e]",
    name: "Růžová",
  },
  orange: {
    bg: "bg-[#ffedd5]",
    border: "border-[#fdba74]/60",
    text: "text-[#0f3653]",
    swatch: "bg-[#fed7aa]",
    stripe: "bg-[#f97316]",
    name: "Oranžová",
  },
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

  const colorConfig = PASTEL_COLOR_CONFIG[currentColor] || PASTEL_COLOR_CONFIG.yellow;
  const rotationClass = note.id % 2 === 0 ? "-rotate-[0.75deg]" : "rotate-[0.75deg]";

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
    <div
      className={cn(
        "relative rounded-2xl border p-5 sm:p-6 shadow-xs overflow-hidden transition-all duration-200",
        colorConfig.bg,
        colorConfig.border,
        colorConfig.text,
        rotationClass,
        "hover:rotate-0 hover:shadow-md"
      )}
    >
      {/* 3px Washi tape accent strip */}
      <div
        className={cn("absolute top-0 left-0 right-0 h-[3px] rounded-t-2xl", colorConfig.stripe)}
        aria-hidden="true"
      />

      {isEditing ? (
        <div className="space-y-4 pt-1">
          {/* Color Selector */}
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-slate-700">Barva lístečku:</span>
            <div className="flex flex-wrap items-center gap-1">
              {PASTEL_COLORS.map((c) => {
                const config = PASTEL_COLOR_CONFIG[c];
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setEditColor(c)}
                    title={config.name}
                    aria-label={`Barva: ${config.name}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full cursor-pointer transition-transform active:scale-[0.98]"
                  >
                    <span
                      className={cn(
                        "h-9 w-9 rounded-full border border-black/10 flex items-center justify-center transition-all",
                        config.swatch,
                        editColor === c ? "ring-2 ring-[#0f3653] scale-110 shadow-xs" : ""
                      )}
                    >
                      {editColor === c && <Check className="h-4 w-4 text-[#0f3653]" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Text input */}
          <textarea
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            className="w-full rounded-2xl border border-black/15 bg-white/80 p-3.5 font-handwriting text-xl text-[#0f3653] focus:outline-none focus:ring-2 focus:ring-[#16a34a] focus:bg-white shadow-xs"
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-black/10 bg-white/70 px-4 py-2 text-xs font-semibold hover:bg-white active:scale-[0.98] min-h-[44px] justify-center cursor-pointer shadow-xs transition-transform"
            >
              <X className="h-4 w-4" />
              <span>Zrušit</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={loadingAction === "save"}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#4ade80] px-5 py-2 text-xs font-bold text-[#0f3653] hover:bg-[#3ec473] active:scale-[0.98] min-h-[44px] justify-center shadow-xs cursor-pointer transition-transform"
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
        <div className="flex flex-col gap-3 pt-1">
          {/* Note Text */}
          <div className="font-handwriting text-xl sm:text-2xl leading-relaxed whitespace-pre-wrap break-words pr-2 text-[#0f3653]">
            {note.text}
          </div>

          {/* Bottom Bar: Action Buttons (skryté v režimu jen pro čtení) */}
          {!readOnly && (
          <div className="flex items-center justify-between border-t border-black/10 pt-3 mt-1">
            {/* Reorder Buttons (Arrows) */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleMoveUp}
                disabled={isFirst || loadingAction !== null}
                className={cn(
                  "flex h-11 w-11 items-center justify-center rounded-xl bg-black/5 hover:bg-black/10 active:scale-[0.98] transition-all text-[#0f3653] cursor-pointer",
                  isFirst && "opacity-25 pointer-events-none"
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
                  "flex h-11 w-11 items-center justify-center rounded-xl bg-black/5 hover:bg-black/10 active:scale-[0.98] transition-all text-[#0f3653] cursor-pointer",
                  isLast && "opacity-25 pointer-events-none"
                )}
                title="Posunout dolů"
                aria-label="Posunout dolů"
              >
                <ChevronDown className="h-5 w-5" />
              </button>
            </div>

            {/* Edit & Delete Buttons (44px touch targets) */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                disabled={loadingAction !== null}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-black/5 hover:bg-black/10 active:scale-[0.98] transition-all text-[#0f3653] cursor-pointer"
                title="Upravit lísteček"
                aria-label="Upravit lísteček"
              >
                <Edit2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={loadingAction !== null}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50/80 hover:bg-red-500 hover:text-white active:scale-[0.98] transition-all text-red-600 cursor-pointer border border-red-200/50"
                title="Smazat lísteček"
                aria-label="Smazat lísteček"
              >
                {loadingAction === "delete" ? (
                  <Loader2 className="h-4 w-4 animate-spin text-red-600" />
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
