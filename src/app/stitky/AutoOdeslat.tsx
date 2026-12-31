"use client";

import type { ReactNode } from "react";

// Výběr vlastníka štítků se odešle hned po změně výběru. Bez JavaScriptu zůstane tlačítko v <noscript>.
export function AutoOdeslat({ children }: { children: ReactNode }) {
  return (
    <form className="flex flex-wrap items-end gap-2" onChange={(e) => e.currentTarget.requestSubmit()}>
      {children}
    </form>
  );
}
