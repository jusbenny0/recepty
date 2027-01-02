import { canReadNotes } from "@/lib/recipe-access";
import { zeSnimku } from "@/lib/recipe-editors";
import { nastaveniUctu } from "@/lib/nastaveni";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { drizzle } from "drizzle-orm/node-postgres";
import { recipes, recipeVariations, stickyNotes, userFavorites, user as userTable } from "@/db/schema";
import { eq, and, asc, isNull } from "drizzle-orm";
import { RecipeDetailView } from "@/components/recipe/RecipeDetailView";
import { getSessionAccess } from "@/lib/auth-access";
import { getPhotoUrl } from "@/lib/photo-utils";
import { listPhotos } from "@/lib/recipe-photos";
import { getCookingInfo, pragueDate } from "@/lib/cooking";
import { getShareInfo } from "@/lib/shares";
import { qrSvg } from "@/lib/qr";
import { resolveAuthBaseUrl } from "@/lib/auth-origins";
import { getRecipeAccess, viewerFromUserId } from "@/lib/recipe-access";
import { groupName } from "@/lib/skupiny";
import { getCopiedFrom, getMyCopyId, listEditors } from "@/lib/recipe-editors";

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

  const { session } = await getSessionAccess();
  return await zeSnimku(async client => {
    const db = drizzle(client);
    const [recipe] = await db
      .select({
        id: recipes.id,
        title: recipes.title,
        description: recipes.description,
        photo_key: recipes.photo_key,
        user_id: recipes.user_id,
        visibility: recipes.visibility,
        group_id: recipes.group_id,
        deleted_at: recipes.deleted_at,
      })
      .from(recipes)
      .where(and(eq(recipes.id, id), isNull(recipes.deleted_at)));

    // Recept v Koši: název ani fotku neprozrazovat
    if (!recipe) {
      return { title: "Recept nenalezen" };
    }
    // D2: název, popis ani fotku nesmí <head> prozradit nikomu, kdo recept nevidí (cizí soukromý, cizí skupina)
    const access = session?.user ? await getRecipeAccess(recipe, await viewerFromUserId(session.user.id, client), client) : null;
    if (!access?.canView) {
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
  });
}

