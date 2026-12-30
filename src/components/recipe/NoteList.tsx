"use client";

import React, { useState } from "react";
import { Plus, StickyNote as StickyNoteIcon, Loader2 } from "lucide-react";
import { StickyNote } from "@/components/recipe/StickyNote";
import { PastelColor, StickyNote as StickyNoteType } from "@/db/schema";
import { Button } from "@/components/ui/button";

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
  const newColor: PastelColor = "yellow";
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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <h2 className="font-heading text-[20px] font-semibold text-ink">Poznámky a tipy</h2>
          {notes.length > 0 && (
            <span className="nums text-base font-semibold text-ink-3">{notes.length}</span>
          )}
        </div>

        {canManage && !isAdding && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsAdding(true)}
            className="text-base font-semibold"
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
          className="space-y-4 rounded-sm bg-wash p-5 sm:p-6"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-base font-semibold text-ink">Nový lísteček</span>
          </div>

          <textarea
            placeholder="Zapište svoji variaci, osvědčenou záměnu surovin nebo tip pro příště..."
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            rows={3}
            className="w-full rounded-sm border-[1.5px] border-line bg-paper p-3.5 text-base text-ink placeholder:text-base placeholder:text-ink-3 focus:outline-none focus:ring-2 focus:ring-leaf"
            autoFocus
            required
          />

          {errorMessage && (
            <p className="text-base font-medium text-danger">{errorMessage}</p>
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
        <div className="space-y-3 rounded-sm bg-wash p-8 text-center">
          <span className="mx-auto flex h-11 w-11 items-center justify-center text-green">
            <StickyNoteIcon className="h-6 w-6" />
          </span>
          <p className="mx-auto max-w-sm text-base text-ink-3">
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
              className="text-base font-semibold"
            >
              <Plus className="h-4 w-4" />
              <span>Napsat první lísteček</span>
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 sm:grid-cols-2">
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
