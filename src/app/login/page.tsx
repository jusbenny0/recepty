import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/LoginForm";
import { getSessionAccess } from "@/lib/auth-access";
import { googleZapnuty } from "@/lib/google";
import { bezpecnyNavrat } from "@/lib/navrat";
import { db } from "@/db";
import { user as userTable } from "@/db/schema";
import { eq } from "drizzle-orm";
import { registraceOtevrena } from "@/lib/registrace";
import { turnstileSiteKey, turnstileZapnuty } from "@/lib/turnstile";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Přihlášení",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ navrat?: string | string[] }> }) {
  const { session } = await getSessionAccess();

  if (session?.user) {
    let mustChangePassword = false;

    try {
      const [u] = await db
        .select({ mustChangePassword: userTable.mustChangePassword })
        .from(userTable)
        .where(eq(userTable.id, session.user.id))
        .limit(1);

      if (u) {
        mustChangePassword = Boolean(u.mustChangePassword);
      }
    } catch (e) {
      console.error("Nepodařilo se ověřit stav uživatele:", e);
    }

    const sp = await searchParams;
    const navrat = bezpecnyNavrat(typeof sp.navrat === "string" ? sp.navrat : null);
    redirect(mustChangePassword ? "/set-password" : navrat ?? "/recepty");
  }

  return (
    <Suspense fallback={<div className="min-h-screen bg-paper" />}>
      <LoginForm
        registrace={registraceOtevrena()}
        google={googleZapnuty()}
        turnstileSiteKey={turnstileZapnuty() ? turnstileSiteKey() : null}
      />
    </Suspense>
  );
}
