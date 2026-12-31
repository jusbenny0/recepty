"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronRight, Ellipsis, GripVertical, Plus, Share2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { Tag } from "@/lib/stitky";
import { AddRecipes, grid, Panel, type Props, selectClass, Tile, useTagAction } from "./RecipeSelection";

function countLabel(n: number) {
  return `${n} ${n === 1 ? "recept" : n > 1 && n < 5 ? "recepty" : "receptů"}`;
}

function HomeSwitch({ tag, change }: { tag: Tag; change: () => void }) {
  return <button role="switch" aria-checked={tag.je_sekce} aria-label={`Na hlavní stránce · ${tag.name}`}
    onClick={change} className="flex min-h-11 min-w-11 items-center justify-center gap-2 text-sm text-ink-2">
    <span className={cn("flex h-6 w-11 rounded-full p-1", tag.je_sekce ? "justify-end bg-green" : "bg-line")}>
      <span className="size-4 rounded-full bg-wash"/>
    </span>
    Na hlavní stránce
  </button>;
}

function Handle({ index, name, move, menu }: {
  index: number; name: string; move: (from: number, to: number) => void; menu: () => void;
}) {
  const stop = useRef<(() => void) | null>(null);
  const dragged = useRef(false);
  useEffect(() => () => stop.current?.(), []);
  return <button aria-label={`Změnit pořadí · ${name}`} aria-haspopup="dialog"
    className="grid size-11 touch-none cursor-grab place-items-center text-ink-3 select-none active:cursor-grabbing"
    onClick={e => { if (!dragged.current || !e.detail) menu(); }}
    onPointerDown={e => {
      if (!e.isPrimary || e.button !== 0) return;
      const button = e.currentTarget;
      const row = button.closest("li")!;
      const rows = Array.from(row.parentElement!.children) as HTMLElement[];
      const start = e.clientY;
      let y = start;
      let target = index;
      let frame = 0;
      dragged.current = false;
      button.setPointerCapture(e.pointerId);
      function draw() {
        const speed = y < 80 ? -9 : y > innerHeight - 64 ? 9 : 0;
        if (speed) window.scrollBy(0, speed);
        const next = rows.findIndex(item => item.getBoundingClientRect().bottom > y);
        target = next < 0 ? rows.length - 1 : next;
        rows.forEach((item, i) => {
          item.style.boxShadow = i === target && i !== index
            ? `inset 0 ${i < index ? 3 : -3}px var(--color-green)` : "";
        });
        frame = requestAnimationFrame(draw);
      }
      button.onpointermove = event => {
        y = event.clientY;
        if (!dragged.current && Math.abs(y - start) > 5) {
          dragged.current = true;
          row.classList.add("bg-paper");
          draw();
        }
      };
      const cleanup = () => {
        cancelAnimationFrame(frame);
        row.classList.remove("bg-paper");
        rows.forEach(item => item.style.boxShadow = "");
        button.onpointermove = button.onpointerup = button.onlostpointercapture = null;
        stop.current = null;
      };
      stop.current = cleanup;
      button.onlostpointercapture = cleanup;
      button.onpointerup = () => {
        cleanup();
        if (dragged.current && target !== index) move(index, target);
      };
    }}>
    <GripVertical size={21} aria-hidden/>
  </button>;
}

export function TagList({ owner, tags }: Pick<Props, "owner" | "tags">) {
  const { run, pending, error } = useTagAction(owner);
  const [menu, setMenu] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const moved = useRef<number | null>(null);
  useEffect(() => {
    if (!pending && moved.current !== null) {
      document.getElementById(`tag-menu-${moved.current}`)?.focus();
      moved.current = null;
    }
  }, [pending]);
  const input = useRef<HTMLInputElement>(null);

  function move(from: number, to: number) {
    setMenu(null);
    const tag = tags[from];
    moved.current = tag.id;
    run(async post => {
      // API ukládá jen sousední výměny. I po částečném přesunu načteme skutečné pořadí.
      for (let i = 0; i < Math.abs(to - from); i++) {
        await post(to > from ? "down" : "up", {id:tag.id});
      }
      setMessage(`${tag.name}, pozice ${to + 1} z ${tags.length}`);
    });
  }

  return <fieldset disabled={pending} className="min-w-0 space-y-4">
    {!tags.length && <p>Začněte prvním štítkem, třeba Vánoce.</p>}
    <form className="flex gap-2" onSubmit={e => {
      e.preventDefault();
      const name = input.current!.value;
      run(async post => {
        await post("create", {name});
        if (input.current) input.current.value = "";
        setMessage(`Štítek ${name} byl vytvořen.`);
      });
    }}>
      <Input ref={input} className="min-w-0 bg-wash" required maxLength={80} aria-label="Nový štítek" placeholder="Název štítku"/>
      <Button className="px-3"><Plus aria-hidden/>Nový štítek</Button>
    </form>
    <p role="status" className="sr-only">{pending ? "Ukládám" : message}</p>
    {pending && <p className="fixed inset-x-0 top-20 z-10 mx-auto w-fit rounded-sm bg-wash px-4 py-2 text-ink-2">Ukládám…</p>}
    {error}
    {!!tags.length && <>
      <ul className="divide-y divide-rule rounded-sm bg-wash sm:border sm:border-rule">
        {tags.map((tag, i) => <li key={tag.id} className="flex items-center py-2 sm:pr-2">
          <Handle index={i} name={tag.name} move={move} menu={() => setMenu(i)}/>
          <div className="flex min-w-0 flex-1 flex-col items-start sm:flex-row sm:items-center sm:gap-4">
            <Link href={`/stitky?stitek=${tag.id}&owner=${encodeURIComponent(owner)}`}
              className="flex min-h-11 w-full min-w-0 flex-1 items-center justify-between gap-1 self-stretch hover:text-green">
              <span className="min-w-0 wrap-anywhere">
                <span className="block text-lg font-semibold">{tag.name}</span>
                <span className="block text-sm text-ink-3">{countLabel(tag.count)}</span>
              </span>
              <ChevronRight className="shrink-0 text-green" size={20} aria-hidden/>
            </Link>
            <HomeSwitch tag={tag} change={() => run(async post => {
              await post("section", {id:tag.id, enabled:!tag.je_sekce});
            })}/>
          </div>
          <Button id={`tag-menu-${tag.id}`} size="icon" variant="ghost" aria-haspopup="dialog" aria-label={`Nabídka · ${tag.name}`} onClick={() => setMenu(i)}><Ellipsis/></Button>
        </li>)}
      </ul>
      <p className="text-sm text-ink-2">Pořadí změníte tažením za úchyt nebo v nabídce řádku. Zobrazení na hlavní stránce nemění přístup k receptům.</p>
    </>}
    {menu !== null && tags[menu] && <Panel title={tags[menu].name} close={() => setMenu(null)}>
      <Button variant="secondary" disabled={!menu} onClick={() => move(menu, menu-1)}><ArrowUp/>Posunout výš</Button>
      <Button variant="secondary" disabled={menu === tags.length-1} onClick={() => move(menu, menu+1)}><ArrowDown/>Posunout níž</Button>
    </Panel>}
  </fieldset>;
}

