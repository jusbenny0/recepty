import { nastaveniUctu } from "@/lib/nastaveni";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { RecipeForm } from "@/components/recipe/RecipeForm";
import { getSessionAccess } from "@/lib/auth-access";
import { groupChoicesFor } from "@/lib/skupiny";
import { db } from "@/db";
import { user as userTable } from "@/db/schema";
import { eq } from "drizzle-orm";
import { listTags } from "@/lib/stitky";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Nový recept",
};

export default async function NewRecipePage() {
  const { session } = await getSessionAccess();

  if (!session?.user) {
    redirect("/login");
  }

  const [currentUser] = await db
    .select({ mustChangePassword: userTable.mustChangePassword })
    .from(userTable)
    .where(eq(userTable.id, session.user.id))
    .limit(1);

  if (currentUser?.mustChangePassword) {
    redirect("/set-password");
  }

  const [existingTags, prefs] = await Promise.all([listTags(session.user), nastaveniUctu(session.user.id)]);
  const myGroups = await groupChoicesFor(session.user.id);

  return (
    <div className="min-h-screen flex flex-col bg-paper">
      <Navbar showAddButton={false} user={session.user} showRandom={false} phone="none" />
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 pb-8 sm:px-5 sm:pt-8 lg:px-10 md:py-12">
        <RecipeForm existingTags={existingTags} groups={myGroups} initialGroupId={prefs.group_id} defaultServings={prefs.servings} />
      </main>
    </div>
  );
}
