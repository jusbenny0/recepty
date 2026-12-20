"use client";

/**
 * „Dnes vaříte · vrátit“ v detailu receptu: smaže dnešní zápis vaření (cesta zpět).
 * Zápis sám dělá „Začít vařit“ (jako „Vařím“ v appce), proto tu malé „Dnes vařím“ už není.
 * Bez dnešního zápisu se nic nevykresluje.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CookTodayButton({ todayDecisionId }: { todayDecisionId: number | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!todayDecisionId) return null;

  const undo = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/decisions/${todayDecisionId}`, { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || "Vrácení se neuložilo. Zkuste to znovu.");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Vrácení se neuložilo. Zkuste to znovu.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <Button type="button" variant="secondary" size="sm" onClick={undo} disabled={busy}>
        <Undo2 className="h-4 w-4" />
        <span>Dnes vaříte · vrátit</span>
      </Button>
      {error && <p className="text-base text-danger">{error}</p>}
    </div>
  );
}
