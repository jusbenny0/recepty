import type { Metadata } from "next";
import { redirect, notFound } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { AdminUserManagement } from "@/components/admin/AdminUserManagement";
import { getSessionAccess } from "@/lib/auth-access";
import { getUsers } from "@/app/actions/users";
import { db } from "@/db";
import { user as userTable } from "@/db/schema";
import { eq } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { platbyRezim } from "@/lib/platby-config";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Správa uživatelů",
};

export default async function AdminPage() {
  const { session } = await getSessionAccess();

  if (!session?.user) {
    redirect("/login");
  }

  const [currentUser] = await db
    .select({
      id: userTable.id,
      username: userTable.username,
      isAdmin: userTable.isAdmin,
      mustChangePassword: userTable.mustChangePassword,
    })
    .from(userTable)
    .where(eq(userTable.id, session.user.id))
    .limit(1);

  if (!currentUser) {
    redirect("/login");
  }

  if (currentUser.mustChangePassword) {
    redirect("/set-password");
  }

  // Non-admin -> 404 (ne 403), aby existence stránky neunikala
  if (!currentUser.isAdmin) {
    notFound();
  }

  const users = await getUsers();

  return (
    <div className="min-h-screen flex flex-col bg-paper">
      <Navbar showAddButton={true} user={session.user} />
      <main className="flex-1 max-w-5xl w-full mx-auto px-5 py-8 sm:px-10 md:py-12 space-y-8">
        <Link
          href="/recepty"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-base font-semibold text-ink-2 transition-colors hover:text-green"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Zpět na přehled</span>
        </Link>

        <div>
          <h1 className="font-heading text-[26px] font-semibold leading-tight tracking-tight text-ink md:text-[32px]">
            Správa uživatelů
          </h1>
          <p className="mt-1 text-base text-ink-2">
            Administrace uživatelských účtů a oprávnění.
          </p>
        </div>

        {platbyRezim() && <Link href="/admin/nabidka" className="inline-flex min-h-[44px] items-center text-base font-semibold text-green underline">
          Správa nabídky
        </Link>}

        <AdminUserManagement users={users} currentUserId={currentUser.id} />
      </main>
    </div>
  );
}
