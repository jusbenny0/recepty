"use client";

/**
 * Registrace e-mailem (D7, docs/PRODUKCE.md kap. 3.1, 5.1). Volá `POST /api/auth/sign-up/email` s `souhlas: true`
 * (server ho vyžaduje, src/lib/auth.ts) a tokenem Turnstile, je-li zapnutý. Odpověď na existující adresu je
 * stejná jako na novou (Better Auth), majitel adresy dostane e-mail „Účet už máte“.
 */
import { MIN_DELKA_HESLA } from "@/lib/heslo";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { chybaZGooglu, GoogleTlacitko } from "@/components/GoogleTlacitko";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/PasswordInput";
import { Label } from "@/components/ui/label";
import { CheckCircle2, CookingPot, Loader2 } from "lucide-react";
import { TurnstileWidget } from "@/components/TurnstileWidget";


function hlaska(status: number, code: string | undefined): string {
  if (code === "SOUHLAS_CHYBI") return "Zaškrtněte prosím souhlas s podmínkami.";
  if (code === "JMENO_NEPLATNE") return "Jméno musí mít 1 až 60 znaků.";
  if (code === "PASSWORD_TOO_SHORT") return `Heslo musí mít aspoň ${MIN_DELKA_HESLA} znaků.`;
  if (code === "PASSWORD_TOO_LONG") return "Heslo je příliš dlouhé.";
  if (code === "INVALID_EMAIL") return "Zkontrolujte prosím e-mailovou adresu.";
  if (status === 403) return "Ověření, že nejste robot, se nepovedlo. Zkuste to prosím znovu.";
  if (status === 429) return "Příliš mnoho pokusů. Zkuste to prosím později.";
  if (status === 400 || status === 422) return "Registraci se nepodařilo dokončit. Zkontrolujte prosím údaje.";
  return "Registrace se nepovedla. Zkuste to prosím znovu.";
}

