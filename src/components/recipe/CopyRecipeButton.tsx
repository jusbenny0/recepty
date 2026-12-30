"use client";

/**
 * „Uložit kopii“: po potvrzení založí vlastní soukromou kopii receptu a přejde na ni.
 * Když už divák kopii má (myCopyId), místo tlačítka je odkaz „Vaše kopie“ (E3).
 */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CopyCheck, CopyPlus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionRow, ActionRowLink } from "@/components/ui/action-list";

export function CopyRecipeButton({
  recipeId,
  recipeTitle,
  myCopyId = null,
}: {
  recipeId: number;
  recipeTitle: string;
  myCopyId?: number | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || busy) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy]);

  if (myCopyId) {
    return (
      <ActionRowLink href={`/recepty/${myCopyId}`}>
        <CopyCheck />
        <span>Otevřít vaši kopii</span>
      </ActionRowLink>
    );
  }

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
    <>
      <ActionRow
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        <CopyPlus />
        <span>Uložit kopii</span>
      </ActionRow>

      {open && (
        <div
          className="sheet-scrim fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-safe-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="copy-title"
            className="sheet w-full max-w-md space-y-4 rounded-sm bg-paper p-6 sm:p-8"
          >
            <h3 id="copy-title" className="font-heading text-lg font-semibold text-ink">
              Uložit kopii receptu?
            </h3>
            <p className="text-base leading-relaxed text-ink-2 break-words [overflow-wrap:anywhere]">
              Uloží se vám vlastní kopie receptu{" "}
              <strong className="font-semibold text-ink break-words [overflow-wrap:anywhere]">„{recipeTitle}“</strong>.
              Uvidíte ji jen vy a můžete ji upravovat. Původní recept se nezmění.
            </p>

            {error && <p className="text-base text-danger">{error}</p>}

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>
                Zrušit
              </Button>
              <Button type="button" onClick={copy} disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CopyPlus className="h-4 w-4" />}
                <span>Uložit kopii</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