export function TagDetail({ owner, tags, recipes, tag }: Props & { tag: Tag }) {
  const router = useRouter();
  const { run, pending, error } = useTagAction(owner);
  const [panel, setPanel] = useState<"add" | "rename" | "more" | null>(null);
  const close = () => setPanel(null);
  const { id, name, count } = tag;
  const list = `/stitky?owner=${encodeURIComponent(owner)}`;
  const items = recipes.filter(r => r.tags.includes(tag.key));
  return <fieldset disabled={pending} className="min-w-0 space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      <h1 className="mr-auto min-w-0 font-heading text-[28px] font-semibold wrap-anywhere">{name}</h1>
      <Button className="px-2 text-green" variant="ghost" onClick={() => setPanel("rename")}>Přejmenovat</Button>
      <Button variant="secondary" size="icon" aria-label="Další možnosti" aria-haspopup="dialog" onClick={() => setPanel("more")}><Ellipsis/></Button>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm bg-wash px-3 py-1">
      <HomeSwitch tag={tag} change={() => run(async post => {
        await post("section", {id, enabled:!tag.je_sekce});
      })}/>
      <Button variant="ghost" className="px-1 text-green" onClick={() => run(async post => {
        const section = await post("share", {id});
        router.push(`${list}&sekce=${section}#sdileni`);
      })}><Share2/>Sdílet sekci</Button>
    </div>
    {!panel && error}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-heading text-xl font-semibold">{countLabel(count)}</h2>
      <Button onClick={() => setPanel("add")}><Plus/>Přidat recepty</Button>
    </div>
    <div className={grid}>
      {items.map(r => <Tile key={r.id} recipe={r} onClick={() => run(async post => {
        await post("assign", {id, add:[], remove:[r.id]}, `Odebrat „${r.title}“ ze štítku „${name}“? Recept zůstane uložený.`);
      })}/>)}
    </div>
    {panel === "add" && <AddRecipes owner={owner} tag={tag} recipes={recipes} close={close}/>}
    {panel === "rename" && <Panel title="Přejmenovat štítek" close={close} busy={pending}>
      <form className="space-y-3" onSubmit={e => {
        e.preventDefault();
        const value = new FormData(e.currentTarget).get("name");
        run(async post => {
          await post("rename", {id, name:value}, tag.collection ? "Přejmenovat i sdílenou sekci? Hosté si ponechají přístup." : undefined);
          close();
        });
      }}>
        <Input name="name" required maxLength={80} aria-label="Název štítku" defaultValue={name}/>
        {error}
        <Button className="w-full">Přejmenovat</Button>
      </form>
    </Panel>}
    {panel === "more" && <Panel title={name} close={close} busy={pending}>
      {tags.length > 1 && <form className="space-y-3" onSubmit={e => {
        e.preventDefault();
        const target = tags.find(t => t.id === Number(new FormData(e.currentTarget).get("target")))!;
        run(async post => {
          await post("merge", {id,target:target.id, confirmedGuests:{[target.key]:target.guests}}, `Sloučit „${name}“ do „${target.name}“? Sdílení původní sekce zanikne. Počet hostů cílové sekce je ${target.guests}. Hosté cílové sekce uvidí i přidané skupinové recepty.`);
          router.replace(list);
        });
      }}>
        <label>Sloučit do štítku
          <select className={selectClass} name="target">
            {tags.filter(t => t.id !== id).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <Button variant="secondary" className="w-full">Sloučit</Button>
      </form>}
      {error}
      <Button variant="destructiveOutline" onClick={() => run(async post => {
        await post("delete", {id}, `Smazat štítek „${name}“ (${count}) i jeho sdílení? Recepty zůstanou uložené.`);
        router.replace(list);
      })}><Trash2/>Smazat štítek</Button>
    </Panel>}
  </fieldset>;
}
