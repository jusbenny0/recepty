import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SetPasswordForm } from "@/components/SetPasswordForm";
import { getSessionAccess } from "@/lib/auth-access";
import { db } from "@/db";
import { user as userTable } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Nastavení hesla",
};

export default async function SetPasswordPage() {
  const { session } = await getSessionAccess();

  if (!session?.user) {
    redirect("/login");
  }

  const [u] = await db
    .select({
      id: userTable.id,
      username: userTable.username,
      displayUsername: userTable.displayUsername,
      mustChangePassword: userTable.mustChangePassword,
    })
    .from(userTable)
    .where(eq(userTable.id, session.user.id));

  if (!u) {
    redirect("/login");
  }

  if (!u.mustChangePassword) {
    redirect("/recepty");
  }

  return <SetPasswordForm username={u.displayUsername || u.username || ""} />;
}
