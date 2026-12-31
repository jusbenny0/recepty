"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { RotateCcw, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PhotoPlaceholder } from "@/components/recipe/PhotoPlaceholder";
import { getPhotoUrl } from "@/lib/photo-utils";

export interface TrashListItem {
  id: number;
  title: string;
  photo_key: string;
  photo_placeholder: boolean;
  user_id: string | null;
  owner_name: string | null;
  deleted_at: string;
  days_left: number;
}

function zbyvaDni(n: number): string {
  if (n <= 0) return "smaže se dnes";
  if (n === 1) return "zbývá 1 den";
  if (n >= 2 && n <= 4) return `zbývají ${n} dny`;
  return `zbývá ${n} dní`;
}

function datum(iso: string): string {
  return new Date(iso).toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric", timeZone: "Europe/Prague" });
}

/** Seznam receptů v Koši s „Obnovit“ a „Smazat natrvalo“ (s potvrzením). */
export function TrashList({
  initialItems,
  showOwner,
  currentUserId,
}: {
  initialItems: TrashListItem[];
  showOwner: boolean;
  currentUserId: string;
}) {
  const [items, setItems] = useState(initialItems);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState<{ id: number; title: string } | null>(null);
  const [confirm, setConfirm] = useState<TrashListItem | null>(null);

  const act = async (item: TrashListItem, method: "POST" | "DELETE") => {
    setBusyId(item.id);
    setError(null);
    setRestored(null);
    try {
      const res = await fetch(`/api/kos/${item.id}`, { method });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Akce se nepovedla, zkuste to znovu");
      }
      setItems((list) => list.filter((i) => i.id !== item.id));
      if (method === "POST") setRestored({ id: item.id, title: item.title });
      setConfirm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Akce se nepovedla, zkuste to znovu");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mt-6 space-y-4">
      {restored && (
        <p role="status" className="rounded-sm border-[1.5px] border-line bg-wash px-4 py-3 text-base text-ink">
          Recept „{restored.title}“ je zpátky mezi recepty.{" "}
          <Link href={`/recepty/${restored.id}`} className="font-semibold text-green underline underline-offset-4">
            Otevřít recept
          </Link>
        </p>
      )}
      {error && !confirm && (
        <p role="alert" className="text-base font-medium text-danger">
          {error}
        </p>
      )}

      {items.length === 0 ? (
        <div className="rounded-sm border border-rule bg-wash px-5 py-8 text-center">
          <p className="text-base text-ink-2">Koš je prázdný.</p>
          <Link href="/recepty" className="mt-2 inline-flex min-h-11 items-center font-semibold text-green underline underline-offset-4">
            Zpět na recepty
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.id} className="rounded-sm border border-rule bg-wash p-3 sm:p-4">
              <div className="flex gap-3.5">
                <div className="relative h-[72px] w-[96px] shrink-0 overflow-hidden rounded-sm bg-rule-strong">
                  {item.photo_placeholder ? (
                    <PhotoPlaceholder className="absolute inset-0" iconClassName="h-7 w-7" />
                  ) : (
                    <Image
                      src={getPhotoUrl(item.photo_key, { thumb: true })}
                      alt=""
                      fill
                      sizes="96px"
                      className="object-cover"
                      unoptimized
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="font-heading text-lg font-semibold leading-snug text-ink break-words [overflow-wrap:anywhere]">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-sm text-ink-3">
                    Odstraněno {datum(item.deleted_at)} · {zbyvaDni(item.days_left)}
                    {showOwner && item.user_id !== currentUserId && item.owner_name ? ` · od ${item.owner_name}` : ""}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => act(item, "POST")}
                  disabled={busyId !== null}
                  className="flex-1 sm:flex-none"
                >
                  {busyId === item.id && !confirm ? <Loader2 className="animate-spin" /> : <RotateCcw />}
                  <span>Obnovit</span>
                </Button>
                <Button
                  type="button"
                  variant="destructiveOutline"
                  size="sm"
                  onClick={() => {
                    setError(null);
                    setConfirm(item);
                  }}
                  disabled={busyId !== null}
                  className="flex-1 sm:flex-none"
                >
                  <Trash2 />
                  <span>Smazat natrvalo</span>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {confirm && (
        <div className="sheet-scrim fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-safe-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="natrvalo-nadpis"
            className="sheet w-full max-w-md space-y-4 rounded-sm bg-wash p-6 sm:p-8"
          >
            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm bg-danger-wash text-danger">
                <Trash2 className="h-6 w-6" />
              </span>
              <h3 id="natrvalo-nadpis" className="font-heading text-lg font-semibold text-ink">
                Smazat natrvalo?
              </h3>
            </div>
            <p className="text-base leading-relaxed text-ink-2 break-words [overflow-wrap:anywhere]">
              Recept <strong className="font-semibold text-ink">„{confirm.title}“</strong> se smaže i s fotkami, verzemi a
              lístečky. Tohle už nepůjde vrátit.
            </p>
            {error && <p className="text-base font-medium text-danger">{error}</p>}
            <div className="flex items-center justify-end gap-3 pt-2">
              <Button type="button" variant="outline" onClick={() => setConfirm(null)} disabled={busyId !== null}>
                Zrušit
              </Button>
              <Button type="button" variant="destructive" onClick={() => act(confirm, "DELETE")} disabled={busyId !== null}>
                {busyId === confirm.id ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Mažu</span>
                  </>
                ) : (
                  <span>Smazat natrvalo</span>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
