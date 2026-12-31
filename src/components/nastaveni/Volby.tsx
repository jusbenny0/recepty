"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Blok } from "./Radky";
import { Uprava, uloz } from "./Uprava";

export function Prepinac({ akce, nazev, zapnuto }: {
  akce: "obrazovka" | "zvuk" | "pozvanky"; nazev: string; zapnuto: boolean;
}) {
  return <Uprava nazev={nazev} hodnota={zapnuto ? "Zapnuto" : "Vypnuto"}
    akce={zapnuto ? "Vypnout" : "Zapnout"} proved={() => uloz({ akce, hodnota: !zapnuto })} />;
}

export function Vareni({ porce, skupina, skupiny, obrazovka, zvuk }: {
  porce: number; skupina: number | null; skupiny: { id: number; name: string }[]; obrazovka: boolean; zvuk: boolean;
}) {
  return (
    <>
      <Blok nadpis="Nový recept">
        <Uprava nazev="Výchozí počet porcí" hodnota={porce}
          proved={form => uloz({ akce: "porce", hodnota: Number(form.get("porce")) })}>
          <Label htmlFor="porce">Počet porcí od 1 do 99</Label>
          <Input id="porce" name="porce" type="number" inputMode="numeric" min={1} max={99} required
            className="w-28 bg-paper" defaultValue={porce} />
        </Uprava>
        {skupiny.length > 0 && <Uprava nazev="Kdo recept uvidí" hodnota={skupiny.find(g => g.id === skupina)?.name ?? "Jen já"}
          proved={form => uloz({ akce: "skupina", hodnota: Number(form.get("skupina")) || null })}>
          <Label htmlFor="skupina">Výchozí skupina</Label>
          <select className="block min-h-12 w-full rounded-sm border border-line bg-paper px-3" id="skupina" name="skupina" defaultValue={skupina ?? ""}>
            <option value="">Jen já</option>
            {skupiny.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <p>Nové recepty uvidí všichni ve vybrané skupině. Před uložením receptu můžete volbu změnit.</p>
        </Uprava>}
      </Blok>
      <Blok nadpis="Při vaření">
        <Prepinac nazev="Nechat obrazovku rozsvícenou" zapnuto={obrazovka} akce="obrazovka" />
        <Prepinac nazev="Zvuk minutky" zapnuto={zvuk} akce="zvuk" />
      </Blok>
      <p className="text-ink-2">Volby platí na všech zařízeních ve webovém Receptáři. Při úspoře baterie může telefon obrazovku zhasnout.</p>
    </>
  );
}
