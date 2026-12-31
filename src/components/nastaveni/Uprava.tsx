"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { chybaZOdpovedi } from "@/lib/pripravit-fotku";
import { Radek } from "./Radky";

export async function uloz(data: object) {
  const res = await fetch("/api/nastaveni", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  return res.ok ? null : chybaZOdpovedi(res, "Změnu se nepodařilo uložit. Zkuste to znovu.");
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
  nebezpeci?: boolean;
}

export function Uprava({ nazev, hodnota, akce = "Změnit", potvrdit = "Uložit", hotovo = "Uloženo.",
  children, proved, obnovit = true, nebezpeci = false }: Props) {
  const [otevreno, otevrit] = useState(false);
  const [chyba, nastavChybu] = useState("");
  const [zprava, oznam] = useState("");
  const [ceka, spust] = useTransition();
  const router = useRouter();
  const id = useId();

  function odeslat(data: FormData) {
    nastavChybu("");
    oznam("");
    spust(async () => {
      try {
        const problem = await proved(data);
        if (problem) return nastavChybu(problem);
        if (obnovit) router.refresh();
        otevrit(false);
        oznam(hotovo);
      } catch {
        nastavChybu("Zkontrolujte připojení k internetu a zkuste to znovu.");
      }
    });
  }

  return (
    <div>
      <Radek nazev={nazev} akce={!otevreno && (
        <Button type="button" variant="link" size="sm" className="h-auto max-w-full whitespace-normal px-0"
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
          <form onSubmit={e => { e.preventDefault(); odeslat(new FormData(e.currentTarget)); }} className="pb-5">
            <fieldset disabled={ceka} className="min-w-0 space-y-4">
              {children}
              {chyba && <p role="alert" className="text-danger">{chyba}</p>}
              <div className="flex flex-wrap gap-3">
                <Button type="submit" variant={nebezpeci ? "destructive" : "default"} disabled={ceka}
                  className="h-auto max-w-full whitespace-normal py-2">{ceka ? "Ukládám…" : potvrdit}</Button>
                <Button type="button" variant="outline" disabled={ceka}
                  onClick={() => { otevrit(false); nastavChybu(""); }}>Zrušit</Button>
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
