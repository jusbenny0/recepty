import type { Metadata } from "next";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { AuthKarta } from "@/components/AuthKarta";
import { ResetHeslaForm } from "@/components/ResetHeslaForm";
import { buttonVariants } from "@/components/ui/button";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Nové heslo", robots: { index: false, follow: false } };

/**
 * /reset-hesla?token=…: nové heslo z odkazu v e-mailu (Better Auth /api/auth/reset-password/<token>?callbackURL=/reset-hesla
 * sem přesměruje s ?token=, neplatný nebo prošlý odkaz s ?error=INVALID_TOKEN). Bez přihlášení (výjimka v src/proxy.ts).
 */
export default async function ResetHeslaPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" && /^[A-Za-z0-9_-]{10,200}$/.test(sp.token) ? sp.token : null;

  if (!token || sp.error) {
    return (
      <AuthKarta nadpis="Odkaz už neplatí">
        <div className="space-y-6">
          <div className="flex items-start gap-3 rounded-sm border border-danger bg-danger-wash p-4" role="alert">
            <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
            <p className="text-base text-ink">
              Odkaz na nové heslo vypršel (platí hodinu), už byl použitý, nebo je neúplný. Požádejte o nový.
            </p>
          </div>
          <Link href="/zapomenute-heslo" className={buttonVariants({ className: "w-full" })}>
            Požádat o nový odkaz
          </Link>
        </div>
      </AuthKarta>
    );
  }

  return (
    <AuthKarta nadpis="Nové heslo" popis="Zvolte si nové heslo. Potom se s ním přihlásíte na všech zařízeních.">
      <ResetHeslaForm token={token} />
    </AuthKarta>
  );
}
