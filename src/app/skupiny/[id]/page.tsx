import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { SkupinaSprava } from "@/components/skupiny/SkupinaSprava";
import { getSessionAccess } from "@/lib/auth-access";
import { emailyZapnute } from "@/lib/email";
import { getGroupForMember, listActiveInvites, listMembers, POZVANKA_PLATNOST_DNI, SkupinaChyba } from "@/lib/skupiny";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Skupina" };

const datum = (iso: string) =>
  new Date(iso).toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric", year: "numeric", timeZone: "Europe/Prague" });

/** /skupiny/[id] (D5, PRODUKCE.md kap. 4): členové, pozvat, aktivní pozvánky, přejmenovat, odejít, smazat. Jen pro členy (jinak 404). */
export default async function SkupinaPage({ params }: { params: Promise<{ id: string }> }) {
  const { session } = await getSessionAccess();
  if (!session?.user) redirect("/login");
  const raw = (await params).id;
  if (!/^\d{1,9}$/.test(raw)) notFound();
  const id = Number(raw);

  let skupina;
  try {
    skupina = await getGroupForMember(id, session.user.id);
  } catch (err) {
    if (err instanceof SkupinaChyba) notFound();
    throw err;
  }
  const spravce = skupina.mojeRole !== "member";
  const [clenove, pozvanky] = await Promise.all([listMembers(id), spravce ? listActiveInvites(id) : Promise.resolve([])]);

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <Navbar showAddButton={false} user={session.user} />
      <main className="mx-auto w-full max-w-[640px] flex-1 px-5 py-6 lg:px-10 lg:py-10">
        <SkupinaSprava
          skupina={{ id: skupina.id, name: skupina.name, rodina: skupina.rodina }}
          mojeRole={skupina.mojeRole}
          mojeId={session.user.id}
          clenove={clenove.map((c) => ({ id: c.id, jmeno: c.jmeno, role: c.role }))}
          pozvanky={pozvanky.map((p) => ({
            id: p.id,
            email: p.email,
            role: p.role,
            maxUses: p.maxUses,
            uses: p.uses,
            platiDo: datum(p.expiresAt),
          }))}
          emailyZapnute={emailyZapnute()}
          platnostDni={POZVANKA_PLATNOST_DNI}
        />
      </main>
    </div>
  );
}
