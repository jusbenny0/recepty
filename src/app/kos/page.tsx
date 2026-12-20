import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { TrashList } from "@/components/recipe/TrashList";
import { getSessionAccess } from "@/lib/auth-access";
import { viewerFromUserId } from "@/lib/recipe-access";
import { listTrash, purgeExpiredQuietly, TRASH_DAYS } from "@/lib/trash";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Koš" };

/**
 * /kos — odstraněné recepty: vlastní, správce vidí všechny. „Obnovit“ a „Smazat natrvalo“.
 * Při každém zobrazení se uklidí recepty, které jsou v Koši déle než TRASH_DAYS (bez cronu).
 */
export default async function TrashPage() {
  const { session } = await getSessionAccess();
  if (!session?.user) redirect("/login");

  const viewer = await viewerFromUserId(session.user.id);
  await purgeExpiredQuietly();
  const items = await listTrash(viewer);

  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <Navbar showAddButton={false} user={session.user} />
      <main className="mx-auto w-full max-w-[760px] flex-1 px-5 py-6 lg:px-10 lg:py-10">
        <h1 className="font-heading text-[28px] font-semibold leading-[1.1] tracking-[-0.01em] text-ink lg:text-[40px]">
          Koš
        </h1>
        <p className="mt-2 text-base text-ink-2">
          Odstraněné recepty tu zůstanou {TRASH_DAYS} dní. Do té doby je můžete obnovit, potom se smažou samy i s fotkami.
        </p>
        <TrashList initialItems={items} showOwner={Boolean(viewer.isAdmin)} currentUserId={viewer.id} />
      </main>
    </div>
  );
}
