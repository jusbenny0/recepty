"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

/** Jednoduchá vektorová značka G bez externích obrázků. */
function GoogleIkona() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.8-5H1.2v3.1C3.2 21.3 7.3 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.2 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3V6.6H1.2C.4 8.2 0 10.1 0 12s.4 3.8 1.2 5.4l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C18 1.2 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.6l4 3.1c1-2.9 3.7-4.9 6.8-4.9Z"
      />
    </svg>
  );
}

export function chybaZGooglu(code: string | null, opts: { registrace?: boolean } = {}): string | null {
  if (!code) return null;
  if (code === "account_not_linked") {
    return "Účet s tímto e-mailem už existuje, ale adresa není ověřená. Přihlaste se prosím jménem nebo e-mailem a připojte Google v Nastavení.";
  }
  if (code === "signup_disabled") {
    return opts.registrace
      ? "Účet s tímto e-mailem ještě neexistuje. Nový účet si nejprve založte na stránce registrace."
      : "Registrace nových účtů je zatím zavřená. Pokud už účet máte, přihlaste se jménem nebo e-mailem.";
  }
  if (code === "SOUHLAS_CHYBI") {
    return "Pro založení účtu je potřeba souhlasit s podmínkami na stránce registrace.";
  }
  if (code === "email_not_verified" || code === "EMAIL_NOT_VERIFIED") {
    return "Google u tohoto účtu nemá ověřený e-mail. Použijte prosím přihlášení jménem nebo e-mailem.";
  }
  if (code === "access_denied") {
    return "Přihlášení přes Google bylo zrušeno.";
  }
  return "Přihlášení přes Google se nepovedlo. Zkuste to prosím znovu.";
}

export function GoogleTlacitko({
  callbackURL,
  errorCallbackURL,
  requestSignUp = false,
  souhlas = false,
  disabled = false,
  predOdeslanim,
  onError,
}: {
  callbackURL: string;
  errorCallbackURL: string;
  requestSignUp?: boolean;
  souhlas?: boolean;
  disabled?: boolean;
  predOdeslanim?: () => boolean;
  onError: (message: string) => void;
}) {
  const [ceka, setCeka] = useState(false);

  async function prihlasit() {
    if (predOdeslanim && !predOdeslanim()) return;
    setCeka(true);
    try {
      const payload = {
        provider: "google" as const,
        callbackURL,
        errorCallbackURL,
        ...(requestSignUp ? { requestSignUp: true, souhlas: Boolean(souhlas) } : { requestSignUp: false }),
      };
      const res = await authClient.signIn.social(payload as Parameters<typeof authClient.signIn.social>[0]);
      if (res?.error) {
        onError(chybaZGooglu(res.error.code ?? null, { registrace: requestSignUp }) ?? "Přihlášení přes Google se nepovedlo.");
        setCeka(false);
      }
    } catch {
      onError("Nepodařilo se spojit se serverem. Zkuste to prosím znovu.");
      setCeka(false);
    }
  }

  return (
    <Button type="button" variant="outline" className="w-full bg-paper" disabled={disabled || ceka} onClick={prihlasit}>
      {ceka ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIkona />}
      <span>{ceka ? "Přesměrovávám..." : "Pokračovat přes Google"}</span>
    </Button>
  );
}
