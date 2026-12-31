"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { chybaZOdpovedi } from "@/lib/pripravit-fotku";
import { Radek } from "./Radky";

export async function uloz(data: object) {
  const res = await fetch("/api/nastaveni", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  return res.ok ? null : chybaZOdpovedi(res, "Změnu se nepodařilo uložit. Zkuste to znovu.");
}

// Při odebrání položky zmizí i její řádek, potvrzení proto zůstává u seznamu.
const Oznameni = createContext<((text: string) => void) | null>(null);

export function SeznamAkci({ children }: { children: ReactNode }) {
  const [stav, oznam] = useState("");
  useEffect(() => {
    if (!stav) return;
    const timeout = setTimeout(() => oznam(""), 5000);
    return () => clearTimeout(timeout);
  }, [stav]);
  return (
    <Oznameni.Provider value={oznam}>
      {children}
      {stav && <p className="py-4 text-green" role="status">{stav}</p>}
    </Oznameni.Provider>
  );
}

interface Props {
  nazev: ReactNode;
  hodnota?: ReactNode;
  akce?: string;
  potvrdit?: string;
  hotovo?: string;
  children?: ReactNode;
  proved: (form: FormData) => Promise<string | null>;
  obnovit?: boolean;
  prepinac?: boolean;
  nebezpeci?: boolean;
}

export function Uprava({ nazev, hodnota, akce = "Změnit", potvrdit = "Uložit", hotovo = "Uloženo.",
  children, proved, prepinac, obnovit = true, nebezpeci = false }: Props) {
  const [otevreno, otevrit] = useState(false);
  const [chyba, nastavChybu] = useState("");
  const [zprava, oznam] = useState("");
  const [ceka, spust] = useTransition();
  const router = useRouter();
  const id = useId();
  const seznam = useContext(Oznameni);
  const formular = useRef<HTMLFormElement>(null);
  const tlacitko = useRef<HTMLButtonElement>(null);
  const obnovitFokus = useRef(false);
  useEffect(() => {
    if (otevreno) {
      obnovitFokus.current = true;
      formular.current?.querySelector<HTMLElement>("input, select, button")?.focus();
    } else if (obnovitFokus.current) {
      tlacitko.current?.focus();
      obnovitFokus.current = false;
    }
  }, [otevreno]);
  useEffect(() => {
    if (!zprava || !obnovit) return;
    const timeout = setTimeout(() => oznam(""), 5000);
    return () => clearTimeout(timeout);
  }, [zprava, obnovit]);

  function zavrit() {
    otevrit(false);
    nastavChybu("");
  }

  function odeslat(data: FormData) {
    nastavChybu("");
    oznam("");
    spust(async () => {
      try {
        const problem = await proved(data);
        if (problem) return nastavChybu(problem);
        if (obnovit) router.refresh();
        otevrit(false);
        (seznam ?? oznam)(hotovo);
      } catch {
        nastavChybu("Zkontrolujte připojení k internetu a zkuste to znovu.");
      }
    });
  }

  return (
    <div>
      <Radek nazev={nazev} akce={prepinac !== undefined && typeof nazev === "string"
        ? <Switch checked={prepinac} label={nazev} disabled={ceka} onChange={() => odeslat(new FormData())}/>
        : !otevreno && (
        <Button ref={tlacitko} type="button" variant="link" size="sm" className="h-auto max-w-full whitespace-nowrap px-0"
          disabled={ceka} aria-expanded={children ? otevreno : undefined} aria-controls={children ? id : undefined}
          aria-label={typeof nazev === "string" ? `${akce} – ${nazev}` : undefined}
          onClick={() => {
            if (!children) return odeslat(new FormData());
            oznam("");
            otevrit(true);
          }}>{ceka ? "Ukládám…" : akce}</Button>
      )}>{hodnota}</Radek>
      <div id={id}>
        {otevreno && (
          <form ref={formular} onSubmit={e => { e.preventDefault(); odeslat(new FormData(e.currentTarget)); }} className="pb-5"
            onKeyDown={e => { if (e.key === "Escape" && !ceka) zavrit(); }}>
            <fieldset disabled={ceka} className="min-w-0 space-y-4">
              {children}
              {chyba && <p role="alert" className="text-danger">{chyba}</p>}
              <div className="flex flex-wrap gap-3">
                <Button type="submit" variant={nebezpeci ? "destructive" : "default"} disabled={ceka}
                  className="h-auto max-w-full whitespace-normal py-2">{ceka ? "Ukládám…" : potvrdit}</Button>
                <Button type="button" variant="outline" disabled={ceka}
                  onClick={zavrit}>Zrušit</Button>
              </div>
            </fieldset>
          </form>
        )}
        {!otevreno && chyba && <p className="pb-4 text-danger" role="alert">{chyba}</p>}
        {zprava && <p role="status" className="flex items-start gap-2 pb-4 text-green">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden />{zprava}
        </p>}
      </div>
    </div>
  );
}
