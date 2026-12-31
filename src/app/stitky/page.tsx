import Link from "next/link";
import { redirect } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { Sprava } from "@/components/sekce/Formulare";
import { getSessionAccess } from "@/lib/auth-access";
import { viewerFromUserId } from "@/lib/recipe-access";
import { collectionDetail, listCollections } from "@/lib/sekce";
import { listTags, tagChoices } from "@/lib/stitky";
import { POZVANKA_PLATNOST_DNI } from "@/lib/skupiny";
import { pool } from "@/db";
import { platnost } from "../sekce/platnost";
import { TagManager } from "./TagManager";

export const metadata = { title: "Štítky" };

export default async function TagsPage({ searchParams }: {searchParams: Promise<{owner?: string; sekce?: string}>}) {
  const { session } = await getSessionAccess();
  if (!session?.user) redirect("/login");
  const viewer = await viewerFromUserId(session.user.id);
  const params = await searchParams;
  const owners = viewer.isAdmin ? (await pool.query<{id:string; name:string}>(
    'SELECT id,coalesce(display_username,username,name) AS name FROM "user" ORDER BY name,id')).rows : [];
  const owner = owners.find(o => o.id === params.owner)?.id ?? viewer.id;
  const [tags, recipes, sections] = await Promise.all([listTags(viewer,owner), tagChoices(viewer,owner), listCollections(viewer)]);
  const selected = tags.find(t => t.collection === Number(params.sekce));
  const detail = selected?.collection ? await collectionDetail(viewer, selected.collection) : null;
  return (
    <div className="min-h-screen bg-paper">
      <Navbar showAddButton={false} user={session.user} />
      <main className="mx-auto max-w-[640px] space-y-5 px-5 py-6">
        <Link className="font-semibold text-green" href="/recepty">Zpět na recepty</Link>
        <h1 className="font-heading text-[28px] font-semibold">Štítky</h1>
        {viewer.isAdmin && <form className="flex flex-wrap gap-2">
          <select aria-label="Vlastník receptů" className="min-h-12 max-w-full rounded-sm border border-line bg-wash px-3" name="owner" defaultValue={owner}>
            {owners.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
          <button className="min-h-12 font-semibold text-green">Zobrazit štítky</button>
        </form>}
        {detail?.management && <section id="sdileni">
          <h2 className="font-heading text-xl font-semibold">Sdílet sekci „{detail.folder.name}“</h2>
          <p>Hosté uvidí všechny skupinové recepty s tímto štítkem, včetně budoucích. Recepty „Jen já“ zůstanou soukromé.</p>
          <Link className="inline-block py-3 text-green" href={`/sekce/${detail.folder.id}`}>Prohlédnout sekci ({detail.recipes.length})</Link>
          <Sprava key={detail.folder.id} folder={detail.folder} management={detail.management} days={POZVANKA_PLATNOST_DNI}/>
        </section>}
        <TagManager key={owner} tags={tags} recipes={recipes} owner={owner}/>
        <h2 className="font-heading text-xl font-semibold">Mám přístup</h2>
        {sections.filter(s => !s.manager).map(s => <Link className="block rounded-sm bg-wash p-4" key={s.id} href={`/sekce/${s.id}`}>
          <strong>{s.name}</strong> · {platnost(s)}
        </Link>)}
        {!sections.some(s => !s.manager) && <p>Zatím jste nepřijala žádnou pozvánku.</p>}
      </main>
    </div>
  );
}
