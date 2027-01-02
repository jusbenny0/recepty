"use client";

import { useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Check, X } from "lucide-react";
import { PhotoPlaceholder } from "@/components/recipe/PhotoPlaceholder";
import { volejApi } from "@/components/skupiny/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getPhotoUrl } from "@/lib/photo-utils";
import { cn, normalizeText } from "@/lib/utils";
import { sharingNotice } from "@/lib/tag-labels";
import type { Tag, tagChoices } from "@/lib/stitky";

export type Choice = Awaited<ReturnType<typeof tagChoices>>[number];
export type Props = { owner: string; tags: Tag[]; recipes: Choice[] };
export const selectClass = "min-h-12 w-full rounded-sm border border-line bg-wash px-3";
export const grid = "grid grid-cols-2 gap-3 sm:grid-cols-3";

export function useTagAction(owner: string) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  function run(work: (post: (action: string, data: Record<string, unknown>, question?: string) => Promise<number>) => Promise<void>) {
    setError("");
    start(async () => {
      let changed = false;
      try {
        await work(async (action, data, question) => {
          if (question && !window.confirm(question)) throw new Error("");
          const send = () => volejApi<{id: number}>("POST", "/api/stitky", {
            owner, action, ...data, confirm: !!question,
          });
          let result = await send();
          while (!result.ok && result.status === 409 && (action === "assign" || action === "merge")) {
            router.refresh();
            const latest = await volejApi<Tag[]>("GET", `/api/stitky?owner=${encodeURIComponent(owner)}`);
            if (!latest.ok) throw new Error(latest.error);
            const target = latest.data.find(t => t.id === (data.target ?? data.id));
            if (!target) break;
            const source = latest.data.find(t => t.id === data.id);
            if (!source) break;
            const prompt = action === "merge"
              ? `Sloučit „${source.name}“ do „${target.name}“? Sdílení původní sekce zanikne.`
              : `Přidat vybrané recepty do „${target.name}“? Recepty „Jen já“ se nesdílejí.`;
            question = `${prompt} Počet hostů sekce je ${target.guests}.`;
            if (!window.confirm(question)) throw new Error("");
            data = {...data, confirmedGuests:{[target.key]:target.guests}};
            result = await send();
          }
          if (!result.ok) throw new Error(result.error);
          changed = true;
          return result.data.id;
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Zkuste to prosím znovu.");
      } finally {
        if (changed) router.refresh();
      }
    });
  }
  return { run, pending, error: error && <p role="alert" className="rounded-sm bg-danger-wash p-3 text-danger">{error}</p> };
}

export function Panel({ title, close, children, full = false, busy = false }: {
  title: string; close: () => void; children: ReactNode; full?: boolean; busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = previous;
    };
  }, []);
  return <dialog ref={ref} aria-label={title} onCancel={e => {
    e.preventDefault();
    if (!busy) close();
  }} className={cn("fixed m-auto w-full max-w-none bg-paper text-ink backdrop:bg-ink/40 sm:rounded-sm",
    full ? "h-dvh max-h-dvh sm:h-[85dvh] sm:max-w-3xl" : "mt-auto mb-0 max-h-[90dvh] rounded-t-sm sm:my-auto sm:max-w-md")}>
    <div className={cn("flex flex-col gap-3 px-4 pt-safe pb-safe", full && "h-full")}>
      <div className="flex shrink-0 items-center justify-between gap-2 pt-2">
        <h2 className="line-clamp-2 min-w-0 font-heading text-xl font-semibold wrap-anywhere">{title}</h2>
        <Button variant="ghost" size="icon" aria-label="Zavřít" disabled={busy} onClick={close}><X /></Button>
      </div>
      {children}
    </div>
  </dialog>;
}

export function toggle(ids: number[], id: number) {
  return ids.includes(id) ? ids.filter(n => n !== id) : [...ids, id];
}

export function Tile({ recipe, selected, onClick }: {recipe: Choice; selected?: boolean; onClick: () => void}) {
  const content = <>
    <div className="relative aspect-[4/3] w-full">
      {recipe.photo_placeholder ? <PhotoPlaceholder className="absolute inset-0"/> :
        <Image src={getPhotoUrl(recipe.photo_key, {thumb:true})} fill sizes="(max-width:640px) 46vw, 240px" alt="" className="object-cover" unoptimized/>}
      {selected !== undefined && <span aria-hidden className={cn("absolute top-2 right-2 grid size-7 place-items-center rounded-sm border",
        selected ? "border-green bg-green text-white" : "border-line bg-wash")}>{selected && <Check size={20}/>}</span>}
    </div>
    <span className="w-full p-3 font-semibold wrap-anywhere">{recipe.title}
      {!recipe.eligible && <span className="block text-sm font-normal text-ink-3">Jen já</span>}
    </span>
  </>;
  if (selected === undefined) {
    return <article className="flex min-w-0 flex-col overflow-hidden rounded-sm border border-rule bg-wash">
      <Link href={`/recepty/${recipe.id}`} className="flex flex-1 flex-col hover:text-green focus-visible:-outline-offset-2">{content}</Link>
      <button onClick={onClick} aria-label={`Odebrat ze štítku · ${recipe.title}`}
        className="flex min-h-11 items-center justify-center gap-1 border-t border-rule font-semibold text-green focus-visible:-outline-offset-2">
        <X size={18} aria-hidden/>Odebrat
      </button>
    </article>;
  }
  return <button aria-pressed={selected} onClick={onClick}
    className={cn("relative flex min-w-0 scroll-mb-36 flex-col overflow-hidden rounded-sm border bg-wash text-left hover:border-green",
      selected ? "border-green ring-2 ring-green" : "border-rule")}>
    {content}
  </button>;
}

