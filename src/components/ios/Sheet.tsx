"use client";

import { useEffect } from "react";

/** List vyjíždějící zdola. Zavírá se tlačítkem „Hotovo“, klepnutím mimo nebo klávesou Esc. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      className="sheet-scrim fixed inset-0 z-50 flex items-end justify-center bg-ink/40"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div role="dialog" aria-modal="true" aria-label={title} className="sheet flex max-h-[85dvh] w-full flex-col bg-paper">
        <div className="flex items-center justify-between gap-3 px-4 pt-2">
          <h2 className="font-heading text-lg font-semibold text-ink">{title}</h2>
          <button type="button" autoFocus onClick={onClose} className="min-h-11 cursor-pointer px-2 text-base font-semibold text-green">
            Hotovo
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto px-4 pt-2 pb-[calc(1rem+var(--safe-bottom))]">{children}</div>
      </div>
    </div>
  );
}
