import { redirect } from "next/navigation";
import Link from "next/link";
import { Plus, BookOpen } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { RecipeGrid } from "@/components/recipe/RecipeGrid";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { recipes, recipeVariations, stickyNotes, userFavorites } from "@/db/schema";
import { eq, sql, desc, or, and } from "drizzle-orm";
import { getSessionAccess } from "@/lib/auth-access";

export const dynamic = "force-dynamic";

export default async function RecipesPage() {
  const { session } = await getSessionAccess();
  if (!session?.user) {
    redirect("/login");
  }

  const visibilityCondition = or(
    eq(recipes.visibility, "public"),
    eq(recipes.user_id, session.user.id)
  );

  const isFavExpr = sql<boolean>`case when ${userFavorites.id} is not null then true else false end`;
  const isFavOrderExpr = sql`case when ${userFavorites.id} is not null then 1 else 0 end`;

  const userFavJoinCondition = and(
    eq(recipes.id, userFavorites.recipeId),
    eq(userFavorites.userId, session.user.id)
  );

  const recipeList = await db
    .select({
      id: recipes.id,
      title: recipes.title,
      description: recipes.description,
      photo_key: recipes.photo_key,
      tags: recipes.tags,
      servings: recipes.servings,
      is_favorite: isFavExpr,
      user_id: recipes.user_id,
      visibility: recipes.visibility,
      notes_count: sql<number>`cast(count(${stickyNotes.id}) as int)`,
      variations_count: sql<number>`(select count(*)::int from ${recipeVariations} where ${recipeVariations.recipe_id} = ${recipes.id})`,
      first_variation_id: sql<number | null>`(select ${recipeVariations.id} from ${recipeVariations} where ${recipeVariations.recipe_id} = ${recipes.id} order by ${recipeVariations.sort_order}, ${recipeVariations.created_at}, ${recipeVariations.id} limit 1)`,
    })
    .from(recipes)
    .leftJoin(stickyNotes, eq(recipes.id, stickyNotes.recipe_id))
    .leftJoin(userFavorites, userFavJoinCondition)
    .where(visibilityCondition)
    .groupBy(recipes.id, userFavorites.id)
    .orderBy(desc(isFavOrderExpr), desc(recipes.created_at));

  return (
    <div className="min-h-screen flex flex-col bg-[#f8fafc]">
      <Navbar showAddButton={true} user={session.user} />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Hero Banner: gentle linear gradient #f0fdf4 -> #f8fafc with subtle rice/dot pattern */}
        <section className="relative overflow-hidden rounded-3xl border border-[#4ade80]/30 bg-gradient-to-b from-[#f0fdf4] to-[#f8fafc] p-6 sm:p-8 shadow-xs">
          <div
            className="pointer-events-none absolute inset-0 opacity-40"
            style={{
              backgroundImage:
                "radial-gradient(circle, rgba(74, 222, 128, 0.22) 1.2px, transparent 1.2px)",
              backgroundSize: "18px 18px",
            }}
          />
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#dcfce7] px-3 py-1 text-xs font-bold text-[#15803d] border border-[#bbf7d0]">
                <BookOpen className="h-3.5 w-3.5" />
                <span>Rodinná kuchařka</span>
              </span>
              <h1 className="font-heading text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[#0f3653] tracking-tight">
                Všechny recepty
              </h1>
              <p className="text-sm sm:text-base text-slate-600 max-w-xl">
                Prohlížejte, vařte a zapisujte své oblíbené rodinné variace pokrmů.
              </p>
            </div>
            <div className="shrink-0 flex items-center gap-3">
              <Link href="/recepty/novy">
                <Button size="default" className="shadow-xs gap-1.5 font-bold">
                  <Plus className="h-4 w-4 stroke-[2.5]" />
                  <span>Přidat recept</span>
                </Button>
              </Link>
            </div>
          </div>
        </section>

        <RecipeGrid
          initialRecipes={recipeList}
          currentUserId={session.user.id}
        />
      </main>
    </div>
  );
}
