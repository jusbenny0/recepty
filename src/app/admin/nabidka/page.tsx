import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Blok } from "@/components/nastaveni/Radky";
import { NabidkaFormular } from "@/components/platby/NabidkaFormular";
import { cena, ZkusebniRezim } from "@/components/platby/Spolecne";
import { getSessionAccess } from "@/lib/auth-access";
import { platbyRezim } from "@/lib/platby-config";
import { listOffers, sekceProNabidku } from "@/lib/platby";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Správa nabídky" };

export default async function SpravaNabidky() {
  const rezim = platbyRezim();
  if (!rezim) notFound();
  const { session } = await getSessionAccess();
  if (!session) redirect("/login");
  if ((session.user as { mustChangePassword?: boolean }).mustChangePassword) redirect("/set-password");
  if (!session.user.isAdmin) notFound();
  const [nabidky, sekce] = await Promise.all([listOffers(), sekceProNabidku()]);
  return (
    <div className="min-h-screen flex flex-col bg-paper">
      <Navbar showAddButton={false} user={session.user} />
      <main className="mx-auto w-full max-w-3xl space-y-6 px-5 py-8 sm:py-12">
        <Link href="/admin" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink-2 hover:text-green">
          <ArrowLeft className="size-4" />Správa uživatelů
        </Link>
        <h1 className="text-[26px] leading-tight md:text-[32px]">Správa nabídky</h1>
        <ZkusebniRezim zkusebni={rezim === "zkusebni"} />
        <p className="text-ink-2">
          Nabídka se nemaže, jen vypíná. Nová cena platí pro nové objednávky, běžící předplatné platí dál původní.
          Jakmile zapnete předplatné s psaním, nové účty bez něj nezaloží recept. Dosavadní účty a jejich skupiny to nemění.
        </p>
        <Blok nadpis="Nabídky">
          {!nabidky.length && <p className="py-4">Zatím žádná nabídka.</p>}
          {nabidky.map((n) => (
            <details key={n.id} className="py-2">
              <summary className="min-h-11 cursor-pointer py-2 font-semibold break-words">
                {n.nazev} · {cena(n.cena_kc, n.obdobi)} · {n.zapnuto ? "zapnuto" : "vypnuto"}
              </summary>
              <NabidkaFormular nabidka={n} sekce={sekce} />
            </details>
          ))}
        </Blok>
        <Blok nadpis="Nová nabídka"><NabidkaFormular sekce={sekce} /></Blok>
      </main>
    </div>
  );
}
