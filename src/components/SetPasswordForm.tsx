"use client";

import { useState } from "react";
import { setUserPassword } from "@/app/actions/users";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/PasswordInput";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ShieldCheck, ShieldAlert, Check, X, Loader2 } from "lucide-react";

interface SetPasswordFormProps {
  username?: string;
}

export function SetPasswordForm({ username }: SetPasswordFormProps) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isLengthValid = newPassword.length >= 6;
  const hasConfirmStarted = confirmPassword.length > 0;
  const passwordsMatch = newPassword === confirmPassword && hasConfirmStarted;
  const canSubmit = isLengthValid && passwordsMatch && !loading;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (newPassword.length < 6) {
      setError("Heslo musí mít alespoň 6 znaků.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Hesla se neshodují.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await setUserPassword(newPassword, confirmPassword);
      // Hard navigation avoids reusing stale authenticated RSC state after the password change.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/recepty");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Něco se nepovedlo. Zkuste to znovu.");
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <Card className="border border-slate-200/80 bg-white shadow-[0_8px_30px_rgb(0,0,0,0.04)] rounded-3xl">
          <CardHeader className="space-y-4 text-center pb-2">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-600">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <div className="space-y-1">
              <CardTitle className="font-heading text-2xl sm:text-3xl font-extrabold text-[#0f3653]">
                Nastavení hesla
              </CardTitle>
              <CardDescription className="text-sm text-slate-500">
                {username ? `Vítejte, ${username}! ` : "Vítejte! "}
                Při prvním přihlášení si prosím zvolte své nové heslo.
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="space-y-6 pt-4">
            {error ? (
              <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-600">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5 text-left">
                <Label htmlFor="newPassword" className="text-sm font-semibold text-slate-700">
                  Nové heslo
                </Label>
                <PasswordInput
                  id="newPassword"
                  name="newPassword"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimálně 6 znaků"
                  disabled={loading}
                  className="rounded-xl"
                />
              </div>

              <div className="space-y-1.5 text-left">
                <Label htmlFor="confirmPassword" className="text-sm font-semibold text-slate-700">
                  Potvrdit heslo
                </Label>
                <PasswordInput
                  id="confirmPassword"
                  name="confirmPassword"
                  autoComplete="new-password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Zadejte heslo znovu"
                  disabled={loading}
                  className="rounded-xl"
                />
                {hasConfirmStarted && (
                  <div
                    className={`flex items-center gap-1.5 text-xs font-medium pt-1 ${
                      passwordsMatch ? "text-emerald-600" : "text-red-500"
                    }`}
                  >
                    {passwordsMatch ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <X className="h-3.5 w-3.5" />
                    )}
                    <span>{passwordsMatch ? "Hesla se shodují" : "Hesla se neshodují"}</span>
                  </div>
                )}
              </div>

              <Button
                type="submit"
                size="lg"
                disabled={!canSubmit}
                className="w-full gap-2 font-bold mt-3 min-h-[44px] shadow-xs rounded-xl"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Ukládám heslo...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Uložit nové heslo</span>
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
