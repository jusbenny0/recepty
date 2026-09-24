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
    <div className="min-h-screen flex flex-col bg-[#f8fafc]">
      <Navbar showAddButton={true} user={session.user} />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="space-y-6">
          <Link
            href="/recepty"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-[#0f3653] min-h-[44px] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Zpět na přehled</span>
          </Link>

          <div>
            <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#0f3653] tracking-tight">
              Správa uživatelů
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Administrace uživatelských účtů a oprávnění.
            </p>
          </div>

          <AdminUserManagement users={users} currentUserId={currentUser.id} />
        </div>
      </main>
    </div>
  );
}
