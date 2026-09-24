"use client";

import React, { useState } from "react";
import { Plus, StickyNote as StickyNoteIcon, Loader2, Check } from "lucide-react";
import { StickyNote, PASTEL_COLOR_CONFIG } from "@/components/recipe/StickyNote";
import { PastelColor, PASTEL_COLORS, StickyNote as StickyNoteType } from "@/db/schema";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface NoteListProps {
  recipeId: number;
  initialNotes: StickyNoteType[];
  /** false = uživatel není autor receptu → jen čtení (bez přidávání/úprav/mazání). */
  canManage?: boolean;
}

export function NoteList({ recipeId, initialNotes, canManage = true }: NoteListProps) {
  const [notes, setNotes] = useState<StickyNoteType[]>(initialNotes);
  const [isAdding, setIsAdding] = useState(false);
  const [newText, setNewText] = useState("");
  const [newColor, setNewColor] = useState<PastelColor>("yellow");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchNotes = async () => {
    try {
      const res = await fetch(`/api/recipes/${recipeId}/notes`);
      if (res.ok) {
        const data = await res.json();
        setNotes(data);
      }
    } catch (err) {
      console.error("Chyba při obnovení lístečků:", err);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newText.trim()) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await fetch(`/api/recipes/${recipeId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: newText.trim(),
          color: newColor,
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Nepodařilo se přidat lísteček");
      }

      setNewText("");
      setIsAdding(false);
      await fetchNotes();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Chyba při přidávání lístečku"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMove = async (noteId: number, action: "move_up" | "move_down") => {
    try {
      const res = await fetch(`/api/recipes/${recipeId}/notes/${noteId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });

      if (res.ok) {
        await fetchNotes();
      }
    } catch (err) {
      console.error("Chyba při změně pořadí:", err);
    }
  };

  const handleEdit = async (noteId: number, text: string, color: PastelColor) => {
    try {
      const res = await fetch(`/api/recipes/${recipeId}/notes/${noteId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, color }),
      });

      if (res.ok) {
        await fetchNotes();
      }
    } catch (err) {
      console.error("Chyba při úpravě lístečku:", err);
    }
  };

  const handleDelete = async (noteId: number) => {
    try {
      const res = await fetch(`/api/recipes/${recipeId}/notes/${noteId}`, {
        method: "DELETE",
      });

      if (res.ok) {
        setNotes((prev) => prev.filter((n) => n.id !== noteId));
      }
    } catch (err) {
      console.error("Chyba při mazání lístečku:", err);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <StickyNoteIcon className="h-5 w-5 text-amber-500 fill-amber-100" />
          <h2 className="font-heading text-xl font-bold text-[#0f3653]">
            Poznámky a tipy
          </h2>
          {notes.length > 0 && (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">
              {notes.length}
            </span>
          )}
        </div>

        {canManage && !isAdding && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsAdding(true)}
            className="font-semibold text-xs min-h-[36px]"
          >
            <Plus className="h-4 w-4" />
            <span>Přidat lísteček</span>
          </Button>
        )}
      </div>

      {/* Add New Note Box */}
      {isAdding && (
        <form
          onSubmit={handleAddNote}
          className="rounded-3xl border-2 border-dashed border-[#16a34a]/30 bg-[#f0fdf4]/50 p-5 sm:p-6 space-y-4 shadow-xs"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-sm font-bold text-[#0f3653]">
              Nový lísteček s variací
            </span>
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-semibold text-slate-600">Barva:</span>
              <div className="flex flex-wrap items-center gap-1">
                {PASTEL_COLORS.map((c) => {
                  const config = PASTEL_COLOR_CONFIG[c];
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewColor(c)}
                      title={config.name}
                      aria-label={`Barva: ${config.name}`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full cursor-pointer transition-transform active:scale-[0.98]"
                    >
                      <span
                        className={cn(
                          "h-8 w-8 rounded-full border border-black/10 flex items-center justify-center transition-all",
                          config.swatch,
                          newColor === c ? "ring-2 ring-[#0f3653] scale-110 shadow-xs" : ""
                        )}
                      >
                        {newColor === c && (
                          <Check className="h-3.5 w-3.5 text-[#0f3653]" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <textarea
            placeholder="Zapište svoji variaci, osvědčenou záměnu surovin nebo tip pro příště..."
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            rows={3}
            className="w-full rounded-2xl border border-slate-200 bg-white p-3.5 font-handwriting text-xl text-[#0f3653] placeholder:font-sans placeholder:text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#16a34a] shadow-xs"
            autoFocus
            required
          />

          {errorMessage && (
            <p className="text-xs text-red-600 font-medium">{errorMessage}</p>
          )}

          <div className="flex items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setIsAdding(false);
                setNewText("");
                setErrorMessage(null);
              }}
              disabled={isSubmitting}
            >
              Zrušit
            </Button>
            <Button
              type="submit"
              size="sm"
              className="font-bold shadow-xs"
              disabled={isSubmitting || !newText.trim()}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Přidávám...</span>
                </>
              ) : (
                <span>Přidat lísteček</span>
              )}
            </Button>
          </div>
        </form>
      )}

      {/* Notes List or Empty State */}
      {notes.length === 0 && !isAdding ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-8 text-center space-y-3 shadow-xs">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f0fdf4] text-[#16a34a] border border-[#16a34a]/20 mx-auto">
            <StickyNoteIcon className="h-6 w-6" />
          </span>
          <p className="text-sm font-medium text-slate-500 max-w-sm mx-auto">
            {canManage
              ? "Zatím k tomuto receptu nemáte žádné zapsané variace ani postřehy."
              : "Zatím k tomuto receptu nejsou žádné variace ani postřehy."}
          </p>
          {canManage && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsAdding(true)}
              className="font-semibold text-xs"
            >
              <Plus className="h-4 w-4" />
              <span>Napsat první lísteček</span>
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
          {notes.map((note, index) => (
            <StickyNote
              key={note.id}
              note={note}
              isFirst={index === 0}
              isLast={index === notes.length - 1}
              readOnly={!canManage}
              onMoveUp={() => handleMove(note.id, "move_up")}
              onMoveDown={() => handleMove(note.id, "move_down")}
              onEdit={(text, color) => handleEdit(note.id, text, color)}
              onDelete={() => handleDelete(note.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
