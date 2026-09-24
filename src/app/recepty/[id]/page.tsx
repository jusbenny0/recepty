import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { db } from "@/db";
import { recipes, stickyNotes, userFavorites, user as userTable } from "@/db/schema";
import { eq, and, asc } from "drizzle-orm";
import { RecipeDetailView } from "@/components/recipe/RecipeDetailView";
import { getSessionAccess } from "@/lib/auth-access";
import { getPhotoUrl } from "@/lib/photo-utils";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id: rawId } = await params;
  const id = parseInt(rawId, 10);
  if (isNaN(id)) {
    return { title: "Recept nenalezen" };
  }

  const [recipe] = await db
    .select({
      id: recipes.id,
      title: recipes.title,
      description: recipes.description,
      photo_key: recipes.photo_key,
    })
    .from(recipes)
    .where(eq(recipes.id, id));

  if (!recipe) {
    return { title: "Recept nenalezen" };
  }

  const photoUrl = getPhotoUrl(recipe.photo_key);

  return {
    title: recipe.title,
    description: recipe.description || `Recept na ${recipe.title} v rodinném receptáři`,
    openGraph: {
      title: `${recipe.title} | Receptář`,
      description: recipe.description || `Recept na ${recipe.title} v rodinném receptáři`,
      images: [
        {
          url: photoUrl,
          alt: recipe.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${recipe.title} | Receptář`,
      description: recipe.description || `Recept na ${recipe.title} v rodinném receptáři`,
      images: [photoUrl],
    },
  };
}

export default async function RecipeDetailPage({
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
  let isOwner = false;
  let isAdmin = false;
  let isFavorite = false;

  if (session?.user) {
    const [u] = await db
      .select({ id: userTable.id, isAdmin: userTable.isAdmin })
      .from(userTable)
      .where(eq(userTable.id, session.user.id))
      .limit(1);

    if (u) {
      isAdmin = Boolean(u.isAdmin);
      isOwner = recipe.user_id === u.id;
    }

    const [fav] = await db
      .select({ id: userFavorites.id })
      .from(userFavorites)
      .where(and(eq(userFavorites.userId, session.user.id), eq(userFavorites.recipeId, id)))
      .limit(1);

    isFavorite = Boolean(fav);
  }

  // Private recipe: only owner or admin can view; everyone else gets 404
  if (recipe.visibility === "private" && !isOwner && !isAdmin) {
    notFound();
  }

  const canEdit = isOwner || isAdmin;
  const canManageNotes = isOwner || isAdmin;

  // Sticky notes: only owner and admin can view notes
  let notes: (typeof stickyNotes.$inferSelect)[] = [];
  if (canManageNotes) {
    notes = await db
      .select()
      .from(stickyNotes)
      .where(eq(stickyNotes.recipe_id, id))
      .orderBy(asc(stickyNotes.sort_order), asc(stickyNotes.id));
  }

  return (
    <RecipeDetailView
      recipe={{
        ...recipe,
        is_favorite: isFavorite,
      }}
      notes={notes}
      canEdit={canEdit}
      canManageNotes={canManageNotes}
      isLoggedIn={Boolean(session?.user)}
    />
  );
}
