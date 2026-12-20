"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signIn } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/PasswordInput";
import { Label } from "@/components/ui/label";
import { CookingPot, Loader2 } from "lucide-react";
import { bezpecnyNavrat } from "@/lib/navrat";
import { PravniOdkazy } from "@/components/PravniOdkazy";

export function LoginForm() {
  // D5: z pozvánky do skupiny se po přihlášení vrací na /pozvanka/<token> (jen tento tvar, src/lib/navrat.ts)
  const navrat = bezpecnyNavrat(useSearchParams().get("navrat"));
  const redirectUrl = navrat ?? "/recepty";
  // D6: po smazání účtu přesměrování sem s ?smazano=1
  const smazano = useSearchParams().get("smazano") === "1";

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const cleanUsername = username.trim();
    if (!cleanUsername || !password) {
      setError("Zadejte uživatelské jméno nebo e-mail a heslo.");
      setLoading(false);
      return;
    }

    try {
      // D4: s „@“ přihlášení e-mailem (ověřený e-mail z profilu), jinak jménem jako dřív.
      const res = cleanUsername.includes("@")
        ? await signIn.email({ email: cleanUsername.toLowerCase(), password })
        : await signIn.username({ username: cleanUsername, password });

      if (res?.error) {
        // Text z knihovny (anglicky) se nikdy neukazuje, jen česká hláška podle stavu (N13a).
        const status = res.error.status;
        setError(
          status === 429
            ? "Příliš mnoho pokusů o přihlášení. Zkuste to prosím za chvíli znovu."
            : res.error.code === "EMAIL_NOT_VERIFIED"
              ? "E-mail u účtu ještě není potvrzený. Přihlaste se uživatelským jménem."
              : status >= 400 && status < 500
                ? "Nesprávné přihlašovací údaje (uživatelské jméno, e-mail nebo heslo)."
                : "Přihlášení se nepovedlo. Zkuste to prosím znovu."
        );
        setLoading(false);
        return;
      }

      if (res?.data?.user) {
        const mustChange = Boolean(
          (res.data.user as { mustChangePassword?: boolean })?.mustChangePassword
        );
        const destination = mustChange ? "/set-password" : redirectUrl;
        window.location.assign(destination);
        return;
      }
    } catch (err: unknown) {
      console.error(err);
      setError("Něco se nepovedlo. Zkontrolujte připojení k aplikaci.");
    } finally {
      setLoading(false);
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
            Receptář
          </h1>
          <p className="max-w-[28ch] text-base text-ink-2">
            {navrat
              ? "Přihlaste se a pak pozvánku do skupiny přijmete."
              : "Rodinná kuchařka. Účty zakládá správce."}
          </p>
        </div>

        <form onSubmit={handleLogin} className="mt-7 space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="username">Uživatelské jméno nebo e-mail</Label>
            <Input
              id="username"
              type="text"
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={loading}
              className="bg-paper"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Heslo</Label>
            <PasswordInput
              id="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              className="bg-paper"
            />
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Přihlašuji...</span>
              </>
            ) : (
              <span>Přihlásit se</span>
            )}
          </Button>

          {error && (
            <p className="text-base text-danger" role="alert">
              {error}
            </p>
          )}

          <div className="text-center">
            <Link
              href="/zapomenute-heslo"
              className="inline-flex min-h-[44px] items-center text-base font-semibold text-green hover:underline"
            >
              Zapomněla jste heslo?
            </Link>
          </div>
        </form>
        {smazano && (
          <p className="mt-5 rounded-sm border border-rule bg-paper p-4 text-base text-ink" role="status">
            Váš účet je smazaný a všude jste odhlášeni.
          </p>
        )}
        <PravniOdkazy className="mt-6 justify-center border-t border-rule pt-4" />
      </div>
    </div>
  );
}