export default async function RecipeDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ v?: string }>;
}) {
  const { id: rawId } = await params;
  const requestedVariationId = Number.parseInt((await searchParams).v ?? "", 10);
  const id = parseInt(rawId, 10);

  if (isNaN(id)) {
    notFound();
  }

  const { session } = await getSessionAccess();
  if (!session?.user) {
    redirect("/login");
  }

  return await zeSnimku(async client => {
    const db = drizzle(client);
    const [recipe] = await db
      .select()
      .from(recipes)
      .where(eq(recipes.id, id));

    if (!recipe) {
      notFound();
    }
    let isFavorite = false;
    const [u] = await db
      .select({ id: userTable.id, isAdmin: userTable.isAdmin })
      .from(userTable)
      .where(eq(userTable.id, session.user.id))
      .limit(1);
    const viewer = { id: session.user.id, isAdmin: Boolean(u?.isAdmin) };
    const access = await getRecipeAccess(recipe, viewer, client);
    const { isOwner, isAdmin } = access;

    // Recept v Koši: vlastník a admin ho najdou v Koši, ostatní dostanou 404
    if (access.isDeleted) {
      if (access.canRestore) redirect("/kos");
      notFound();
    }

    {

      const [fav] = await db
        .select({ id: userFavorites.id })
        .from(userFavorites)
        .where(and(eq(userFavorites.userId, session.user.id), eq(userFavorites.recipeId, id)))
        .limit(1);

      isFavorite = Boolean(fav);
    }

    // Před načtením obsahu, editorů a tisku ověřit i časově omezený přístup.
    if (!access.canView) {
      notFound();
    }

    const canEdit = access.canEdit;
    const canManageNotes = access.canEdit;

    // Variace (sticky notes): vidí je každý, kdo vidí recept; upravovat je smí jen autor nebo admin
    const notes = !canReadNotes(access) ? [] : await db
      .select()
      .from(stickyNotes)
      .where(eq(stickyNotes.recipe_id, id))
      .orderBy(asc(stickyNotes.sort_order), asc(stickyNotes.id));

    const variations = await db
      .select()
      .from(recipeVariations)
      .where(eq(recipeVariations.recipe_id, id))
      .orderBy(asc(recipeVariations.sort_order), asc(recipeVariations.created_at), asc(recipeVariations.id));
    const initialVariationId = variations.some((variation) => variation.id === requestedVariationId)
      ? requestedVariationId
      : null;

    // Vlastník receptu (u cizích receptů ukazujeme, od koho recept je)
    let ownerName: string | null = null;
    if (recipe.user_id) {
      const [owner] = await db
        .select({
          name: userTable.name,
          username: userTable.username,
          displayUsername: userTable.displayUsername,
        })
        .from(userTable)
        .where(eq(userTable.id, recipe.user_id))
        .limit(1);
      ownerName = owner?.displayUsername || owner?.username || owner?.name || null;
    } else {
      // D6 (O2): autor smazal účet, recept zůstal skupině se snímkem jména
      ownerName = recipe.author_name ?? null;
    }

    // Vaření (plán 5.5), můj dnešní záznam „Vařím“ a sdílecí odkaz (5.8)
    const now = new Date();
    const [prefs, cookingMap, todayRes, shareInfo, editors, copiedFrom, myCopyId] = await Promise.all([
      nastaveniUctu(session.user.id, client),
      getCookingInfo([id], session.user.id, now, undefined, client),
      client.query(
        `SELECT id FROM recipe_decisions
         WHERE user_id = $1 AND recipe_id = $2 AND decision = 'cook'
           AND (created_at AT TIME ZONE 'Europe/Prague')::date = $3::date
         ORDER BY created_at DESC, id DESC LIMIT 1`,
        [session.user.id, id, pragueDate(now)]
      ),
      access.viaCollectionOnly ? null : getShareInfo(id, { userId: session.user.id, isAdmin, isOwner }, client),
      access.canSeeEditors ? listEditors(id, client) : Promise.resolve([]),
      getCopiedFrom(recipe, viewer, client),
      getMyCopyId(id, session.user.id, client),
    ]);
    const share = access.canShare && shareInfo
      ? { ...shareInfo, qr_svg: await qrSvg(shareInfo.url) }
      : shareInfo?.can_revoke ? { can_revoke: true, url: null } : null;
    const siteHost = new URL(resolveAuthBaseUrl()).host;

    return (
      <RecipeDetailView
        keepAwake={prefs.keep_awake}
        timerSound={prefs.timer_sound}
        recipe={{
          ...recipe,
          is_favorite: isFavorite,
        }}
        photos={await listPhotos(id, client)}
        notes={notes}
        initialVariations={variations}
        initialVariationId={initialVariationId}
        ownerName={ownerName}
        user={session.user}
        canEdit={canEdit}
        canDelete={access.canDelete}
        canManageEditors={access.canManageEditors}
        editors={editors}
        copiedFrom={copiedFrom}
        isOwner={isOwner}
        myCopyId={myCopyId}
        canManageNotes={canManageNotes}
        isLoggedIn={Boolean(session?.user)}
        cooking={cookingMap.get(id) ?? null}
        todayDecisionId={todayRes.rows[0]?.id ?? null}
        share={share}
        viaCollectionOnly={access.viaCollectionOnly}
        canCopy={access.canCopy}
        canShare={access.canShare}
        groupName={access.viaCollectionOnly ? "Ze sekce" : recipe.visibility !== "private" ? await groupName(recipe.group_id, client) : null}
        adminPrivateLabel={access.viaAdminOnly && recipe.visibility === "private"}
        siteHost={siteHost}
      />
    );
  });

}
