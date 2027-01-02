"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Blok, Radek } from "./Radky";
import { Uprava } from "./Uprava";

function chybaPripojeni(code: string | null): string | null {
  if (!code) return null;
  if (code === "account_already_linked_to_different_user" || code === "SOCIAL_ACCOUNT_ALREADY_LINKED") {
    return "Tento účet Google je už připojený k jinému účtu v Receptáři.";
  }
  if (code === "unable_to_link_account" || code === "email_not_verified" || code === "EMAIL_NOT_VERIFIED") {
    return "Účet Google nemá ověřený e-mail nebo se ho nepodařilo připojit.";
  }
  if (code === "access_denied") {
    return "Připojení účtu Google bylo zrušeno.";
  }
  return "Účet Google se nepodařilo připojit. Zkuste to prosím znovu.";
}

function chybaOdpojeni(code?: string): string {
  if (code === "SESSION_NOT_FRESH") {
    return "Z bezpečnostních důvodů se prosím nejprve znovu přihlaste a pak Google odpojte.";
  }
  if (code === "FAILED_TO_UNLINK_LAST_ACCOUNT") {
    return "Poslední způsob přihlášení nejde odpojit.";
  }
  return "Účet Google se nepodařilo odpojit. Zkuste to prosím znovu.";
}

export function GoogleUcet({
  pripojeno,
  accountId,
  muzeOdpojit,
  zapnuto,
  chybaKod = null,
  uspech = false,
}: {
  pripojeno: boolean;
  accountId: string | null;
  muzeOdpojit: boolean;
  zapnuto: boolean;
  chybaKod?: string | null;
  uspech?: boolean;
}) {
  const [ceka, setCeka] = useState(false);
  const [chyba, setChyba] = useState<string | null>(() => chybaPripojeni(chybaKod));

  if (!zapnuto && !pripojeno) return null;

  async function pripojit() {
    setChyba(null);
    setCeka(true);
    try {
      const res = await authClient.linkSocial({
        provider: "google",
        callbackURL: "/nastaveni/zabezpeceni?google=pripojeno",
        errorCallbackURL: "/nastaveni/zabezpeceni",
      });
      if (res?.error) {
        setChyba("Účet Google se nepodařilo připojit. Zkuste to prosím znovu.");
        setCeka(false);
      }
    } catch {
      setChyba("Zkontrolujte připojení k internetu a zkuste to znovu.");
      setCeka(false);
    }
  }

  async function odpojit() {
    if (!accountId) return "Účet Google nebyl nalezen.";
    const { error } = await authClient.unlinkAccount({ accountId });
    return error ? chybaOdpojeni(error.code) : null;
  }

  return (
    <Blok nadpis="Přihlášení přes Google">
      {pripojeno ? (
        muzeOdpojit && accountId ? (
          <Uprava
            nazev="Google"
            hodnota="Připojeno. Můžete se přihlašovat i přes Google."
            akce="Odpojit"
            potvrdit="Odpojit Google"
            hotovo="Účet Google byl odpojen."
            nebezpeci
            proved={odpojit}
          >
            <p>Po odpojení se už tímto účtem Google nepřihlásíte. Zůstane vám přihlášení heslem.</p>
          </Uprava>
        ) : (
          <Radek nazev="Google">
            Připojeno. Google je váš jediný způsob přihlášení, proto nejde odpojit. Nejdřív si nastavte heslo výše.
          </Radek>
        )
      ) : (
        <Radek
          nazev="Google"
          akce={
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto max-w-full whitespace-nowrap px-0"
              disabled={ceka}
              onClick={pripojit}
            >
              {ceka ? "Přesměrovávám…" : "Připojit"}
            </Button>
          }
        >
          Nepřipojeno. Pak se můžete přihlašovat jedním kliknutím přes Google.
        </Radek>
      )}
      {uspech && (
        <p role="status" className="flex items-start gap-2 py-4 text-green">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden />
          Účet Google byl připojen.
        </p>
      )}
      {chyba && (
        <p role="alert" className="py-4 text-danger">
          {chyba}
        </p>
      )}
    </Blok>
  );
}
