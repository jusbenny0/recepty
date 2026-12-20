"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, CheckCircle2, CookingPot, Loader2 } from "lucide-react";
import { TurnstileWidget } from "@/components/TurnstileWidget";

// Stejný text vrací /api/zapomenute-heslo; tady jen pro případ, že odpověď text nemá.
const DEFAULT_MESSAGE =
  "Žádost jsme přijali. Pokud máte u účtu e-mail, poslali jsme vám na něj odkaz na nové heslo. " +
  "Jinak vám správce nastaví dočasné heslo, které si po přihlášení změníte.";

export function ForgotPasswordForm({ turnstileSiteKey = null }: { turnstileSiteKey?: string | null }) {
  const [username, setUsername] = useState("");
  // D7: token Turnstile (jen se zapnutým Turnstile; jinak null a server ho nechce)
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanUsername = username.trim();
    if (!cleanUsername) {
      setError("Zadejte své uživatelské jméno nebo e-mail.");
      return;
    }

    if (turnstileSiteKey && !captcha) {
      setError("Potvrďte prosím, že nejste robot (políčko nad tlačítkem).");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/zapomenute-heslo", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(captcha ? { "x-captcha-response": captcha } : {}) },
        body: JSON.stringify({ identifikator: cleanUsername }),
      });
      const data = (await res.json().catch(() => null)) as { message?: string; error?: string } | null;
      if (res.status === 403) {
        setError("Ověření, že nejste robot, se nepovedlo. Zkuste to prosím znovu.");
      } else if (res.status === 429) {
        setError(data?.error ?? "Příliš mnoho žádostí. Zkuste to prosím za chvíli znovu.");
      } else if (!res.ok) {
        setError("Žádost se nepodařilo odeslat. Zkuste to prosím znovu.");
      } else {
        setSentMessage(data?.message ?? DEFAULT_MESSAGE);
      }
    } catch {
      setError("Nepodařilo se spojit se serverem. Zkontrolujte připojení k internetu a zkuste to znovu.");
    } finally {
      setLoading(false);
      // token Turnstile platí jen jednou
      if (turnstileSiteKey) setCaptchaReset((n) => n + 1);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-paper px-5 py-14">
      <div className="w-full max-w-[400px] rounded-sm border border-rule bg-wash p-6 sm:p-9">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-sm bg-green">
            <CookingPot className="h-6 w-6 text-white" strokeWidth={1.75} />
          </span>
          <h1 className="font-heading text-[26px] font-semibold leading-tight text-ink">
            Zapomenuté heslo
          </h1>
          {!sentMessage && (
            <p className="max-w-[30ch] text-base text-ink-2">
              Napište své uživatelské jméno nebo e-mail. Pošleme vám odkaz na nové heslo, nebo vám dočasné heslo nastaví správce.
            </p>
          )}
        </div>

        {sentMessage ? (
          <div className="mt-7 space-y-6">
            <div className="flex items-start gap-3 rounded-sm border border-rule bg-paper p-4" role="status">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green" />
              <p className="text-base text-ink">{sentMessage}</p>
            </div>
            <Link href="/login" className={buttonVariants({ className: "w-full" })}>
              Zpět na přihlášení
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-7 space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="username">Uživatelské jméno nebo e-mail</Label>
              <Input
                id="username"
                type="text"
                autoComplete="username"
                required
                maxLength={254}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={loading}
                className="bg-paper"
              />
            </div>

            <TurnstileWidget siteKey={turnstileSiteKey} onToken={setCaptcha} resetKlic={captchaReset} />

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Odesílám...</span>
                </>
              ) : (
                <span>Požádat o nové heslo</span>
              )}
            </Button>

            {error && (
              <p className="text-base text-danger" role="alert">
                {error}
              </p>
            )}

            <Link
              href="/login"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-base font-semibold text-ink-2 transition-colors hover:text-green"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Zpět na přihlášení</span>
            </Link>
          </form>
        )}
      </div>
    </div>
  );
}
