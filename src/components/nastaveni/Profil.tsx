"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { chybaZOdpovedi, pripravitFotku } from "@/lib/pripravit-fotku";
import { Avatar, Blok, Radek } from "./Radky";
import { SeznamAkci, Uprava, uloz } from "./Uprava";

export function Profil({ jmeno, verze, login, maHeslo = true, maGoogle = false }: { jmeno: string; verze: string | null; login: string | null; maHeslo?: boolean; maGoogle?: boolean }) {
  async function fotka(data: FormData) {
    const soubor = data.get("fotka");
    if (!(soubor instanceof File) || !soubor.size) return "Vyberte fotku.";
    const res = await fetch("/api/nastaveni/fotka", { method: "POST", body: await pripravitFotku(soubor) });
    return res.ok ? null : chybaZOdpovedi(res, "Vyberte jinou fotku.");
  }
  return (
    <Blok id="ucet-prihlaseni">
      <Uprava nazev="Profilová fotka" hodnota={<Avatar jmeno={jmeno} verze={verze} />}
        akce={verze ? "Změnit fotku" : "Přidat fotku"} proved={fotka}>
        <Label htmlFor="fotka">Vyberte obrázek do 10 MB</Label>
        <Input type="file" id="fotka" name="fotka" accept="image/*" required className="h-auto bg-paper py-3" />
      </Uprava>
      <SeznamAkci>
        {verze && <Uprava nazev="Použít iniciály" akce="Odebrat fotku" hotovo="Fotka je odebraná." potvrdit="Odebrat fotku" nebezpeci
          proved={async () => (await fetch("/api/nastaveni/fotka", { method: "DELETE" })).ok ? null : "Fotku se nepodařilo odebrat."}>
          <p>Fotka se smaže a místo ní uvidíte iniciály.</p>
        </Uprava>}
      </SeznamAkci>
      <Uprava nazev="Zobrazované jméno" hodnota={jmeno} proved={data => uloz({ akce: "jmeno", hodnota: data.get("jmeno") })}>
        <Label htmlFor="jmeno">Jméno u receptů a ve skupinách</Label>
        <Input id="jmeno" name="jmeno" autoComplete="name" defaultValue={jmeno} required maxLength={60} className="bg-paper" />
      </Uprava>
      <Radek nazev="Uživatelské jméno pro přihlášení">{login || (!maHeslo && maGoogle ? "Přihlašujete se přes Google." : maGoogle ? "Přihlašujete se e-mailem nebo přes Google." : "Přihlašujete se e-mailem.")}</Radek>
    </Blok>
  );
}
