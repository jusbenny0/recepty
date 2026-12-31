import Link from "next/link";

/**
 * D6: odkazy na podmínky a zásady ochrany soukromí (patička přehledu, přihlášení, Nastavení).
 * Vlastní komponenta, ne v kořenovém layoutu: nepatří do tisku receptu ani do režimu vaření.
 */
export function PravniOdkazy({ className = "" }: { className?: string }) {
  const odkaz =
    "inline-flex min-h-[44px] items-center text-[14px] font-semibold text-ink-3 underline underline-offset-4 hover:text-ink";
  return (
    <nav aria-label="Podmínky a soukromí" className={`flex flex-wrap items-center gap-x-5 print:hidden ${className}`}>
      <Link href="/podminky" className={odkaz}>
        Podmínky používání
      </Link>
      <Link href="/soukromi" className={odkaz}>
        Ochrana soukromí
      </Link>
    </nav>
  );
}
