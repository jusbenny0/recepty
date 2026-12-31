"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { chybaZOdpovedi } from "@/lib/pripravit-fotku";
import type { Nabidka, Obdobi } from "@/lib/platby";

export function NabidkaFormular({ nabidka: n, sekce }: { nabidka?: Nabidka; sekce: { id: number; name: string }[] }) {
  const [obdobi, setObdobi] = useState<Obdobi>(n?.obdobi ?? "mesic");
  const [zprava, setZprava] = useState<{ chyba: boolean; text: string }>();
  const [ceka, setCeka] = useState(false);
  const router = useRouter();
  const id = `n${n?.id ?? "nova"}`;
  const predplatne = obdobi === "mesic" || obdobi === "rok";

  async function ulozit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formular = e.currentTarget;
    const f = new FormData(formular);
    setCeka(true);
    setZprava(undefined);
    try {
      const res = await fetch(n ? `/api/admin/nabidky/${n.id}` : "/api/admin/nabidky", {
        method: n ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nazev: f.get("nazev"), popis: f.get("popis"), obdobi,
          cena_kc: Number(f.get("cena_kc")), zkusebni_dny: Number(f.get("zkusebni_dny") ?? 0),
          psani: f.has("psani"), zapnuto: f.has("zapnuto"),
          prodej_od: f.get("prodej_od") || null, prodej_do: f.get("prodej_do") || null,
          sekce: f.getAll("sekce").map(Number),
        }),
      });
      if (res.ok) {
        setZprava({ chyba: false, text: "Uloženo." });
        if (!n) { formular.reset(); setObdobi("mesic"); }
        router.refresh();
      } else setZprava({ chyba: true, text: await chybaZOdpovedi(res, "Nabídku se nepodařilo uložit.") });
    } catch {
      setZprava({ chyba: true, text: "Nabídku se nepodařilo uložit. Zkontrolujte připojení." });
    }
    setCeka(false);
  }

  const volba = "flex min-h-11 items-center gap-3";
  const zaskrt = "size-5 shrink-0 accent-green";
  return (
    <form onSubmit={ulozit} className="space-y-4 py-4">
      <div className="space-y-1"><Label htmlFor={`${id}-nazev`}>Název</Label>
        <Input id={`${id}-nazev`} name="nazev" required maxLength={80} defaultValue={n?.nazev} /></div>
      <div className="space-y-1"><Label htmlFor={`${id}-popis`}>Popis</Label>
        <textarea id={`${id}-popis`} name="popis" maxLength={500} rows={3} defaultValue={n?.popis}
          className="block w-full rounded-sm border-[1.5px] border-line bg-paper px-4 py-2" /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1"><Label htmlFor={`${id}-obdobi`}>Období</Label>
          <select id={`${id}-obdobi`} value={obdobi} onChange={(e) => setObdobi(e.target.value as Obdobi)}
            className="block min-h-12 w-full rounded-sm border-[1.5px] border-line bg-paper px-3">
            <option value="zdarma">Zdarma</option><option value="mesic">Měsíčně</option>
            <option value="rok">Ročně</option><option value="jednorazove">Jednorázově (sekce natrvalo)</option>
          </select></div>
        {obdobi !== "zdarma" && <div className="space-y-1"><Label htmlFor={`${id}-cena`}>Cena v Kč</Label>
          <Input id={`${id}-cena`} name="cena_kc" type="number" inputMode="numeric" min={15} max={100000} required defaultValue={n?.cena_kc || ""} /></div>}
        {predplatne && <div className="space-y-1"><Label htmlFor={`${id}-dny`}>Zkušební dny</Label>
          <Input id={`${id}-dny`} name="zkusebni_dny" type="number" inputMode="numeric" min={0} max={90} defaultValue={n?.zkusebni_dny ?? 0} /></div>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1"><Label htmlFor={`${id}-od`}>Prodávat od (nepovinné)</Label>
          <Input id={`${id}-od`} name="prodej_od" type="date" defaultValue={n?.prodej_od ?? ""} /></div>
        <div className="space-y-1"><Label htmlFor={`${id}-do`}>Prodávat do (nepovinné)</Label>
          <Input id={`${id}-do`} name="prodej_do" type="date" defaultValue={n?.prodej_do ?? ""} /></div>
      </div>
      <fieldset>
        <legend className="font-semibold">Které sekce zpřístupní</legend>
        {!sekce.length && <p className="text-ink-2">Žádné sekce zatím nejsou. Vytvoří se ze štítku v receptech správce.</p>}
        {sekce.map((s) => <label key={s.id} className={volba}>
          <input type="checkbox" className={zaskrt} name="sekce" value={s.id} defaultChecked={n?.sekce.some((x) => x.id === s.id)} />
          <span className="break-words">{s.name}</span>
        </label>)}
      </fieldset>
      {obdobi !== "jednorazove" && <label className={volba}>
        <input type="checkbox" className={zaskrt} name="psani" defaultChecked={n?.psani} />Dovolí psát a upravovat vlastní recepty
      </label>}
      <label className={volba}><input type="checkbox" className={zaskrt} name="zapnuto" defaultChecked={n?.zapnuto} />Zapnuto</label>
      <Button type="submit" disabled={ceka}>Uložit</Button>
      {zprava && <p role={zprava.chyba ? "alert" : "status"} className={zprava.chyba ? "text-danger" : "text-green"}>{zprava.text}</p>}
    </form>
  );
}
