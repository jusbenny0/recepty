import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft, ChevronRight, CircleHelp, CookingPot, CreditCard, Database, Mail, ShieldCheck, UserRound, Users } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { TopBar } from "@/components/ios/TopBar";
import { Avatar, EmailText } from "@/components/nastaveni/Radky";
import { Profil } from "@/components/nastaveni/Profil";
import { Navrat, Odhlaseni } from "@/components/nastaveni/Navrat";
import { getSessionAccess } from "@/lib/auth-access";
import { emailyZapnute, maSkutecnyEmail } from "@/lib/email";
import { nastaveniUctu } from "@/lib/nastaveni";
import { pripojeneUcty } from "@/lib/overit-heslo";
import { predplatneDostupne } from "@/lib/nastaveni-hodnoty";
import { cn } from "@/lib/utils";
import { Predplatne } from "@/components/platby/Predplatne";
import { maPredplatneZdarma } from "@/lib/platby";
import { Data, Emaily, Napoveda, Sdileni, VareniUctu, Zabezpeceni } from "./Obsah";

const stranky = [
  ["profil", "Profil", UserRound],
  ["zabezpeceni", "Přihlášení a zabezpečení", ShieldCheck],
  ["sdileni", "Skupiny a sdílení", Users],
  ["vareni", "Vaření", CookingPot],
  ["emaily", "E-maily", Mail],
  ["predplatne", "Předplatné", CreditCard],
  ["data", "Soukromí a data", Database],
  ["napoveda", "Nápověda", CircleHelp],
] as const;

export function nadpis(cesta: string) {
  return stranky.find(([key]) => key === cesta)?.[1] ?? "Nastavení";
}

export async function Nastaveni({ cesta, googleStatus = null, googleError = null }: { cesta?: string; googleStatus?: string | null; googleError?: string | null }) {
  const { session } = await getSessionAccess();
  if (!session) redirect("/login");
  const u = session.user;
  const jmeno = u.displayUsername || u.name || u.username || "Účet";
  const email = maSkutecnyEmail(u.email) ? u.email : null;
  const zdarma = await maPredplatneZdarma(u.id);
  const nabidka = stranky.filter(([key]) => {
    if (key === "emaily") return emailyZapnute() && email && u.emailVerified;
    if (key === "predplatne") return zdarma || predplatneDostupne();
    return true;
  });
  const stranka = cesta ?? "profil";
  if (!nabidka.some(([key]) => key === stranka)) notFound();
  const [volby, ucty] = await Promise.all([nastaveniUctu(u.id), pripojeneUcty(u.id)]);
  if (!volby) redirect("/login");
  const titulek = nadpis(stranka);
  return (
    <>
      <Navbar user={{ name: jmeno, isAdmin: u.isAdmin }} phone={cesta ? "none" : "bar"} showAddButton={false} />
      {!cesta && <Navrat />}
      <TopBar title={cesta ? titulek : "Nastavení"} left={cesta &&
        <Link href="/nastaveni" className="inline-flex min-h-11 items-center font-semibold text-green">
          <ChevronLeft className="size-5" />Nastavení
        </Link>} />
      <main className="mx-auto w-full max-w-[1200px] px-4 pb-10 sm:px-5 sm:pt-8 lg:px-10 lg:pt-10">
        <div className="grid items-start gap-6 sm:grid-cols-[minmax(13rem,30%)_minmax(0,1fr)] lg:gap-14">
          <aside className={cn("min-w-0 sm:sticky sm:top-24 sm:max-h-[calc(100dvh-7rem)] sm:overflow-y-auto", cesta && "max-sm:hidden")}>
            <h1 className="mb-5 text-[32px] leading-tight sm:hidden">Nastavení</h1>
            <div className="rounded-sm border border-rule bg-wash">
              <div className="flex items-center gap-3 border-b border-rule p-4 lg:p-5">
                <Avatar jmeno={jmeno} verze={volby.photo_version} />
                <div className="min-w-0 break-words">
                  <p className="text-lg font-semibold">{jmeno}</p>
                  {email && <p className="text-sm text-ink-3"><EmailText email={email} /></p>}
                </div>
              </div>
              <nav aria-label="Nastavení" className="max-sm:divide-y max-sm:divide-rule sm:space-y-1 sm:p-2 lg:p-3">
                {nabidka.map(([key, text, Ikona]) => (
                  <div key={key} className={key === "napoveda" ? "sm:mt-3 sm:border-t sm:border-rule sm:pt-3" : ""}>
                    <Link href={`/nastaveni/${key}`} aria-current={key === stranka ? "page" : undefined}
                      className={cn("flex min-h-14 items-center gap-3 rounded-sm px-4 py-2 font-semibold transition-colors sm:min-h-12 sm:px-3",
                        key === stranka ? "sm:bg-green sm:text-white" : "hover:bg-paper hover:text-green")}>
                      <Ikona className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />
                      <span className="flex-1">{text}</span>
                      <ChevronRight className="size-5 text-ink-3 sm:hidden" aria-hidden />
                    </Link>
                  </div>
                ))}
                <Odhlaseni />
              </nav>
            </div>
          </aside>
          <div className={cn("min-w-0 space-y-6 break-words", !cesta && "max-sm:hidden")}>
            <div>
              <p className="mb-2 text-sm font-semibold text-ink-3 max-sm:hidden">Nastavení</p>
              <h1 className="text-[30px] leading-tight lg:text-[36px]">{titulek}</h1>
            </div>
            {stranka === "profil" && <Profil jmeno={jmeno} verze={volby.photo_version} login={u.username ?? null} maHeslo={ucty.maHeslo} maGoogle={Boolean(ucty.google)} />}
            {stranka === "zabezpeceni" && <Zabezpeceni id={u.id} aktualni={session.session.id}
              email={email} overeno={u.emailVerified} faktor={!!u.twoFactorEnabled}
              maHeslo={ucty.maHeslo} googleAccount={ucty.google} googleStatus={googleStatus} googleError={googleError} />}
            {stranka === "sdileni" && <Sdileni id={u.id} />}
            {stranka === "vareni" && <VareniUctu id={u.id} volby={volby} />}
            {stranka === "emaily" && <Emaily pozvanky={volby.invite_emails} />}
            {stranka === "predplatne" && <Predplatne id={u.id} zdarma={zdarma} />}
            {stranka === "data" && <Data maHeslo={ucty.maHeslo} />}
            {stranka === "napoveda" && <Napoveda />}
          </div>
        </div>
      </main>
    </>
  );
}
