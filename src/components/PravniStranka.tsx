import type { ReactNode } from "react";
import Link from "next/link";
import { CookingPot } from "lucide-react";

/** D6: rozvržení veřejných textových stránek /podminky a /soukromi (bez přihlášení, bez navigace aplikace). */
export function PravniStranka({
  nadpis,
  uvod,
  aktualizovano,
  children,
}: {
  nadpis: string;
  uvod: ReactNode;
  aktualizovano: string;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-paper">
      <header className="border-b border-rule bg-wash">
        <div className="mx-auto flex max-w-[720px] items-center px-5 py-3">
          <Link
            href="/recepty"
            className="inline-flex min-h-[44px] items-center gap-3 font-heading text-lg font-semibold text-ink hover:text-green"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-green">
              <CookingPot className="h-5 w-5 text-white" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span>Receptář</span>
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[720px] px-5 pb-16 pt-8 lg:pt-12">
        <h1 className="font-heading text-[28px] font-semibold leading-[1.1] tracking-[-0.01em] text-ink lg:text-[40px]">{nadpis}</h1>
        <div className="mt-4 space-y-3 text-[17px] leading-relaxed text-ink-2">{uvod}</div>
        <p className="mt-3 text-[14px] text-ink-3">Naposledy upraveno {aktualizovano}</p>
        <div className="mt-8 space-y-8">{children}</div>
        <nav aria-label="Další stránky" className="mt-12 flex flex-wrap gap-x-5 border-t border-rule pt-5">
          <Link href="/podminky" className="inline-flex min-h-[44px] items-center text-base font-semibold text-green underline underline-offset-4">
            Podmínky používání
          </Link>
          <Link href="/soukromi" className="inline-flex min-h-[44px] items-center text-base font-semibold text-green underline underline-offset-4">
            Ochrana soukromí
          </Link>
          <Link href="/recepty" className="inline-flex min-h-[44px] items-center text-base font-semibold text-green underline underline-offset-4">
            Zpět do Receptáře
          </Link>
        </nav>
      </main>
    </div>
  );
}

/** Oddíl textu: nadpis a odstavce / seznamy. */
export function Oddil({ id, nadpis, children }: { id: string; nadpis: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="font-heading text-[22px] font-semibold leading-tight text-ink">
        {nadpis}
      </h2>
      <div className="mt-3 space-y-3 text-[17px] leading-relaxed text-ink [&_a]:font-semibold [&_a]:text-green [&_a]:underline [&_a]:underline-offset-4 [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6">
        {children}
      </div>
    </section>
  );
}

export const PROVOZOVATEL_EMAIL = "adam@bmq.cz";
