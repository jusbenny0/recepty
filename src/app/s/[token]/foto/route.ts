import { getPhotoBuffer } from "@/lib/photos";
import { getSharedRecipe } from "@/lib/shares";
import { listPhotos } from "@/lib/recipe-photos";

/**
 * Fotka sdíleného receptu (plán 5.8, 6.13): jen fotka právě tohoto receptu,
 * jen když recept není soukromý (D2: skupinový, dřív „veřejný“) a má vlastní fotku. Jinak 404.
 * `?n=` pořadí další fotky (0 = hlavní).
 */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const notFound = () => new Response("Not Found", { status: 404, headers: { "Cache-Control": "private, no-store" } });
  try {
    const recipe = await getSharedRecipe(token);
    if (!recipe || recipe.visibility === "private" || recipe.photo_placeholder) return notFound();
    const n = new URL(request.url).searchParams.get("n") ?? "0";
    if (!/^\d{1,2}$/.test(n)) return notFound();
    const key = Number(n) === 0 ? recipe.photo_key : (await listPhotos(recipe.id))[Number(n)]?.photo_key;
    if (!key) return notFound();
    const buf = await getPhotoBuffer(key, true);
    if (!buf) return notFound();
    return new Response(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (err) {
    console.error("GET /s/[token]/foto error:", err);
    return notFound();
  }
}
