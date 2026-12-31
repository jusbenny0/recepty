"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { odhlasit } from "@/lib/odhlaseni";

const kotvy: Record<string, string> = {
  "ucet-prihlaseni": "profil", "ucet-email": "zabezpeceni", "ucet-heslo": "zabezpeceni",
  "dve-faze": "zabezpeceni", "ucet-skupiny": "sdileni", "ucet-sekce": "sdileni",
  "ucet-data": "data", "ucet-smazat": "data",
};

// Fragment původního odkazu na /ucet zná jen prohlížeč.
export function Navrat() {
  const router = useRouter();
  useEffect(() => {
    const { hash, search } = window.location;
    const klic = hash.slice(1);
    if (Object.hasOwn(kotvy, klic)) router.replace(`/nastaveni/${kotvy[klic]}${search}${hash}`);
  }, [router]);
  return null;
}

export function Odhlaseni() {
  const [ceka, setCeka] = useState(false);
  const [chyba, setChyba] = useState(false);
  return (
    <div className="sm:hidden">
      <button type="button" className="flex min-h-14 w-full items-center gap-3 px-4 font-semibold text-green"
        onClick={async () => {
          setCeka(true);
          setChyba(false);
          try { await odhlasit(); } catch { setChyba(true); setCeka(false); }
        }} disabled={ceka}><LogOut className="size-5" />Odhlásit se</button>
      {chyba && <p role="alert" className="px-4 pb-4 text-danger">Odhlášení se nepovedlo. Zkuste to znovu.</p>}
    </div>
  );
}
