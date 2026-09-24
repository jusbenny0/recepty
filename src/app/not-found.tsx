import type { Metadata } from "next";
import Link from "next/link";
import { UtensilsCrossed, BookOpen } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Stránka nenalezena",
};

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col bg-[#f8fafc]">
      <Navbar showAddButton={false} />

      <main className="flex-1 flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full rounded-3xl border border-slate-200/80 bg-white p-8 sm:p-12 text-center shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#f0fdf4] text-[#16a34a] border border-[#16a34a]/20 mb-5">
            <UtensilsCrossed className="h-8 w-8" />
          </div>

          <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600 mb-3">
            Chyba 404
          </span>

          <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#0f3653] tracking-tight">
            Recept nebo stránka nenalezena
          </h1>

          <p className="mt-3 text-sm text-slate-500 leading-relaxed max-w-sm mx-auto">
            Omlouváme se, ale požadovaná stránka neexistuje, recept byl smazán nebo k němu nemáte oprávnění.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href="/recepty" className="w-full sm:w-auto">
              <Button size="lg" className="w-full sm:w-auto font-bold shadow-xs gap-2 min-h-[44px]">
                <BookOpen className="h-4 w-4" />
                <span>Zpět na přehled receptů</span>
              </Button>
            </Link>
            <Link href="/login" className="w-full sm:w-auto">
              <Button variant="outline" size="lg" className="w-full sm:w-auto font-semibold min-h-[44px]">
                <span>Přihlásit se</span>
              </Button>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
