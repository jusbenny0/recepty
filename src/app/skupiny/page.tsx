import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight, Users } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { TopBar } from "@/components/ios/TopBar";
import { NovaSkupina } from "@/components/skupiny/NovaSkupina";
import { getSessionAccess } from "@/lib/auth-access";
import { listMyGroups, MAX_VLASTNENYCH_SKUPIN, ROLE_POPISEK } from "@/lib/skupiny";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Skupiny" };

/** /skupiny (D5, PRODUKCE.md kap. 4): moje skupiny a „Nová skupina“. */
export default async function SkupinyPage() {
  const { session } = await getSessionAccess();
  if (!session?.user) redirect("/login");
  const skupiny = await listMyGroups(session.user.id);
  const vlastnim = skupiny.filter((g) => g.role === "owner").length;

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <Navbar showAddButton={false} user={session.user} phone="none" />
      <TopBar title="Skupiny" left={
        <Link href="/nastaveni" className="inline-flex min-h-11 items-center font-semibold text-green">
          <ChevronLeft className="size-5" />Nastavení
        </Link>} />
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-5 py-6 lg:px-10 lg:py-10">
        <Link href="/nastaveni/sdileni" className="inline-flex min-h-[44px] items-center text-base font-semibold text-green hover:underline max-sm:hidden">
          Zpět do nastavení
        </Link>
        <h1 className="mt-2 font-heading text-[28px] font-semibold leading-[1.1] tracking-[-0.01em] text-ink lg:text-[40px]">
          Skupiny
        </h1>
        <p className="mt-3 text-base text-ink-2">
          Recepty, které dáte skupině, uvidí všichni její členové. Do skupiny se přidává pozvánkou.
        </p>

        <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:[&>section]:mt-6">
          {skupiny.length === 0 ? (
            <p className="mt-6 rounded-sm border border-rule bg-wash p-5 text-base text-ink-2">Zatím nejste v žádné skupině.</p>
          ) : (
            <ul className="mt-6 space-y-2">
              {skupiny.map((g) => (
                <li key={g.id}>
                  <Link
                    href={`/skupiny/${g.id}`}
                    className="flex min-h-[64px] items-center gap-3 rounded-sm border border-rule bg-wash px-4 py-3 hover:border-green"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-paper">
                      <Users className="h-5 w-5 text-green" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-lg font-semibold text-ink">{g.name}</span>
                      <span className="block text-sm text-ink-3">
                        {ROLE_POPISEK[g.role]} · {g.clenu === 1 ? "1 člen" : g.clenu < 5 ? `${g.clenu} členové` : `${g.clenu} členů`}
                      </span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-ink-3" />
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <NovaSkupina muze={vlastnim < MAX_VLASTNENYCH_SKUPIN} limit={MAX_VLASTNENYCH_SKUPIN} />
        </div>
      </main>
    </div>
  );
}
