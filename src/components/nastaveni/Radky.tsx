import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

export function Blok({ nadpis, children, id }: { nadpis?: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-24">
      {nadpis && <h2 className="mb-3 text-xl font-semibold">{nadpis}</h2>}
      <div className="divide-y divide-rule rounded-sm bg-wash px-4 max-sm:rounded-xl sm:border sm:border-rule lg:px-6">
        {children}
      </div>
    </section>
  );
}

export function Radek({ nazev, children, akce }: { nazev: ReactNode; children?: ReactNode; akce?: ReactNode }) {
  return (
    <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-4">
      <div className="min-w-0 flex-1 basis-36 break-words">
        <div className="font-semibold">{nazev}</div>
        {children && <div className="mt-1 text-ink-2">{children}</div>}
      </div>
      {akce && <div className="shrink-0">{akce}</div>}
    </div>
  );
}

export function Odkaz({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="flex min-h-14 items-center justify-between gap-3 py-2 font-semibold text-green hover:underline">
      <span className="min-w-0 break-words">{children}</span>
      <ChevronRight className="size-5 shrink-0" aria-hidden />
    </Link>
  );
}

export function EmailText({ email }: { email: string }) {
  return email.split(/([@.])/).map((kus, i) => (
    kus === "@" || kus === "." ? <span key={i}>{kus}<wbr /></span> : <span key={i}>{kus}</span>
  ));
}

export function Avatar({ jmeno, verze }: { jmeno: string; verze: string | null }) {
  const inicialy = jmeno.trim().split(/\s+/).slice(0, 2).map(s => Array.from(s)[0]).join("").toLocaleUpperCase("cs");
  return (
    <span aria-hidden className="inline-flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-paper text-xl font-semibold text-green max-sm:rounded-xl">
      {verze ? (
        // eslint-disable-next-line @next/next/no-img-element -- soukromá fotka potřebuje cookie a nesmí do cache optimalizátoru
        <img src={`/api/nastaveni/fotka?v=${verze}`} alt="" className="size-full object-cover" />
      ) : inicialy}
    </span>
  );
}
