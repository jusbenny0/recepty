"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TurnstileWidget } from "@/components/TurnstileWidget";

interface Props {
  nastaveni?: boolean;
  siteKey: string | null;
  hotovo: (zmenitHeslo: boolean) => void;
  zpet: () => void;
}

export function OvereniKodu({ nastaveni = false, siteKey, hotovo, zpet }: Props) {
  const [zalozni, setZalozni] = useState(false);
  const [duvera, setDuvera] = useState(false);
  const [kod, setKod] = useState("");
  const [chyba, setChyba] = useState("");
  const [ceka, setCeka] = useState(false);
  const [chceCaptchu, setChceCaptchu] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [reset, setReset] = useState(0);

  async function over(e: React.FormEvent) {
    e.preventDefault();
    setChyba("");
    setCeka(true);
    try {
      const zadani = {
        code: kod.trim(),
        trustDevice: duvera,
        fetchOptions: captcha ? { headers: { "x-captcha-response": captcha } } : undefined,
      };
      const { data, error } = zalozni
        ? await authClient.twoFactor.verifyBackupCode(zadani)
        : await authClient.twoFactor.verifyTotp(zadani);
      if (error) {
        if (error.code === "CAPTCHA_REQUIRED") {
          setChceCaptchu(true);
          setChyba("Potvrďte, že nejste robot, a zkuste to znovu.");
        } else if (error.code === "ACCOUNT_TEMPORARILY_LOCKED") {
          setChyba("Příliš mnoho chybných kódů. Přihlaste se znovu za 15 minut.");
        } else if (error.status === 429) {
          setChyba("Příliš mnoho pokusů. Zkuste to za chvíli.");
        } else if (error.code === "INVALID_TWO_FACTOR_COOKIE" || error.code === "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE") {
          setChyba("Čas pro ověření vypršel. Přihlaste se znovu.");
        } else {
          setChyba(zalozni ? "Kód není platný. Zkuste jiný záložní kód." : "Kód nesedí. Zadejte aktuální kód z aplikace.");
        }
        return;
      }
      hotovo(Boolean(data.user && "mustChangePassword" in data.user && data.user.mustChangePassword));
    } catch {
      setChyba("Ověření se nepovedlo. Zkontrolujte připojení a zkuste to znovu.");
    } finally {
      if (captcha) {
        setCaptcha(null);
        setReset((n) => n + 1);
      }
      setCeka(false);
    }
  }

  return (
    <form onSubmit={over} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="druhyKod">{zalozni ? "Záložní kód" : "Šestimístný kód z aplikace"}</Label>
        <Input
          id="druhyKod"
          autoFocus
          autoComplete="one-time-code"
          autoCapitalize="none"
          spellCheck={false}
          inputMode={zalozni ? "text" : "numeric"}
          pattern={zalozni ? undefined : "[0-9]{6}"}
          required
          value={kod}
          onChange={(e) => setKod(e.target.value.replace(/\s/g, ""))}
          disabled={ceka}
        />
      </div>
      {!nastaveni && (
        <label className="flex min-h-11 items-center gap-3 text-ink">
          <input type="checkbox" className="size-5 shrink-0 accent-green" checked={duvera}
            onChange={(e) => setDuvera(e.target.checked)} disabled={ceka} />
          Na tomto zařízení se 30 dní neptat
        </label>
      )}
      {chceCaptchu && <TurnstileWidget siteKey={siteKey} onToken={setCaptcha} resetKlic={reset} />}
      {chyba && <p role="alert" className="text-danger">{chyba}</p>}
      <Button className="w-full" disabled={ceka || (chceCaptchu && !captcha)}>
        {nastaveni ? "Ověřit a zapnout" : "Přihlásit se"}
      </Button>
      {!nastaveni && (
        <Button type="button" className="w-full whitespace-normal px-2" variant="outline" disabled={ceka}
          onClick={() => { setZalozni(!zalozni); setKod(""); setChyba(""); }}>
          {zalozni ? "Použít kód z aplikace" : "Použít záložní kód"}
        </Button>
      )}
      <Button type="button" className="w-full" variant="link" disabled={ceka} onClick={zpet}>
        {nastaveni ? "Zrušit" : "Zpět k heslu"}
      </Button>
      {!nastaveni && zalozni && <p className="text-ink-2">Nemáte ani záložní kódy? Obraťte se na správce.</p>}
    </form>
  );
}
