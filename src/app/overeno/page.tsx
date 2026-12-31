import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, TriangleAlert } from "lucide-react";
import { AuthKarta } from "@/components/AuthKarta";
import { buttonVariants } from "@/components/ui/button";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Potvrzení e-mailu", robots: { index: false, follow: false } };

/**
 * /overeno: kam vede odkaz z e-mailu po potvrzení (Better Auth /api/auth/verify-email?…&callbackURL=/overeno).
 * Bez přihlášení (výjimka v src/proxy.ts). Chybu posílá Better Auth jako ?error=<KÓD>.
 * ?co=email = potvrzení nové adresy při změně e-mailu z /ucet.
 */
const CHYBY: Record<string, string> = {
  TOKEN_EXPIRED: "Odkaz už vypršel. Platí 24 hodin.",
  INVALID_TOKEN: "Odkaz je neplatný nebo už byl použitý.",
  USER_NOT_FOUND: "Účet k tomuto odkazu už neexistuje.",
  INVALID_USER: "Odkaz patří k jinému účtu, než ke kterému jste teď přihlášeni.",
};

export default async function OverenoPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? sp.error : null;
  const zmena = sp.co === "email";

  if (error) {
    return (
      <AuthKarta nadpis="E-mail se nepotvrdil">
        <div className="space-y-6">
          <div className="flex items-start gap-3 rounded-sm border border-danger bg-danger-wash p-4" role="alert">
            <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
            <p className="text-base text-ink">
              {CHYBY[error] ?? "Odkaz se nepodařilo použít."}{" "}
              {zmena
                ? "E-mail u účtu zůstal původní. Novou adresu můžete zadat znovu v nastavení."
                : "Požádejte o nový odkaz."}
            </p>
          </div>
          <Link href={zmena ? "/nastaveni/zabezpeceni" : "/login"} className={buttonVariants({ className: "w-full" })}>
            {zmena ? "Přejít do nastavení" : "Přejít na přihlášení"}
          </Link>
        </div>
      </AuthKarta>
    );
  }

  return (
    <AuthKarta nadpis="E-mail je potvrzený">
      <div className="space-y-6">
        <div className="flex items-start gap-3 rounded-sm border border-rule bg-paper p-4" role="status">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green" />
          <p className="text-base text-ink">
            {zmena
              ? "Nová adresa je uložená u vašeho účtu. Potvrzení vás automaticky nepřihlásilo. Můžete se jí přihlašovat a obnovit si s ní zapomenuté heslo."
              : "Adresa je ověřená. Teď se přihlaste svým heslem."}
          </p>
        </div>
        <Link href={zmena ? "/nastaveni/zabezpeceni" : "/login"} className={buttonVariants({ className: "w-full" })}>
          {zmena ? "Přejít do nastavení" : "Přejít na přihlášení"}
        </Link>
      </div>
    </AuthKarta>
  );
}
