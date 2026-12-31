"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { volejApi } from "@/components/skupiny/api";
import { normalizeText } from "@/lib/utils";
import { sharingNotice } from "@/lib/tag-labels";
import type { Tag, tagChoices } from "@/lib/stitky";

type Props = { owner: string; tags: Tag[]; recipes: Awaited<ReturnType<typeof tagChoices>> };
const link = "min-h-11 font-semibold text-green";
const summary = "cursor-pointer py-3 font-semibold text-green";

function Assign({ tag, recipes, save }: Pick<Props,"recipes"> & { tag: Tag; save: (add:number[],remove:number[]) => void }) {
  const [open,setOpen] = useState(false);
  const [query,setQuery] = useState("");
  const [changed,setChanged] = useState<number[]>([]);
  const add = recipes.filter(r => changed.includes(r.id) && !r.tags.includes(tag.key));
  const remove = changed.filter(id => !add.some(r => r.id === id));
  return <details onToggle={e => setOpen(e.currentTarget.open)}>
    <summary className={summary}>Přidat recepty</summary>
    {open && <><Input aria-label="Hledat recept" placeholder="Hledat recept" value={query} onChange={e => setQuery(e.target.value)}/>
    <div className="my-3 max-h-80 overflow-y-auto">
      {recipes.filter(r => normalizeText(r.title).includes(normalizeText(query))).map(r =>
        <label key={r.id} className="flex min-h-11 items-center gap-3">
          <input type="checkbox" checked={r.tags.includes(tag.key) !== changed.includes(r.id)}
            onChange={() => setChanged(changed.includes(r.id) ? changed.filter(id => id !== r.id) : [...changed,r.id])}/>
          {r.title}{!r.eligible && " · Jen já"}
        </label>)}
    </div>
    {tag.collection && add.some(r => r.eligible) && <p role="status" className="mb-3 text-ink-2">
      {sharingNotice(tag) || "Skupinové recepty budou dostupné hostům sekce."}
    </p>}
    <Button disabled={!changed.length} onClick={() => save(add.map(r => r.id),remove)}>Uložit výběr ({changed.length})</Button></>}
  </details>;
}

export function TagManager({ owner,tags,recipes,bulk=false }: Props & {bulk?:boolean}) {
  const router = useRouter();
  const [chosen,setChosen] = useState(0);
  const [pending,start] = useTransition();
  const [error,setError] = useState("");
  const [version,setVersion] = useState(0);
  function send(action:string, data:Record<string,unknown>, question?:string) {
    if (question && !window.confirm(question)) return;
    setError("");
    start(async () => {
      const result = await volejApi<{id:number}>("POST","/api/stitky",{owner,action,...data,confirm:!!question});
      if (!result.ok) return setError(result.error);
      setVersion(v => v+1);
      if (action === "share") router.push(`/stitky?owner=${encodeURIComponent(owner)}&sekce=${result.data.id}#sdileni`);
      router.refresh();
    });
  }
  return <fieldset disabled={pending} className="min-w-0 space-y-4">
    {bulk ? <select aria-label="Vybrat štítek" className="min-h-12 max-w-full rounded-sm border border-line bg-wash px-3" value={chosen} onChange={e => setChosen(Number(e.target.value))}>
      <option value={0}>Vyberte štítek</option>
      {tags.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
    </select> : <>
    <form key={version} className="flex gap-2" onSubmit={e => {
      e.preventDefault();
      send("create",{name:new FormData(e.currentTarget).get("name")});
    }}>
      <Input name="name" required maxLength={80} aria-label="Nový štítek" placeholder="Nový štítek"/>
      <Button>Vytvořit</Button>
    </form>
    <p>Zobrazení sekce na hlavní stránce nemění přístup k receptům.</p></>}
    {error && <p className="sticky top-2 z-10 bg-danger-wash p-3 text-danger" role="alert">{error}</p>}
    {tags.map((tag,i) => {
      const { id,name,count } = tag;
      if (bulk && chosen !== id) return null;
      return <section key={id} className="rounded-sm border border-rule bg-wash p-4">
        {!bulk && <><div className="flex flex-wrap items-center gap-3">
          <h2 className="mr-auto break-words font-heading text-xl font-semibold">{name} ({count})</h2>
          <button className={link} disabled={!i} onClick={() => send("up",{id})}>Nahoru</button>
          <button className={link} disabled={i===tags.length-1} onClick={() => send("down",{id})}>Dolů</button>
        </div>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={tag.je_sekce} onChange={e => send("section",{id,enabled:e.target.checked})}/>
          Zobrazit jako sekci
        </label></>}
        <Assign key={version} tag={tag} recipes={recipes} save={(add,remove) => send("assign",{id,add,remove,confirmedGuests:{[tag.key]:tag.guests}},
          tag.collection && add.length ? `Přidat vybrané recepty do sdílené sekce „${name}“? Počet hostů sekce je ${tag.guests}. Recepty „Jen já“ se nesdílejí.` : undefined)}/>
        {!bulk && <><button className={link} onClick={() => send("share",{id})}>Sdílet sekci</button>
        <details>
          <summary className={summary}>Upravit štítek</summary>
          <form className="flex flex-wrap gap-2" onSubmit={e => {
            e.preventDefault();
            send("rename",{id,name:new FormData(e.currentTarget).get("name")},tag.collection ? "Přejmenovat i sdílenou sekci? Hosté si ponechají přístup." : undefined);
          }}>
            <Input key={name} name="name" required maxLength={80} aria-label="Název štítku" defaultValue={name}/>
            <Button variant="outline">Přejmenovat</Button>
          </form>
          {tags.length>1 && <form className="my-3 flex flex-wrap gap-2" onSubmit={e => {
            e.preventDefault();
            const target = tags.find(t => t.id === Number(new FormData(e.currentTarget).get("target")))!;
            send("merge",{id,target:target.id,confirmedGuests:{[target.key]:target.guests}},`Sloučit „${name}“ do „${target.name}“? Sdílení původní sekce zanikne. Počet hostů cílové sekce je ${target.guests}. Uvidí i přidané skupinové recepty.`);
          }}>
            <select className="min-h-12 max-w-full rounded-sm border border-line bg-paper px-3" name="target" aria-label="Sloučit do štítku">
              {tags.filter(t => t.id!==id).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <Button variant="outline">Sloučit</Button>
          </form>}
          <button className="min-h-11 text-danger" onClick={() => send("delete",{id},`Smazat štítek „${name}“ (${count}) i jeho sdílení? Recepty zůstanou uložené.`)}>Smazat štítek</button>
        </details></>}
      </section>;
    })}
  </fieldset>;
}
