"use client";

import { MIN_DELKA_HESLA } from "@/lib/heslo";
import { useState } from "react";
import { setUserPassword } from "@/app/actions/users";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/PasswordInput";
import { Label } from "@/components/ui/label";
import { CookingPot, Check, X, Loader2 } from "lucide-react";

interface SetPasswordFormProps {
  username?: string;
}

export function SetPasswordForm({ username }: SetPasswordFormProps) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [staleReload, setStaleReload] = useState(false);

  const isLengthValid = newPassword.length >= MIN_DELKA_HESLA;
  const hasConfirmStarted = confirmPassword.length > 0;
  const passwordsMatch = newPassword === confirmPassword && hasConfirmStarted;
  const canSubmit = isLengthValid && passwordsMatch && !loading;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (newPassword.length < MIN_DELKA_HESLA) {
      setError(`Heslo musí mít alespoň ${MIN_DELKA_HESLA} znaků.`);
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Hesla se neshodují.");
      return;
    }

    setLoading(true);
    setError(null);
    setStaleReload(false);

    try {
      await setUserPassword(newPassword, confirmPassword);
      // Hard navigation avoids reusing stale authenticated RSC state after the password change.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/recepty");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "";
      const lower = message.toLowerCase();

      // Síťová chyba (server zrovna nebyl dostupný / vypadlo spojení) — browser hlásí
      // "Failed to fetch" / "Load failed" / "NetworkError".
      const isNetworkError =
        err instanceof TypeError ||
        lower.includes("failed to fetch") ||
        lower.includes("load failed") ||
        lower.includes("networkerror") ||
        lower.includes("network request failed");

      // Zastaralá stránka po novém nasazení — server už nezná ID akce.
      const isStaleAction =
        lower.includes("server action") || lower.includes("failed to find server action");

      if (isNetworkError) {
        setError(
          "Nepodařilo se spojit se serverem. Zkontrolujte připojení k internetu a zkuste to znovu, heslo se nezměnilo."
        );
        setStaleReload(true);
      } else if (isStaleAction) {
        setError("Aplikace byla mezitím aktualizována. Obnovte prosím stránku a zadejte heslo znovu.");
        setStaleReload(true);
      } else {
        setError(message || "Něco se nepovedlo. Zkuste to znovu.");
      }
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
            Nové heslo
          </h1>
          <p className="max-w-[28ch] text-base text-ink-2">
            {username ? `Vítejte, ${username}. ` : "Vítejte. "}
            Při prvním přihlášení si prosím zvolte své nové heslo.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-7 space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="newPassword">Nové heslo</Label>
            <PasswordInput
              id="newPassword"
              name="newPassword"
              autoComplete="new-password"
              required
              minLength={MIN_DELKA_HESLA}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={`Minimálně ${MIN_DELKA_HESLA} znaků`}
              disabled={loading}
              className="bg-paper"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirmPassword">Potvrdit heslo</Label>
            <PasswordInput
              id="confirmPassword"
              name="confirmPassword"
              autoComplete="new-password"
              required
              minLength={MIN_DELKA_HESLA}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Zadejte heslo znovu"
              disabled={loading}
              className="bg-paper"
            />
            {hasConfirmStarted && (
              <div
                className={`flex items-center gap-1.5 pt-1 text-base ${
                  passwordsMatch ? "text-green" : "text-danger"
                }`}
              >
                {passwordsMatch ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                <span>{passwordsMatch ? "Hesla se shodují" : "Hesla se neshodují"}</span>
              </div>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={!canSubmit}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Ukládám heslo...</span>
              </>
            ) : (
              <span>Uložit nové heslo</span>
            )}
          </Button>

          {error && (
            <div className="space-y-2">
              <p className="text-base text-danger" role="alert">
                {error}
              </p>
              {staleReload && (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="min-h-[44px] text-base font-semibold text-green underline underline-offset-4"
                >
                  Zkusit znovu
                </button>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