function Notice({ tag, added }: { tag?: Tag; added: Choice[] }) {
  return <div role="status" className="wrap-anywhere text-ink-2">
    {tag?.collection && added.some(r => r.eligible) ? sharingNotice(tag) || "Skupinové recepty budou dostupné hostům sekce." : null}
  </div>;
}

function question(tag?: Tag) {
  if (tag?.collection) return `Přidat vybrané recepty do sdílené sekce „${tag.name}“? Počet hostů sekce je ${tag.guests}. Recepty „Jen já“ se nesdílejí.`;
}

export function AddRecipes({ owner, tag, recipes, close }: Omit<Props,"tags"> & { tag: Tag; close: () => void }) {
  const [query, setQuery] = useState("");
  const [ids, setIds] = useState<number[]>([]);
  const { run, pending, error } = useTagAction(owner);
  const available = recipes.filter(r => !r.tags.includes(tag.key));
  const results = available.filter(r => normalizeText(r.title).includes(normalizeText(query)));
  const added = available.filter(r => ids.includes(r.id));
  return <Panel full title={`Přidat recepty · ${tag.name}`} close={close} busy={pending}>
    <Input type="search" className="bg-wash" aria-label="Hledat recept" placeholder="Hledat recept"
      value={query} onChange={e => setQuery(e.target.value)}/>
    <div key={query} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1">
      {!results.length && <p role="status">{available.length ? "Zkuste jiný název receptu." : "Žádné další recepty k přidání."}</p>}
      <fieldset disabled={pending} className={cn(grid, "min-w-0")}>
        {results.map(r => <Tile key={r.id} recipe={r} selected={ids.includes(r.id)} onClick={() => setIds(toggle(ids, r.id))}/>)}
      </fieldset>
    </div>
    <div className="shrink-0 space-y-2 border-t border-rule-strong pt-2">
      {error}
      <Notice tag={tag} added={added}/>
      <Button className="w-full" disabled={pending || !added.length} onClick={() => run(async post => {
        await post("assign", {id:tag.id, add:added.map(r => r.id), remove:[], confirmedGuests:tag?.collection ? {[tag.key]:tag.guests} : undefined}, question(tag));
        close();
      })}>Uložit ({added.length})</Button>
    </div>
  </Panel>;
}

export function BulkTag({ owner, tags, recipes, cancel }: Props & { cancel: () => void }) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState(tags[0]?.id ?? 0);
  const [name, setName] = useState("");
  const { run, pending, error } = useTagAction(owner);
  const tag = tags.find(t => t.id === chosen);
  const added = recipes.filter(r => !tag || !r.tags.includes(tag.key));
  return <>
    <div className="fixed inset-x-0 bottom-0 z-50 flex flex-wrap items-center justify-center gap-2 border-t border-rule-strong bg-wash px-2 py-3 pb-safe sm:gap-5">
      <span role="status">Vybráno {recipes.length}</span>
      <Button className="px-3" disabled={!recipes.length} onClick={() => setOpen(true)}>Přidat štítek</Button>
      <Button variant="ghost" className="px-2 text-green" onClick={cancel}>Zrušit</Button>
    </div>
    {open && <Panel title="Přidat štítek" busy={pending} close={() => setOpen(false)}>
      <form onSubmit={e => {
        e.preventDefault();
        run(async post => {
          const id = chosen || await post("create", {name});
          setChosen(id);
          await post("assign", {id, add:added.map(r => r.id), remove:[], confirmedGuests:tag?.collection ? {[tag.key]:tag.guests} : undefined}, question(tag));
          cancel();
        });
      }}>
        <fieldset disabled={pending} className="min-w-0 space-y-3">
          <select aria-label="Vybrat štítek" className={selectClass} value={chosen} onChange={e => setChosen(Number(e.target.value))}>
            {tags.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            <option value={0}>Nový štítek</option>
          </select>
          {!chosen && <Input required maxLength={80} aria-label="Název štítku" placeholder="Název štítku" value={name} onChange={e => setName(e.target.value)}/>}
          {!added.length && <p>Všechny vybrané recepty už tento štítek mají.</p>}
          {error}
          <Notice tag={tag} added={added}/>
          <Button className="w-full" disabled={!added.length || (!chosen && !name.trim())}>Uložit ({added.length})</Button>
        </fieldset>
      </form>
    </Panel>}
  </>;
}
