"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { chybaZOdpovedi } from "@/lib/pripravit-fotku";

/** Pokladna i portál běží u platební brány; odpověď je jen adresa, kam přejít. */
function useBrana(adresa: string) {
  const [chyba, setChyba] = useState("");
  const [ceka, setCeka] = useState(false);
  async function otevrit(data?: object) {
    setCeka(true);
    setChyba("");
    try {
      const res = await fetch(adresa, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data ?? {}),
      });
      if (res.ok) return window.location.assign((await res.json()).url);
      setChyba(await chybaZOdpovedi(res, "Platbu se nepodařilo otevřít. Zkuste to znovu."));
    } catch {
      setChyba("Platbu se nepodařilo otevřít. Zkontrolujte připojení.");
    }
    setCeka(false);
  }
  return { chyba, ceka, otevrit };
}

export function Koupit({ nabidkaId }: { nabidkaId: number }) {
  const [souhlas, setSouhlas] = useState(false);
  const { chyba, ceka, otevrit } = useBrana("/api/platby/pokladna");
  return (
    <div className="space-y-3">
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="size-5 shrink-0 accent-green" checked={souhlas} onChange={(e) => setSouhlas(e.target.checked)} />
        <span>Souhlasím s <Link href="/podminky" className="text-green underline">podmínkami používání</Link>.</span>
      </label>
      <Button disabled={!souhlas || ceka} onClick={() => otevrit({ nabidkaId, souhlas })}>Objednat a zaplatit</Button>
      {chyba && <p role="alert" className="text-danger">{chyba}</p>}
    </div>
  );
}

export function Portal() {
  const { chyba, ceka, otevrit } = useBrana("/api/platby/portal");
  return (
    <div className="space-y-2 py-4">
      <Button variant="outline" disabled={ceka} onClick={() => otevrit()}>Spravovat nebo zrušit platbu</Button>
      {chyba && <p role="alert" className="text-danger">{chyba}</p>}
    </div>
  );
}
