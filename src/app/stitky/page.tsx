import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { TopBar } from "@/components/ios/TopBar";
import { Sprava } from "@/components/sekce/Formulare";
import { getSessionAccess } from "@/lib/auth-access";
import { viewerFromUserId } from "@/lib/recipe-access";
import { collectionDetail, listCollections } from "@/lib/sekce";
import { listTags, tagChoices } from "@/lib/stitky";
import { POZVANKA_PLATNOST_DNI } from "@/lib/skupiny";
import { pool } from "@/db";
import { platnost } from "../sekce/platnost";
import { TagList, TagDetail } from "./TagManager";
import { AutoOdeslat } from "./AutoOdeslat";

export const metadata = { title: "Štítky" };

export default async function TagsPage({ searchParams }: {searchParams: Promise<{owner?: string; stitek?: string; sekce?: string}>}) {
  const { session } = await getSessionAccess();
  if (!session?.user) redirect("/login");
  const viewer = await viewerFromUserId(session.user.id);
  const params = await searchParams;
  const owners = viewer.isAdmin ? (await pool.query<{id:string; name:string}>(
    'SELECT id,coalesce(display_username,username,name) AS name FROM "user" ORDER BY name,id')).rows : [];
  const owner = owners.find(o => o.id === params.owner)?.id ?? viewer.id;
  const [tags, recipes, sections] = await Promise.all([listTags(viewer,owner), params.stitek || params.sekce ? tagChoices(viewer,owner) : [], listCollections(viewer)]);
  const selected = params.sekce ? tags.find(t => t.collection === Number(params.sekce)) : tags.find(t => t.id === Number(params.stitek));
  const detail = params.sekce && selected?.collection ? await collectionDetail(viewer, selected.collection) : null;
  return (
    <div className="min-h-screen bg-paper">
      <Navbar phone={selected ? "none" : "bar"} showAddButton={false} user={session.user} />
      <main className="mx-auto w-full max-w-[1200px] space-y-5 px-4 py-6 sm:px-5 lg:px-10 lg:py-10">
        {selected ? <>
          <TopBar title={selected.name} left={
            <Link className="inline-flex min-h-11 items-center font-semibold text-green" href={`/stitky?owner=${encodeURIComponent(owner)}`}><ChevronLeft className="size-5" />Štítky</Link>} />
          <Link className="inline-flex min-h-11 items-center font-semibold text-green max-sm:hidden" href={`/stitky?owner=${encodeURIComponent(owner)}`}>Zpět na štítky</Link>
          <TagDetail key={selected.id} owner={owner} tag={selected} recipes={recipes} tags={tags}/>
        </> : <>
          <TopBar title="Štítky" left={
            <Link className="inline-flex min-h-11 items-center font-semibold text-green" href="/recepty"><ChevronLeft className="size-5" />Recepty</Link>} />
          <Link className="inline-flex min-h-11 items-center font-semibold text-green max-sm:hidden" href="/recepty">Zpět na recepty</Link>
          <h1 className="font-heading text-[28px] font-semibold">Štítky</h1>
          {viewer.isAdmin && <AutoOdeslat>
            <label htmlFor="vlastnik-stitku" className="flex w-full flex-col gap-1 text-base font-semibold text-ink">Čí štítky</label>
            <select id="vlastnik-stitku" className="min-h-12 max-w-full rounded-sm border border-line bg-wash px-3 font-normal" name="owner" defaultValue={owner}>
              {owners.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
            <noscript><button className="min-h-12 font-semibold text-green">Zobrazit štítky</button></noscript>
          </AutoOdeslat>}
          <TagList key={owner} tags={tags} owner={owner}/>
          <h2 className="font-heading text-xl font-semibold">Mám přístup</h2>
          {sections.filter(s => !s.manager).map(s => <Link className="block rounded-sm bg-wash p-4" key={s.id} href={`/sekce/${s.id}`}>
            <strong>{s.name}</strong> · {platnost(s)}
          </Link>)}
          {!sections.some(s => !s.manager) && <p>Zatím jste nepřijala žádnou pozvánku.</p>}
        </>}
        {detail?.management && <section id="sdileni" className="scroll-mt-24 wrap-anywhere">
          <h2 className="font-heading text-xl font-semibold">Sdílet sekci „{detail.folder.name}“</h2>
          <p>Hosté uvidí všechny skupinové recepty s tímto štítkem, včetně budoucích. Recepty „Jen já“ zůstanou soukromé.</p>
          <Link className="inline-block py-3 text-green" href={`/sekce/${detail.folder.id}`}>Prohlédnout sekci ({detail.recipes.length})</Link>
          <Sprava key={detail.folder.id} folder={detail.folder} management={detail.management} days={POZVANKA_PLATNOST_DNI}/>
        </section>}
      </main>
    </div>
  );
}
