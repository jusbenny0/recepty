import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { RecipeForm } from "@/components/recipe/RecipeForm";
import { db } from "@/db";
import { recipes, user as userTable } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getSessionAccess } from "@/lib/auth-access";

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

  const isOwner = recipe.user_id === session.user.id;
  const isAdmin = Boolean(currentUser?.isAdmin);

  // If private recipe and user is not author or admin, return 404
  if (recipe.visibility === "private" && !isOwner && !isAdmin) {
    notFound();
  }

  // If user is not authorized to edit, redirect to recipe detail
  if (!isOwner && !isAdmin) {
    redirect(`/recepty/${id}`);
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#f8fafc]">
      <Navbar showAddButton={false} user={session.user} />
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <RecipeForm initialData={recipe} />
      </main>
    </div>
  );
}
