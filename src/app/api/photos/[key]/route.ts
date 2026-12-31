import { zeSnimku } from "@/lib/recipe-editors";
import { NextResponse } from "next/server";
import { getPhotoBuffer } from "@/lib/photos";
import { drizzle } from "drizzle-orm/node-postgres";
import { recipePhotos, recipes, recipeVariations } from "@/db/schema";
import { eq, or } from "drizzle-orm";
import { getSessionAccess } from "@/lib/auth-access";
import { getRecipeAccess, viewerFromUserId } from "@/lib/recipe-access";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ key: string }> }
) {
  const { key } = await params;
  if (!key) {
    return new NextResponse("Not Found", { status: 404 });
  }

  try {
    // Mandatory login: all photos require an authenticated session
    const { session } = await getSessionAccess();
    if (!session?.user) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    return await zeSnimku(async client => {
      const db = drizzle(client);
      // Resolve a main, extra or variation photo to its parent recipe.
      // Visibility always comes from the parent; unknown keys never fall through to disk.
      const [recipe] = await db
        .select({
          id: recipes.id,
          user_id: recipes.user_id,
          visibility: recipes.visibility,
          group_id: recipes.group_id,
          deleted_at: recipes.deleted_at,
        })
        .from(recipes)
        .leftJoin(recipeVariations, eq(recipeVariations.recipe_id, recipes.id))
        .leftJoin(recipePhotos, eq(recipePhotos.recipe_id, recipes.id))
        .where(or(eq(recipes.photo_key, key), eq(recipeVariations.photo_key, key), eq(recipePhotos.photo_key, key)))
        .limit(1);

      if (!recipe) {
        return new NextResponse("Not Found", { status: 404 });
      }

      // Fotka přebírá přístup rodičovského receptu včetně časového omezení sekce.
      // Fotku receptu v Koši vidí jen vlastník a admin (náhled v Koši), jinak 404.
      const access = await getRecipeAccess(recipe, await viewerFromUserId(session.user.id, client), client);
      if (!access.canView && !access.canRestore) {
        return new NextResponse("Not Found", { status: 404 });
      }
      const isPrivate = recipe.visibility === "private" || recipe.deleted_at !== null;

      const url = new URL(request.url);
      const isThumb = url.searchParams.has("thumb") || url.searchParams.get("size") === "thumb";

      const buffer = await getPhotoBuffer(key, isThumb);
      if (!buffer) {
        return new NextResponse("Not Found", { status: 404 });
      }

      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": access.viaCollectionOnly ? "private, no-store" : isPrivate
            ? "private, no-cache"
            : "private, max-age=604800, immutable",
        },
      });
    });
  } catch (err) {
    console.error("GET /api/photos/[key] error:", err);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
