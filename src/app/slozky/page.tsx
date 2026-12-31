import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { NovaSlozka } from "@/components/slozky/Formulare";
import { getSessionAccess } from "@/lib/auth-access";
import { viewerFromUserId } from "@/lib/recipe-access";
import { listCollections } from "@/lib/slozky";
import { platnost } from "./platnost";

export const dynamic = "force-dynamic";
export const metadata = { title: "Složky" };

export default async function SlozkyPage() {
  const { session } = await getSessionAccess();
  if (!session?.user) redirect("/login");
  const folders = await listCollections(await viewerFromUserId(session.user.id));
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <Navbar showAddButton={false} user={session.user} />
      <main className="mx-auto w-full max-w-[640px] flex-1 px-5 py-6 lg:px-10 lg:py-10">
        <Link href="/ucet" className="inline-flex min-h-[44px] items-center font-semibold text-green hover:underline">Zpět na Můj účet</Link>
        <h1 className="mt-2 font-heading text-[28px] font-semibold lg:text-[40px]">Složky</h1>
        <p className="mt-3 text-ink-2">Vyberte recepty a pozvěte ostatní. Mohou podle nich vařit. Úpravy zůstanou na vás.</p>
        {[true, false].map(manager => {
          const list = folders.filter(f => f.manager === manager);
          return (
            <section key={String(manager)} className="mt-6">
              <h2 className="mb-3 font-heading text-xl font-semibold">{manager ? "Moje složky" : "Mám přístup"}</h2>
              {!list.length && <p className="text-ink-2">{manager ? "Zatím nemáte vlastní složku." : "Zatím jste nepřijala žádnou pozvánku."}</p>}
              <ul className="divide-y divide-rule rounded-sm bg-wash">
                {list.map(f => (
                  <li key={f.id}>
                    <Link href={`/slozky/${f.id}`} className="flex min-h-12 items-center justify-between gap-3 p-4 hover:text-green">
                      <span className="min-w-0 break-words">
                        <span className="block font-semibold">{f.name}</span>
                        {!manager && <span className="text-ink-2">{platnost(f)}</span>}
                      </span>
                      <ChevronRight className="h-5 w-5 shrink-0" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        <NovaSlozka />
      </main>
    </div>
  );
}
