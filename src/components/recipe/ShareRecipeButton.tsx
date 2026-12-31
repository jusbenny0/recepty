"use client";

/**
 * „Sdílet“ v detailu receptu (plán 3.8, 5.8): vytvoří nebo ukáže veřejný odkaz
 * /s/<token> jen pro čtení, nabídne „Zkopírovat odkaz“ a „Zrušit sdílení“.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Link2, Share2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionNote, ActionRow } from "@/components/ui/action-list";

export interface ShareState {
  url: string | null;
  can_revoke: boolean;
  qr_svg?: string | null;
}

export function ShareRecipeButton({
  recipeId,
  initialShare,
  canShare,
}: {
  recipeId: number;
  initialShare: ShareState | null;
  canShare: boolean;
}) {
  const router = useRouter();
  const [share, setShare] = useState<ShareState | null>(initialShare);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!share && !canShare) return null;

  const openPanel = async () => {
    if (open) {
      setOpen(false);
      return;
    }
    setError(null);
    if (!share) {
      setBusy(true);
      try {
        const res = await fetch(`/api/recipes/${recipeId}/share`, { method: "POST" });
        const body = await res.json().catch(() => null);
        if (!res.ok) throw new Error(body?.error || "Odkaz se nepodařilo vytvořit.");
        setShare({ url: body.url, can_revoke: true, qr_svg: body.qr_svg ?? null });
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Odkaz se nepodařilo vytvořit.");
      } finally {
        setBusy(false);
      }
    }
    setOpen(true);
  };

  const copy = async () => {
    if (!share?.url) return;
    try {
      await navigator.clipboard.writeText(share.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Odkaz se nepodařilo zkopírovat, označte ho a zkopírujte ručně.");
    }
  };

  const revoke = async () => {
    if (!share || busy) return;
    if (!window.confirm("Zrušit odkaz? Kdo ho dostal, recept už neotevře.")) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/recipes/${recipeId}/share`, { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || "Odkaz se nepodařilo zrušit.");
      }
      setShare(null);
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Odkaz se nepodařilo zrušit.");
    } finally {
      setBusy(false);
    }
  };

  if (!canShare) return share?.can_revoke ? (
    <>
      <ActionRow onClick={revoke} disabled={busy}><X /><span>Zrušit sdílení</span></ActionRow>
      {error && <ActionNote tone="danger">{error}</ActionNote>}
    </>
  ) : null;

  return (
    <>
      <ActionRow onClick={openPanel} disabled={busy} aria-expanded={open}>
        <Share2 />
        <span>Sdílet recept</span>
      </ActionRow>
      {open && share?.url && (
        <div className="flex w-full flex-col gap-3 bg-paper p-4">
          <p className="flex items-start gap-2 text-base text-ink-2">
            <Link2 className="mt-0.5 h-5 w-5 shrink-0 text-ink-3" />
            <span>Odkaz otevře každý, kdo ho dostane, i bez přihlášení.</span>
          </p>
          <input
            readOnly
            value={share.url}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Odkaz pro sdílení"
            className="h-12 w-full rounded-sm border-[1.5px] border-line bg-paper px-4 text-base text-ink"
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={copy}>
              <Copy className="h-4 w-4" />
              <span>{copied ? "Zkopírováno" : "Zkopírovat odkaz"}</span>
            </Button>
            {share.can_revoke && (
              <Button type="button" variant="destructiveOutline" size="sm" onClick={revoke} disabled={busy}>
                <X className="h-4 w-4" />
                <span>Zrušit sdílení</span>
              </Button>
            )}
          </div>
        </div>
      )}
      {error && <ActionNote tone="danger">{error}</ActionNote>}
    </>
  );
}
