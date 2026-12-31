"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, LogOut, Settings, Shield, UserRound, Users } from "lucide-react";
import { odhlasit } from "@/lib/odhlaseni";
import type { NavbarUser } from "@/components/Navbar";

const polozka = "flex min-h-12 w-full items-center gap-3 rounded-sm px-3 font-semibold hover:bg-paper hover:text-green";

export function NabidkaUctu({ user, zadosti }: { user: NavbarUser; zadosti: number }) {
  const [otevreno, otevrit] = useState(false);
  const [chyba, nastavChybu] = useState(false);
  const [ceka, setCeka] = useState(false);
  const nabidka = useRef<HTMLDivElement>(null);
  const tlacitko = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!otevreno) return;
    function zavrit(e: Event) {
      if (!nabidka.current?.contains(e.target as Node)) otevrit(false);
    }
    document.addEventListener("pointerdown", zavrit);
    document.addEventListener("focusin", zavrit);
    return () => {
      document.removeEventListener("pointerdown", zavrit);
      document.removeEventListener("focusin", zavrit);
    };
  }, [otevreno]);
  const jmeno = user.displayUsername || user.name || user.username || "Nastavení";
  return (
    <div ref={nabidka} className="relative" onKeyDown={e => {
      if (e.key === "Escape") { otevrit(false); tlacitko.current?.focus(); }
    }}>
      <button ref={tlacitko} type="button" className="flex min-h-12 items-center gap-1 rounded-sm px-2 font-semibold hover:bg-paper aria-expanded:bg-paper"
        aria-expanded={otevreno} onClick={() => otevrit(!otevreno)} title={jmeno}>
        <UserRound className="size-5 max-lg:hidden" aria-hidden />
        <span className="max-w-20 truncate md:max-w-32 lg:max-w-44">{jmeno}</span>
        <ChevronDown className="size-4" aria-hidden />
        {user.isAdmin && zadosti > 0 && <span className="nums rounded-sm bg-green px-1 text-sm text-white">
          {zadosti}<span className="sr-only"> žádostí o nové heslo</span>
        </span>}
      </button>
      {otevreno && (
        <nav aria-label="Nabídka účtu" className="absolute right-0 top-full mt-2 w-60 rounded-sm border border-rule-strong bg-wash p-2 shadow-sm">
          <Link className={polozka} onClick={() => otevrit(false)} href="/nastaveni"><Settings className="size-5" />Nastavení</Link>
          <Link className={polozka} onClick={() => otevrit(false)} href="/skupiny"><Users className="size-5" />Skupiny</Link>
          {user.isAdmin && <Link className={polozka} onClick={() => otevrit(false)} href="/admin"><Shield className="size-5" />Správa{zadosti > 0 && ` (${zadosti})`}</Link>}
          <div className="mt-1 border-t border-rule pt-1">
            <button type="button" className={polozka} disabled={ceka} onClick={async () => {
              setCeka(true);
              nastavChybu(false);
              try { await odhlasit(); } catch { nastavChybu(true); setCeka(false); }
            }}><LogOut className="size-5" />Odhlásit</button>
            {chyba && <p role="alert" className="px-3 text-danger">Odhlášení se nepovedlo. Zkuste to znovu.</p>}
          </div>
        </nav>
      )}
    </div>
  );
}
