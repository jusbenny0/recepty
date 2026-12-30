import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { RecipeForm } from "@/components/recipe/RecipeForm";
import { getSessionAccess } from "@/lib/auth-access";
import { visibleRecipeCondition } from "@/lib/recipe-access";
import { groupChoicesFor } from "@/lib/skupiny";
import { db } from "@/db";
import { recipes, user as userTable } from "@/db/schema";
import { eq } from "drizzle-orm";
import { compareRecipeTitles } from "@/lib/utils";
import { tagKey } from "@/lib/tag-labels";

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

  const visibilityCondition = visibleRecipeCondition(session.user.id);

  const tagRows = await db
    .select({ tags: recipes.tags })
    .from(recipes)
    .where(visibilityCondition);

  const tagSet = new Set<string>();
  for (const row of tagRows) {
    for (const tag of row.tags ?? []) {
      const key = tagKey(tag);
      if (key) tagSet.add(key);
    }
  }
  const existingTags = Array.from(tagSet).sort(compareRecipeTitles);
  // D2/D5: „Jen já / <skupina>“ podle skupin autora (bez skupiny jen soukromý); výchozí skupina = poslední použitá, jinak Rodina
  const myGroups = await groupChoicesFor(session.user.id);

  return (
    <div className="min-h-screen flex flex-col bg-paper">
      <Navbar showAddButton={false} user={session.user} showRandom={false} phone="none" />
      <main className="flex-1 w-full px-4 pb-8 sm:px-10 sm:pt-8 md:py-12">
        <RecipeForm existingTags={existingTags} groups={myGroups} initialGroupId={myGroups[0]?.id ?? null} />
      </main>
    </div>
  );
}
