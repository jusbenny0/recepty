import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { Navbar } from "@/components/Navbar";
import { Dvoufazove } from "@/components/Dvoufazove";
import { turnstileSiteKey, turnstileZapnuty } from "@/lib/turnstile";
import { UcetForm } from "@/components/UcetForm";
import { getSessionAccess } from "@/lib/auth-access";
import { emailyZapnute, maSkutecnyEmail } from "@/lib/email";
import { listMyGroups } from "@/lib/skupiny";
import { db } from "@/db";
import { user as userTable } from "@/db/schema";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Můj účet" };

/**
 * /ucet (D4): profil. Uživatelské jméno, e-mail (doplnit / změnit přes odkaz na novou adresu) a změna hesla.
 * Vymyšlená adresa `<jméno>@recepty.local` se nezobrazuje, účet bere jako „bez e-mailu“.
 */
export default async function UcetPage() {
  const { session } = await getSessionAccess();
  if (!session?.user) redirect("/login");

  const [u] = await db
    .select({
      username: userTable.username,
      displayUsername: userTable.displayUsername,
      name: userTable.name,
      email: userTable.email,
      twoFactorEnabled: userTable.twoFactorEnabled,
    })
    .from(userTable)
    .where(eq(userTable.id, session.user.id))
    .limit(1);
  if (!u) redirect("/login");

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <Navbar showAddButton={false} user={session.user} />
      <main className="mx-auto w-full max-w-[640px] flex-1 px-5 py-6 lg:px-10 lg:py-10">
        <h1 className="font-heading text-[28px] font-semibold leading-[1.1] tracking-[-0.01em] text-ink lg:text-[40px]">
          Můj účet
        </h1>
        <UcetForm
          dvoufazove={<Dvoufazove zapnuto={u.twoFactorEnabled} siteKey={turnstileZapnuty() ? turnstileSiteKey() : null} />}
          jmeno={u.displayUsername || u.username || u.name}
          prihlasovaciJmeno={u.username}
          email={maSkutecnyEmail(u.email) ? u.email : null}
          emailyZapnute={emailyZapnute()}
          skupiny={(await listMyGroups(session.user.id)).map((g) => g.name)}
        />
      </main>
    </div>
  );
}
