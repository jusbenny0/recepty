"use client";

/**
 * „Kdo smí upravovat“ v detailu receptu: vlastník (a admin) přidává a odebírá editory.
 * Editor smí recept upravovat, ne smazat, měnit viditelnost ani editory.
 */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, UserPlus, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionRow } from "@/components/ui/action-list";

export interface EditorInfo {
  id: string;
  name?: string | null;
  username: string | null;
  displayUsername: string | null;
}

interface UserOption {
  id: string;
  name?: string | null;
  username: string | null;
  displayUsername: string | null;
}

const nameOf = (u: { name?: string | null; username: string | null; displayUsername: string | null }) =>
  u.displayUsername || u.username || u.name || "Bez jména";

export function RecipeEditorsButton({
  recipeId,
  ownerId,
  initialEditors,
}: {
  recipeId: number;
  ownerId: string | null;
  initialEditors: EditorInfo[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editors, setEditors] = useState<EditorInfo[]>(initialEditors);
  const [users, setUsers] = useState<UserOption[] | null>(null);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || users !== null) return;
    let cancelled = false;
    fetch("/api/users")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error())))
      .then((body) => {
        if (!cancelled) setUsers(body.users ?? []);
      })
      .catch(() => {
        if (!cancelled) setError("Seznam účtů se nepodařilo načíst.");
      });
    return () => {
      cancelled = true;
    };
  }, [open, users]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const candidates = (users ?? []).filter((u) => u.id !== ownerId && !editors.some((e) => e.id === u.id));

  const change = async (method: "POST" | "DELETE", userId: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/recipes/${recipeId}/editors`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: userId }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error || "Změnu se nepodařilo uložit.");
      setEditors(body.editors ?? []);
      if (method === "POST") setSelected("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Změnu se nepodařilo uložit.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ActionRow onClick={() => setOpen(true)}>
        <Users />
        <span>Kdo smí upravovat</span>
      </ActionRow>

      {open && (
        <div
          className="sheet-scrim fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-safe-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="editors-title"
            className="sheet w-full max-w-md space-y-5 rounded-sm bg-paper p-6 sm:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="editors-title" className="font-heading text-lg font-semibold text-ink">
                  Kdo může recept upravovat
                </h3>
                <p className="mt-1 text-base text-ink-2">
                  Editoři mohou měnit obsah receptu a uvidí i vaše lístečky. Smazat ho, změnit viditelnost a měnit editory můžete jen vy.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setOpen(false)}
                aria-label="Zavřít"
                className="-mr-2 -mt-2 shrink-0 text-ink-3"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {editors.length === 0 ? (
              <p className="rounded-sm bg-wash px-4 py-3 text-base text-ink-2">Zatím recept upravujete jen vy</p>
            ) : (
              <ul className="divide-y divide-rule rounded-sm border border-rule bg-wash">
                {editors.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 px-4 py-1.5">
                    <span className="min-w-0 truncate text-base font-semibold text-ink">{nameOf(e)}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => change("DELETE", e.id)}
                      disabled={busy}
                      className="text-ink-3 hover:text-danger"
                    >
                      Odebrat
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            <div className="space-y-2">
              <label htmlFor="editor-select" className="block text-base font-semibold text-ink">
                Přidat editora
              </label>
              <div className="flex gap-2">
                <select
                  id="editor-select"
                  value={selected}
                  onChange={(e) => setSelected(e.target.value)}
                  disabled={users === null || busy || candidates.length === 0}
                  className="h-12 min-w-0 flex-1 rounded-sm border-[1.5px] border-line bg-paper px-3 text-base text-ink"
                >
                  <option value="">
                    {users === null ? "Načítám účty…" : candidates.length === 0 ? "Žádný další účet" : "Vyberte účet"}
                  </option>
                  {candidates.map((u) => (
                    <option key={u.id} value={u.id}>
                      {nameOf(u)}
                    </option>
                  ))}
                </select>
                <Button type="button" onClick={() => selected && change("POST", selected)} disabled={!selected || busy}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                  <span>Přidat</span>
                </Button>
              </div>
            </div>

            {error && <p className="text-base text-danger">{error}</p>}
          </div>
        </div>
      )}
    </>
  );
}
