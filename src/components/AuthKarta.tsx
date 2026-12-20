import type { ReactNode } from "react";
import { CookingPot } from "lucide-react";

/** Karta stránek bez přihlášení (stejná jako přihlášení a zapomenuté heslo): logo, nadpis, popis, obsah. */
export function AuthKarta({ nadpis, popis, children }: { nadpis: string; popis?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-paper px-5 py-14">
      <div className="w-full max-w-[400px] rounded-sm border border-rule bg-wash p-6 sm:p-9">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-sm bg-green">
            <CookingPot className="h-6 w-6 text-white" strokeWidth={1.75} />
          </span>
          <h1 className="font-heading text-[26px] font-semibold leading-tight text-ink">{nadpis}</h1>
          {popis && <p className="max-w-[30ch] text-base text-ink-2">{popis}</p>}
        </div>
        <div className="mt-7">{children}</div>
      </div>
    </div>
  );
}
