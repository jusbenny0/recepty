"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { volejApi } from "@/components/skupiny/api";
import type { collectionDetail } from "@/lib/slozky";

type Detail = Awaited<ReturnType<typeof collectionDetail>>;
const card = "mt-6 min-w-0 space-y-4 rounded-sm border border-rule bg-wash p-4 sm:p-6";
const heading = "font-heading text-xl font-semibold text-ink";

function useRequest() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  function send(method: string, url: string, body?: unknown, success?: (data: { id: number; odkaz: string }) => void) {
    setError("");
    setSaved(false);
    start(async () => {
      const result = await volejApi<{ id: number; odkaz: string }>(method, url, body);
      if (!result.ok) return setError(result.error);
      if (success) success(result.data);
      else { setSaved(true); router.refresh(); }
    });
  }
  const alert = error ? <p role="alert" className="text-danger">{error}</p> : saved && <p role="status" className="text-green">Uloženo</p>;
  return { send, pending, alert, router };
}

export function NovaSlozka() {
  const { send, pending, alert, router } = useRequest();
  return (
    <form className={card} onSubmit={e => {
      e.preventDefault();
      const name = new FormData(e.currentTarget).get("name");
      send("POST", "/api/slozky", { name }, data => router.push(`/slozky/${data.id}`));
    }}>
      <h2 className={heading}>Nová složka</h2>
      <Label className="block">Název složky
        <Input className="mt-1" name="name" required maxLength={80} placeholder="Například Vánoční recepty" />
      </Label>
      <Button disabled={pending}>Založit složku</Button>
      {alert}
    </form>
  );
}

export function Prijmout({ token }: { token: string }) {
  const { send, pending, alert, router } = useRequest();
  return (
    <div className="space-y-3">
      <Button disabled={pending} onClick={() => send("POST", `/api/slozka-pozvanka/${token}/prijmout`, undefined,
        data => router.replace(`/slozky/${data.id}`))}>Přijmout pozvánku</Button>
      {alert}
    </div>
  );
}

// datetime-local používá čas zařízení. Při uložení pošleme jednoznačný okamžik v UTC.
function Datum({ name, label, value }: { name: string; label: string; value: Date | null }) {
  return (
    <Label className="block min-w-0">{label}
      <Input key={value?.toISOString() ?? ""} type="datetime-local" name={name} className="mt-1 min-w-0 px-2"
        ref={input => {
          if (input && value) input.defaultValue = new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        }} />
    </Label>
  );
}

function instant(value: FormDataEntryValue | null) {
  return value ? new Date(String(value)).toISOString() : null;
}

function Nastaveni({ folder }: Pick<Detail, "folder">) {
  const { send, pending, alert } = useRequest();
  return (
    <form className={card} onSubmit={e => {
      e.preventDefault();
      const form = new FormData(e.currentTarget);
      send("PATCH", `/api/slozky/${folder.id}`, {
        name: form.get("name"), description: form.get("description"),
        available_from: instant(form.get("from")), available_until: instant(form.get("until")),
      });
    }}>
      <h2 className={heading}>Nastavení složky</h2>
      <Label className="block">Název<Input name="name" required maxLength={80} defaultValue={folder.name} /></Label>
      <Label className="block">Krátký popis<Input name="description" maxLength={500} defaultValue={folder.description} /></Label>
      <p className="text-ink-2">Čas podle vašeho zařízení. Prázdné pole znamená bez omezení.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Datum name="from" label="Dostupná od" value={folder.available_from} />
        <Datum name="until" label="Dostupná do" value={folder.available_until} />
      </div>
      <Button disabled={pending}>Uložit nastavení</Button>
      {alert}
    </form>
  );
}