export function RegistraceForm({
  google = false,
  turnstileSiteKey,
}: {
  google?: boolean;
  turnstileSiteKey: string | null;
}) {
  const sp = useSearchParams();
  const [jmeno, setJmeno] = useState("");
  const [email, setEmail] = useState("");
  const [heslo, setHeslo] = useState("");
  const [heslo2, setHeslo2] = useState("");
  const [souhlas, setSouhlas] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(() => chybaZGooglu(sp.get("error"), { registrace: true }));
  const [odeslano, setOdeslano] = useState<string | null>(null);

  const odeslat = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cisteJmeno = jmeno.trim();
    const cistyEmail = email.trim().toLowerCase();
    if (!cisteJmeno || !cistyEmail || !heslo) return setError("Vyplňte prosím jméno, e-mail a heslo.");
    if (cisteJmeno.length > 60) return setError("Jméno může mít nejvýš 60 znaků.");
    if (heslo.length < MIN_DELKA_HESLA) return setError(`Heslo musí mít aspoň ${MIN_DELKA_HESLA} znaků.`);
    if (heslo !== heslo2) return setError("Hesla se neshodují.");
    if (!souhlas) return setError("Zaškrtněte prosím souhlas s podmínkami.");
    if (turnstileSiteKey && !captcha) return setError("Potvrďte prosím, že nejste robot (políčko nad tlačítkem).");

    setLoading(true);
    try {
      const res = await fetch("/api/auth/sign-up/email", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(captcha ? { "x-captcha-response": captcha } : {}) },
        body: JSON.stringify({ name: cisteJmeno, email: cistyEmail, password: heslo, souhlas: true, callbackURL: "/overeno" }),
      });
      if (res.ok) {
        setOdeslano(cistyEmail);
        return;
      }
      const data = (await res.json().catch(() => null)) as { code?: string } | null;
      setError(hlaska(res.status, data?.code));
    } catch {
      setError("Nepodařilo se spojit se serverem. Zkontrolujte připojení k internetu a zkuste to znovu.");
    } finally {
      setLoading(false);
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
          <h1 className="font-heading text-[26px] font-semibold leading-tight text-ink">Založit účet</h1>
          {!odeslano && (
            <p className="max-w-[30ch] text-base text-ink-2">
              Vlastní kuchařka zdarma. Recepty uvidíte jen vy a lidé, se kterými je sdílíte.
            </p>
          )}
        </div>

        {odeslano ? (
          <div className="mt-7 space-y-6">
            <div className="flex items-start gap-3 rounded-sm border border-rule bg-paper p-4" role="status">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green" />
              <p className="text-base text-ink">
                Poslali jsme e-mail na <strong className="break-all">{odeslano}</strong>. Potvrďte adresu odkazem v něm
                (platí 24 hodin) a pak se můžete přihlásit. Když e-mail nevidíte, podívejte se i do nevyžádané pošty.
              </p>
            </div>
            <Link href="/login" className={buttonVariants({ className: "w-full" })}>
              Na přihlášení
            </Link>
          </div>
        ) : (
          <form onSubmit={odeslat} className="mt-7 space-y-5" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="jmeno">Jméno</Label>
              <Input
                id="jmeno"
                autoComplete="name"
                required
                maxLength={60}
                value={jmeno}
                onChange={(e) => setJmeno(e.target.value)}
                disabled={loading}
                className="bg-paper"
              />
              <p className="text-[15px] text-ink-3">Jak vás uvidí lidé ve vašich skupinách.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loading}
                className="bg-paper"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="heslo">Heslo</Label>
              <PasswordInput
                id="heslo"
                autoComplete="new-password"
                required
                value={heslo}
                onChange={(e) => setHeslo(e.target.value)}
                disabled={loading}
                className="bg-paper"
              />
              <p className="text-[15px] text-ink-3">Aspoň {MIN_DELKA_HESLA} znaků.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="heslo2">Heslo znovu</Label>
              <PasswordInput
                id="heslo2"
                autoComplete="new-password"
                required
                value={heslo2}
                onChange={(e) => setHeslo2(e.target.value)}
                disabled={loading}
                className="bg-paper"
              />
            </div>

            <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-base text-ink">
              <input
                type="checkbox"
                checked={souhlas}
                onChange={(e) => setSouhlas(e.target.checked)}
                disabled={loading}
                className="mt-1 h-6 w-6 shrink-0 accent-green"
              />
              <span>
                Souhlasím s{" "}
                <Link href="/podminky" target="_blank" className="font-semibold text-green underline underline-offset-4">
                  podmínkami používání
                </Link>{" "}
                a beru na vědomí{" "}
                <Link href="/soukromi" target="_blank" className="font-semibold text-green underline underline-offset-4">
                  zásady ochrany soukromí
                </Link>
                .
              </span>
            </label>

            <TurnstileWidget siteKey={turnstileSiteKey} onToken={setCaptcha} resetKlic={captchaReset} />

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Zakládám účet...</span>
                </>
              ) : (
                <span>Založit účet</span>
              )}
            </Button>

            {google && (
              <>
                <div className="flex items-center gap-3 text-sm text-ink-3" aria-hidden="true">
                  <span className="h-px flex-1 bg-rule" />
                  <span>nebo</span>
                  <span className="h-px flex-1 bg-rule" />
                </div>
                <GoogleTlacitko
                  callbackURL="/recepty"
                  errorCallbackURL="/registrace"
                  requestSignUp
                  souhlas={souhlas}
                  disabled={loading}
                  predOdeslanim={() => {
                    setError(null);
                    if (!souhlas) {
                      setError("Zaškrtněte prosím souhlas s podmínkami.");
                      return false;
                    }
                    return true;
                  }}
                  onError={(msg) => setError(msg)}
                />
              </>
            )}

            {error && (
              <p className="text-base text-danger" role="alert">
                {error}
              </p>
            )}

            <p className="text-center text-base text-ink-2">
              Účet už máte?{" "}
              <Link href="/login" className="inline-flex min-h-[44px] items-center font-semibold text-green hover:underline">
                Přihlásit se
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
