"use client";

import { useEffect, useRef } from "react";

// Zavírá se jen jednou: druhé klepnutí (dvojklik) by udělalo další krok zpět a odešlo ze stránky.
// Otevřený je vždy nejvýš jeden list, proto stačí jedna proměnná; nový list ji vynuluje.
let closing = false;
function close() {
  if (closing) return;
  closing = true;
  window.history.back();
}

/**
 * List vyjíždějící zdola. Zavírá se tlačítkem „Hotovo“, klepnutím mimo, klávesou Esc i tlačítkem zpět:
 * otevření přidá záznam do historie, zavření je krok zpět. Tab zůstává uvnitř a fokus se potom vrátí
 * na `returnFocus` (Safari tlačítku po klepnutí fokus nedává, proto se nedá zjistit samo).
 */
export function Sheet({
  title,
  onClose,
  returnFocus,
  children,
}: {
  title: string;
  onClose: () => void;
  returnFocus: React.RefObject<HTMLElement | null>;
  children: (close: () => void) => React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    closing = false;
  }, []);

  useEffect(() => {
    if (!window.history.state?.sheet) window.history.pushState({ ...window.history.state, sheet: true }, "");
    const back = returnFocus.current;
    const onPop = () => {
      onClose();
      back?.focus();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close();
      if (e.key !== "Tab" || !panel.current) return;
      const items = panel.current.querySelectorAll<HTMLElement>("button, a[href], input");
      const first = items[0];
      const last = items[items.length - 1];
      const inside = panel.current.contains(document.activeElement);
      if (e.shiftKey && (!inside || document.activeElement === first)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
        e.preventDefault();
        first?.focus();
      }
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("popstate", onPop);
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("popstate", onPop);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose, returnFocus]);

  return (
    <div
      className="sheet-scrim fixed inset-0 z-50 flex items-end justify-center bg-ink/40"
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div ref={panel} role="dialog" aria-modal="true" aria-label={title} className="sheet flex max-h-[85dvh] w-full flex-col bg-paper">
        <div className="flex items-center justify-between gap-3 px-4 pt-2">
          <h2 className="font-heading text-lg font-semibold text-ink">{title}</h2>
          <button type="button" autoFocus onClick={close} className="min-h-11 cursor-pointer px-2 text-base font-semibold text-green">
            Hotovo
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto px-4 pt-2 pb-[calc(1rem+var(--safe-bottom))]">{children(close)}</div>
      </div>
    </div>
  );
}