type Management = NonNullable<Detail["management"]>;
function Pozvanky({ url, invites, days }: { url: string; invites: Management["invites"]; days: number }) {
  const { send, pending, alert, router } = useRequest();
  const [link, setLink] = useState("");
  const endpoint = url + "/pozvanky";
  return (
    <section className={card}>
      <h2 className={heading}>Pozvat odkazem</h2>
      <p className="text-ink-2">Odkaz platí {days} dní. Přístup běží od přijetí, nejdéle do konce dostupnosti složky.</p>
      <form className="space-y-4" onSubmit={e => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        send("POST", endpoint, { accessDays: Number(form.get("days")) || null, maxUses: Number(form.get("uses")) },
          data => { setLink(data.odkaz); router.refresh(); });
      }}>
        <Label className="block">Počet dní přístupu (prázdné pro neomezený)
          <Input name="days" type="number" min={1} max={36500} defaultValue={30} />
        </Label>
        <Label className="block">Počet použití odkazu
          <Input name="uses" type="number" required min={1} max={20} defaultValue={1} />
        </Label>
        <Button disabled={pending}>Vytvořit odkaz</Button>
      </form>
      {link && <Label className="block">Odkaz si zkopírujte, později už se neukáže
        <Input value={link} readOnly onFocus={e => e.currentTarget.select()} />
      </Label>}
      {invites.map(inv => (
        <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-3">
          <span>Do {inv.expires_at.toLocaleDateString("cs-CZ", { timeZone: "Europe/Prague" })} · použito {inv.uses} z {inv.max_uses}
            {inv.access_days ? ` · počet dní přístupu ${inv.access_days}` : " · bez konce"}</span>
          <Button variant="outline" disabled={pending} onClick={() => send("DELETE", `${endpoint}?id=${inv.id}`, undefined,
            () => { setLink(""); router.refresh(); })}>Zrušit odkaz</Button>
        </div>
      ))}
      {alert}
    </section>
  );
}

function Host({ url, person }: { url: string; person: Management["people"][number] }) {
  const { send, pending, alert } = useRequest();
  return (
    <form className="space-y-3 border-t border-rule pt-4" onSubmit={e => {
      e.preventDefault();
      const expires_at = instant(new FormData(e.currentTarget).get("expires"));
      send("PATCH", url, { userId: person.id, expires_at });
    }}>
      <p className="break-words font-semibold">{person.name}</p>
      <Datum name="expires" label="Přístup do (prázdné pro neomezený)" value={person.expires_at} />
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} variant="outline">Uložit</Button>
        <Button disabled={pending} variant="ghost" type="button" onClick={() =>
          send("PATCH", url, { userId: person.id, remove: true })}>Odebrat přístup</Button>
      </div>
      {alert}
    </form>
  );
}

export function Sprava({ folder, management, days }: Pick<Detail, "folder"> & { management: Management; days: number }) {
  const { send, pending, alert, router } = useRequest();
  const url = `/api/slozky/${folder.id}`;
  const { choices, items, people, invites } = management;
  const move = (recipeId: number, action: string) => send("PATCH", url, { recipeId, action });
  return (
    <div className="mx-auto max-w-[640px]">
      <section className={card}>
        <h2 className={heading}>Recepty ve složce</h2>
        {choices.length ? (
          <form className="space-y-3" onSubmit={e => {
            e.preventDefault();
            move(Number(new FormData(e.currentTarget).get("recipe")), "add");
          }}>
            <Label className="block">Vyberte recept
              <select name="recipe" className="mt-1 block h-12 w-full rounded-sm border border-line bg-paper px-3 text-base">
                {choices.map(r => <option key={r.id} value={r.id}>{r.title}</option>)}
              </select>
            </Label>
            <Button disabled={pending}>Přidat recept</Button>
          </form>
        ) : <p>Žádné další recepty k přidání.</p>}
        {items.map((r, i) => (
          <div key={r.id} className="space-y-2 border-t border-rule pt-3">
            <p className="break-words font-semibold">{i + 1}. {r.title}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" disabled={pending || !i} onClick={() => move(r.id, "up")}>Nahoru</Button>
              <Button variant="outline" size="sm" disabled={pending || i === items.length - 1} onClick={() => move(r.id, "down")}>Dolů</Button>
              <Button variant="ghost" size="sm" disabled={pending} onClick={() => move(r.id, "remove")}>Odebrat</Button>
            </div>
          </div>
        ))}
        {alert}
      </section>
      <Nastaveni folder={folder} />
      <Pozvanky url={url} invites={invites} days={days} />
      <section className={card}>
        <h2 className={heading}>Lidé s přístupem</h2>
        {!people.length && <p>Pozvánku zatím nikdo nepřijal.</p>}
        {people.map(p => <Host key={p.id} url={url} person={p} />)}
      </section>
      <Button className="mt-6" variant="destructiveOutline" disabled={pending} onClick={() => {
        if (window.confirm("Smazat složku? Recepty zůstanou uložené.")) send("DELETE", url, undefined, () => router.replace("/slozky"));
      }}>Smazat složku</Button>
    </div>
  );
}
