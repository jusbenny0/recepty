import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CookingPot } from "lucide-react";
import { RegistraceForm } from "@/components/RegistraceForm";
import { buttonVariants } from "@/components/ui/button";
import { getSessionAccess } from "@/lib/auth-access";
import { googleZapnuty } from "@/lib/google";
import { registraceOtevrena } from "@/lib/registrace";
import { turnstileSiteKey, turnstileZapnuty } from "@/lib/turnstile";

// D7: vypínač a klíč Turnstile se čtou za běhu.
export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Založit účet",
};

export default async function RegistracePage() {
  const { session } = await getSessionAccess();
  if (session?.user) redirect("/recepty");

  if (!registraceOtevrena()) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-paper px-5 py-14">
        <div className="w-full max-w-[400px] rounded-sm border border-rule bg-wash p-6 text-center sm:p-9">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-sm bg-green">
            <CookingPot className="h-6 w-6 text-white" strokeWidth={1.75} />
          </span>
          <h1 className="mt-3 font-heading text-[26px] font-semibold leading-tight text-ink">Registrace zatím není otevřená</h1>
          <p className="mt-3 text-base text-ink-2">Účty zatím zakládá správce. Pokud účet máte, přihlaste se.</p>
          <Link href="/login" className={buttonVariants({ className: "mt-7 w-full" })}>
            Na přihlášení
          </Link>
        </div>
      </div>
    );
  }

  return (
    <Suspense fallback={<div className="min-h-screen bg-paper" />}>
      <RegistraceForm
        google={googleZapnuty()}
        turnstileSiteKey={turnstileZapnuty() ? turnstileSiteKey() : null}
      />
    </Suspense>
  );
}
