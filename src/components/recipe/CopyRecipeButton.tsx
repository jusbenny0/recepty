"use client";

/**
 * „Uložit kopii“: založí vlastní soukromou kopii receptu a přejde na ni.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CopyPlus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CopyRecipeButton({ recipeId }: { recipeId: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const copy = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/recipes/${recipeId}/copy`, { method: "POST" });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.id) throw new Error(body?.error || "Kopii se nepodařilo uložit.");
      router.push(`/recepty/${body.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kopii se nepodařilo uložit.");
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <Button type="button" variant="secondary" size="sm" onClick={copy} disabled={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CopyPlus className="h-4 w-4" />}
        <span>Uložit kopii</span>
      </Button>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
