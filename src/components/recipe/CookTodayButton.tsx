"use client";

/**
 * „Dnes vařím“ v detailu receptu (plán 5.5): zapíše vaření (spouští ochrannou lhůtu),
 * po zápisu „Dnes vaříte · vrátit“ záznam smaže. Díky tomu může vaření zapsat
 * i ten, kdo mobilní appku nemá.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChefHat, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CookTodayButton({ recipeId, todayDecisionId }: { recipeId: number; todayDecisionId: number | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = todayDecisionId
        ? await fetch(`/api/decisions/${todayDecisionId}`, { method: "DELETE" })
        : await fetch(`/api/recipes/${recipeId}/decision`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ decision: "cook" }),
          });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || "Nepodařilo se uložit.");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nepodařilo se uložit.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <Button type="button" variant="secondary" size="sm" onClick={run} disabled={busy}>
        {todayDecisionId ? <Undo2 className="h-4 w-4" /> : <ChefHat className="h-4 w-4" />}
        <span>{todayDecisionId ? "Dnes vaříte · vrátit" : "Dnes vařím"}</span>
      </Button>
      {error && <p className="text-base text-danger">{error}</p>}
    </div>
  );
}
