import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { Blok } from "@/components/nastaveni/Radky";
import { Koupit } from "@/components/platby/Tlacitka";
import { cena, den, ZkusebniRezim } from "@/components/platby/Spolecne";
import { getSessionAccess } from "@/lib/auth-access";
import { platbyRezim } from "@/lib/platby-config";
import { listOffers, maPredplatneZdarma, mojeNaroky } from "@/lib/platby";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Nabídka" };

export default async function NabidkaPage() {
  const rezim = platbyRezim();
  if (!rezim) notFound();
  const { session } = await getSessionAccess();
  if (!session) redirect("/login");
  const [vsechny, { naroky }, zdarma] = await Promise.all([
    listOffers(), mojeNaroky(session.user.id), maPredplatneZdarma(session.user.id),
  ]);
  const nabidky = vsechny.filter((n) => n.prodejna && !(zdarma && (n.obdobi === "mesic" || n.obdobi === "rok")));
  const maPredplatne = naroky.some((n) => n.zdroj === "predplatne" && n.aktivni);
  return (
    <div className="min-h-screen flex flex-col bg-paper">
      <Navbar showAddButton={false} user={session.user} />
      <main className="mx-auto w-full max-w-3xl space-y-6 px-5 py-8 sm:py-12">
        <Link href="/nastaveni/predplatne" className="inline-flex min-h-11 items-center font-semibold text-green">Moje předplatné</Link>
        <h1 className="text-[30px] leading-tight lg:text-[36px]">Nabídka</h1>
        <ZkusebniRezim zkusebni={rezim === "zkusebni"} />
        {!nabidky.length && <p>Teď tu nic k objednání není.</p>}
        {nabidky.map((n) => (
          <Blok key={n.id} nadpis={n.nazev}>
            <div className="space-y-3 py-4 break-words">
              <p className="text-xl font-semibold">{cena(n.cena_kc, n.obdobi)}</p>
              {n.popis && <p className="whitespace-pre-line">{n.popis}</p>}
              <ul className="list-disc space-y-1 pl-5">
                {n.sekce.map((s) => <li key={s.id}>Recepty v sekci {s.name}</li>)}
                {n.psani && <li>Psaní a úpravy vlastních receptů</li>}
              </ul>
              {n.obdobi === "zdarma" && <p className="text-ink-2">Máte ji u účtu automaticky.</p>}
              {(n.obdobi === "mesic" || n.obdobi === "rok") && <p className="text-ink-2">
                {n.zkusebni_dny > 0 && `Zkušební doba ${n.zkusebni_dny} dní jen pro první předplatné, pak se strhne cena. `}
                Platí se opakovaně, dokud předplatné nezrušíte. Zrušit ho můžete kdykoli v Nastavení v části Předplatné,
                přístup doběhne do konce zaplaceného období.
              </p>}
              {n.obdobi === "jednorazove" && <p className="text-ink-2">
                Platí se jednou a sekce vám zůstane natrvalo.{n.prodej_do && ` Koupit ji lze do ${den(n.prodej_do)}.`}
              </p>}
              {n.obdobi !== "zdarma" && (maPredplatne && n.obdobi !== "jednorazove"
                ? <p className="font-semibold">Předplatné už máte. Změníte ho v části Moje předplatné.</p>
                : <Koupit nabidkaId={n.id} />)}
            </div>
          </Blok>
        ))}
      </main>
    </div>
  );
}
