import { nastaveniUctu } from "@/lib/nastaveni";
import { redirect } from "next/navigation";
import { PravniOdkazy } from "@/components/PravniOdkazy";
import { Navbar, RecipeTagProvider } from "@/components/Navbar";
import { RecipeGrid } from "@/components/recipe/RecipeGrid";
import { db } from "@/db";
import { recipes, recipeVariations, stickyNotes, userFavorites, user as userTable } from "@/db/schema";
import { eq, sql, desc, and } from "drizzle-orm";
import { getSessionAccess } from "@/lib/auth-access";
import { notesCondition, visibleRecipeCondition, viewerFromUserId } from "@/lib/recipe-access";
import { groupChoicesFor } from "@/lib/skupiny";
import { countTrash } from "@/lib/trash";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { visibleSections, listTags, tagChoices } from "@/lib/stitky";
import { getCookingInfo } from "@/lib/cooking";

export const dynamic = "force-dynamic";

function pluralRecepty(count: number): string {
  if (count === 1) return "1 recept";
  if (count >= 2 && count <= 4) return `${count} recepty`;
  return `${count} receptů`;
}

export default async function RecipesPage() {
  const { session } = await getSessionAccess();
  if (!session?.user) {
    redirect("/login");
  }

  const visibilityCondition = visibleRecipeCondition(session.user.id);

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
      photo_placeholder: recipes.photo_placeholder,
      ingredients: recipes.ingredients,
      tags: recipes.tags,
      servings: recipes.servings,
      is_favorite: isFavExpr,
      user_id: recipes.user_id,
      visibility: recipes.visibility,
      notes_count: sql<number>`cast(count(${stickyNotes.id}) as int)`,
      variations_count: sql<number>`(select count(*)::int from ${recipeVariations} where ${recipeVariations.recipe_id} = ${recipes.id})`,
      first_variation_id: sql<number | null>`(select ${recipeVariations.id} from ${recipeVariations} where ${recipeVariations.recipe_id} = ${recipes.id} order by ${recipeVariations.sort_order}, ${recipeVariations.created_at}, ${recipeVariations.id} limit 1)`,
      // E1: moje nejnovější kopie tohoto receptu (originál v seznamu zůstává, jen označený)
      my_copy_id: sql<number | null>`(select cp.id from ${recipes} cp where cp.copied_from = ${recipes.id} and cp.user_id = ${session.user.id} and cp.deleted_at is null order by cp.created_at desc, cp.id desc limit 1)`,
      // D6: po smazání účtu autora snímek jména (recipes.author_name)
      owner_name: sql<string | null>`coalesce(${userTable.displayUsername}, ${userTable.username}, ${recipes.author_name})`,
    })
    .from(recipes)
    .leftJoin(stickyNotes, and(eq(recipes.id, stickyNotes.recipe_id), notesCondition(session.user.id)))
    .leftJoin(userFavorites, userFavJoinCondition)
    .leftJoin(userTable, eq(recipes.user_id, userTable.id))
    .where(visibilityCondition)
    .groupBy(recipes.id, userFavorites.id, userTable.displayUsername, userTable.username)
    .orderBy(desc(isFavOrderExpr), desc(recipes.created_at));

  // Odkaz na Koš v patičce přehledu, jen když v něm něco je (vlastní recepty, správce všechny)
  const trashCount = await countTrash(await viewerFromUserId(session.user.id));

  // „vařeno nedávno“ u receptů v ochranné lhůtě (plán 5.5)
  const cooking = await getCookingInfo(recipeList.map((r) => r.id), session.user.id, new Date());
  const listWithCooking = recipeList.map((r) => ({ ...r, cooked_recently: cooking.get(r.id)?.in_cooldown ?? false }));

  // D5: filtr „ze skupin“ nese název jediné skupiny (Rodina), při víc skupinách obecně „Skupiny“
  const myGroups = await groupChoicesFor(session.user.id);
  const groupFilterLabel = myGroups.length === 1 ? myGroups[0].name : "Skupiny";
  const [sections, tags, choices, prefs] = await Promise.all([
    visibleSections(session.user.id), listTags(session.user), tagChoices(session.user), nastaveniUctu(session.user.id),
  ]);
  const sidebarRecipes = recipeList.map((r) => ({
    id: r.id,
    title: r.title,
    photo_key: r.photo_key,
    tags: r.tags,
    is_favorite: Boolean(r.is_favorite),
    visibility: r.visibility,
  }));

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <RecipeTagProvider>
      <Navbar showAddButton={true} user={session.user} sidebarRecipes={sidebarRecipes} groupFilterLabel={groupFilterLabel} showRandom={false} phone="bar" />
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 pb-6 pt-0 sm:px-5 sm:py-6 lg:px-10 lg:py-10">
        <RecipeGrid
          timerSound={prefs.timer_sound}
          sections={sections}
          tags={tags}
          choices={choices}
          initialRecipes={listWithCooking}
          currentUserId={session.user.id}
          heading={
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <h1 className="font-heading text-[28px] font-semibold leading-[1.1] tracking-[-0.01em] text-ink lg:text-[40px]">
                Naše recepty
              </h1>
              <p className="text-base text-ink-3">{pluralRecepty(recipeList.length)}</p>
            </div>
          }
        />
        <footer className="mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-rule pt-5 text-base text-ink-3">
          {trashCount > 0 ? (
            <Link
              href="/kos"
              className="inline-flex min-h-[44px] items-center gap-2 font-semibold text-ink-2 underline underline-offset-4 hover:text-ink"
            >
              <Trash2 className="h-5 w-5" aria-hidden="true" />
              <span>Koš ({trashCount})</span>
            </Link>
          ) : (
            <span />
          )}
          {/* D6: podmínky a soukromí */}
          <PravniOdkazy />
        </footer>
      </main>
      </RecipeTagProvider>
    </div>
  );
}
