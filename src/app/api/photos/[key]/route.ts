import { NextResponse } from "next/server";
import { getPhotoBuffer } from "@/lib/photos";
import { db } from "@/db";
import { recipes, recipeVariations, user as userTable } from "@/db/schema";
import { eq, or } from "drizzle-orm";
import { getSessionAccess } from "@/lib/auth-access";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ key: string }> }
) {
  const { key } = await params;
  if (!key) {
    return new NextResponse("Not Found", { status: 404 });
  }

  try {
    // Resolve either a base-recipe photo or a variation photo to its parent recipe.
    // Visibility always comes from the parent; unknown keys never fall through to disk.
    const [recipe] = await db
      .select({
        id: recipes.id,
        user_id: recipes.user_id,
        visibility: recipes.visibility,
      })
      .from(recipes)
      .leftJoin(recipeVariations, eq(recipeVariations.recipe_id, recipes.id))
      .where(or(eq(recipes.photo_key, key), eq(recipeVariations.photo_key, key)))
      .limit(1);

    if (!recipe) {
      return new NextResponse("Not Found", { status: 404 });
    }

    // Mandatory login: all photos require an authenticated session
    const { session } = await getSessionAccess();
    if (!session?.user) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    const isPrivate = recipe.visibility === "private";

    if (isPrivate) {
      const [u] = await db
        .select({ isAdmin: userTable.isAdmin })
        .from(userTable)
        .where(eq(userTable.id, session.user.id))
        .limit(1);

      const isOwner = recipe.user_id === session.user.id;
      const isAdmin = Boolean(u?.isAdmin);

      if (!isOwner && !isAdmin) {
        return new NextResponse("Not Found", { status: 404 });
      }
    }

    const url = new URL(request.url);
    const isThumb = url.searchParams.has("thumb") || url.searchParams.get("size") === "thumb";

    const buffer = await getPhotoBuffer(key, isThumb);
    if (!buffer) {
      return new NextResponse("Not Found", { status: 404 });
    }

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": isPrivate
          ? "private, no-cache"
          : "private, max-age=604800, immutable",
      },
    });
  } catch (err) {
    console.error("GET /api/photos/[key] error:", err);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
