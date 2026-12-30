import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { RecipeForm } from "@/components/recipe/RecipeForm";
import { db } from "@/db";
import { recipes, userFavorites, user as userTable } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { getSessionAccess } from "@/lib/auth-access";
import { getRecipeAccess, visibleRecipeCondition } from "@/lib/recipe-access";
import { groupChoicesFor, groupIdForRecipe } from "@/lib/skupiny";
import { compareRecipeTitles } from "@/lib/utils";
import { tagKey } from "@/lib/tag-labels";
import { listPhotos } from "@/lib/recipe-photos";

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

  // Recept, který účet nevidí (soukromý cizí, skupina, kde není členem): 404
  if (!access.canView) {
    notFound();
  }

  // If user is not authorized to edit, redirect to recipe detail
  if (!access.canEdit) {
    redirect(`/recepty/${id}`);
  }

  // Oblíbené je u každého účtu zvlášť (user_favorites); sloupec recipes.is_favorite se nepoužívá a je vždy false.
  // Formulář tuhle hodnotu při uložení posílá zpět, takže se sloupcem by úprava oblíbené smazala.
  const [favorite] = await db
    .select({ id: userFavorites.id })
    .from(userFavorites)
    .where(and(eq(userFavorites.userId, session.user.id), eq(userFavorites.recipeId, id)))
    .limit(1);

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
  // D2/D5: skupiny autora receptu (ne toho, kdo upravuje: admin může upravovat cizí recept); vybraná = skupina receptu
  const ownerGroups = access.canChangeVisibility ? await groupChoicesFor(recipe.user_id) : [];
  const recipeGroupId = ownerGroups.length > 0 ? await groupIdForRecipe(recipe.user_id, recipe.group_id) : null;

  return (
    <div className="min-h-screen flex flex-col bg-paper">
      <Navbar showAddButton={false} user={session.user} showRandom={false} phone="none" />
      <main className="flex-1 w-full px-4 pb-8 sm:px-10 sm:pt-8 md:py-12">
        <RecipeForm
          initialData={{ ...recipe, is_favorite: Boolean(favorite), photos: await listPhotos(id) }}
          existingTags={existingTags}
          canChangeVisibility={access.canChangeVisibility}
          groups={ownerGroups}
          initialGroupId={recipeGroupId}
        />
      </main>
    </div>
  );
}
