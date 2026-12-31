import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthKarta } from "@/components/AuthKarta";
import { Prijmout } from "@/components/slozky/Formulare";
import { getSessionAccess } from "@/lib/auth-access";
import { previewCollectionInvite } from "@/lib/slozky";
import { datum } from "@/app/slozky/platnost";

export const dynamic = "force-dynamic";
export const metadata = { title: "Pozvánka do složky", robots: { index: false, follow: false } };

export default async function PozvankaPage({ params }: { params: Promise<{ token: string }> }) {
  const { session } = await getSessionAccess();
  if (!session?.user) redirect("/login");
  const { token } = await params;
  const inv = await previewCollectionInvite(token);
  const back = <Link className="inline-flex min-h-11 items-center font-semibold text-green hover:underline" href="/slozky">Zpět na Složky</Link>;
  if (!inv) return <AuthKarta nadpis="Pozvánka neplatí" popis="Požádejte o novou pozvánku.">{back}</AuthKarta>;
  return (
    <AuthKarta nadpis={`Složka ${inv.name}`} popis="Recepty ve složce si můžete prohlížet a vařit podle nich.">
      <div className="space-y-4">
        <p>{inv.access_days ? `Počet dní přístupu od přijetí pozvánky je ${inv.access_days}.` : "Pozvánka délku přístupu neomezuje."}</p>
        {inv.available_until && <p>Složka je dostupná do {datum(inv.available_until)}.</p>}
        <Prijmout token={token} />
        {back}
      </div>
    </AuthKarta>
  );
}
