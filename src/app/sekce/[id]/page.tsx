import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { RecipeCard } from "@/components/recipe/RecipeCard";
import { getSessionAccess } from "@/lib/auth-access";
import { viewerFromUserId } from "@/lib/recipe-access";
import { SkupinaChyba } from "@/lib/skupiny";
import { collectionDetail } from "@/lib/sekce";
import { platnost } from "../platnost";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sekce" };

export default async function SekcePage({ params }: { params: Promise<{ id: string }> }) {
  const { session } = await getSessionAccess();
  if (!session?.user) redirect("/login");
  const { id } = await params;
  if (!/^\d{1,9}$/.test(id)) notFound();
  const viewer = await viewerFromUserId(session.user.id);
  const detail = await collectionDetail(viewer, Number(id)).catch(err => {
    if (!(err instanceof SkupinaChyba)) throw err;
    if (err.code === "ended" || err.code === "pending") return err.message;
    notFound();
  });
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <Navbar showAddButton={false} user={session.user} />
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-5 lg:px-10 lg:py-10">
        <Link href="/stitky" className="inline-flex min-h-[44px] items-center font-semibold text-green hover:underline">Zpět na Štítky</Link>
        {typeof detail === "string" ? <p className="mt-4 text-xl">{detail}</p> : (
          <>
            <h1 className="mt-2 break-words font-heading text-[28px] font-semibold lg:text-[40px]">{detail.folder.name}</h1>
            {detail.folder.description && <p className="mt-3 break-words text-ink-2">{detail.folder.description}</p>}
            {!detail.management && <p className="mt-3 font-semibold">{platnost(detail.folder)}</p>}
            {!detail.recipes.length && <p className="mt-6 text-ink-2">V sekci zatím nejsou žádné dostupné recepty.</p>}
            <div className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(min(100%,9.5rem),1fr))] gap-x-3 gap-y-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5 xl:grid-cols-4">
              {detail.recipes.map(recipe => <RecipeCard key={recipe.id} recipe={recipe} currentUserId={viewer.id} />)}
            </div>
            {detail.management && <Link className="inline-block py-4 text-green" href={`/stitky?owner=${encodeURIComponent(detail.folder.managed_owner ?? viewer.id)}&sekce=${detail.folder.id}`}>Sdílet sekci</Link>}
          </>
        )}
      </main>
    </div>
  );
}
