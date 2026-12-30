"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Horní lišta na telefonu (jako na iPhonu): vlevo a vpravo tlačítko s textem, uprostřed malý
 * nadpis, který se objeví, až velký nadpis stránky odjede nahoru. Na počítači se nevykreslí.
 */
export function TopBar({ title, left, right }: { title: string; left?: React.ReactNode; right?: React.ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 56);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div
      className={cn(
        "sticky top-0 z-40 border-b bg-paper pt-safe bleed-x-safe print:hidden sm:hidden",
        scrolled ? "border-rule-strong" : "border-transparent"
      )}
    >
      <div className="grid min-h-14 grid-cols-[minmax(min-content,1fr)_minmax(0,auto)_minmax(min-content,1fr)] items-center px-1">
        <div className="justify-self-start">{left}</div>
        <p
          aria-hidden="true"
          className={cn(
            "truncate text-center text-base font-semibold text-ink transition-opacity duration-200",
            scrolled ? "opacity-100" : "opacity-0"
          )}
        >
          {title}
        </p>
        <div className="justify-self-end">{right}</div>
      </div>
    </div>
  );
}

export const topBarButtonClassName =
  "inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 whitespace-nowrap rounded-sm px-[min(0.5rem,8px)] text-[min(1rem,6vw)] font-semibold text-green active:opacity-60";
