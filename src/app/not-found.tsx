import type { Metadata } from "next";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { getSessionAccess } from "@/lib/auth-access";

export const metadata: Metadata = {
  title: "Stránka nenalezena",
};

export default async function NotFound() {
  // Přihlášený (smazaný recept, cizí soukromý) má v liště vidět své akce, ne „Přihlásit“.
  const { session } = await getSessionAccess();
  return (
    <div className="min-h-screen flex flex-col bg-paper">
      <Navbar showAddButton={false} user={session?.user} />

      <main className="flex-1 flex items-center justify-center px-5 py-20">
        <div className="w-full max-w-md rounded-sm bg-wash p-8 text-center sm:p-10">
          <h1 className="font-heading text-[26px] font-semibold leading-tight text-ink md:text-[32px]">
            Tenhle recept tu není
          </h1>
          <p className="mt-3 text-base text-ink-2">
            Stránka neexistuje, recept byl smazán nebo k němu nemáte oprávnění.
          </p>
          <div className="mt-8">
            <Link href="/recepty">
              <Button>Zpět na recepty</Button>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
