import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { RecipeForm } from "@/components/recipe/RecipeForm";
import { db } from "@/db";
import { recipes, user as userTable } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getSessionAccess } from "@/lib/auth-access";
import { getRecipeAccess, visibleRecipeCondition } from "@/lib/recipe-access";
import { compareRecipeTitles } from "@/lib/utils";
import { tagKey } from "@/lib/tag-labels";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Upravit recept",
};

export default async function EditRecipePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: rawId } = await params;
  const id = parseInt(rawId, 10);

  if (isNaN(id)) {
    notFound();
  }

  const { session } = await getSessionAccess();
  if (!session?.user) {
    redirect("/login");
  }

  const [recipe] = await db
    .select()
    .from(recipes)
    .where(eq(recipes.id, id));

  if (!recipe) {
    notFound();
  }

  const [currentUser] = await db
    .select({
      id: userTable.id,
      isAdmin: userTable.isAdmin,
      mustChangePassword: userTable.mustChangePassword,
    })
    .from(userTable)
    .where(eq(userTable.id, session.user.id))
    .limit(1);

  if (currentUser?.mustChangePassword) {
    redirect("/set-password");
  }

  const access = await getRecipeAccess(recipe, { id: session.user.id, isAdmin: currentUser?.isAdmin });

  // If private recipe and user is not author, editor or admin, return 404
  if (!access.canView) {
    notFound();
  }

  // If user is not authorized to edit, redirect to recipe detail
  if (!access.canEdit) {
    redirect(`/recepty/${id}`);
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

  return (
    <div className="min-h-screen flex flex-col bg-paper">
      <Navbar showAddButton={false} user={session.user} showRandom={false} />
      <main className="flex-1 w-full px-5 py-8 sm:px-10 md:py-12">
        <RecipeForm initialData={recipe} existingTags={existingTags} canChangeVisibility={access.canChangeVisibility} />
      </main>
    </div>
  );
}
