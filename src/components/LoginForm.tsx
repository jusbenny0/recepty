"use client";

import { useState } from "react";
import { signIn } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/PasswordInput";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { BookOpen, ShieldAlert, LogIn, Loader2 } from "lucide-react";

export function LoginForm() {
  const redirectUrl = "/recepty";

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
      setError("Zadejte uživatelské jméno a heslo.");
      setLoading(false);
      return;
    }

    try {
      const res = await signIn.username({
        username: cleanUsername,
        password,
      });

      if (res?.error) {
        setError(
          res.error.message ||
            "Nesprávné přihlašovací údaje (uživatelské jméno nebo heslo)."
        );
        setLoading(false);
        return;
      }

      if (res?.data?.user) {
        const mustChange = Boolean(
          (res.data.user as { mustChangePassword?: boolean })?.mustChangePassword
        );
        const destination = mustChange ? "/set-password" : redirectUrl;
        window.location.replace(destination);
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
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <Card className="border border-slate-200/80 bg-white shadow-[0_8px_30px_rgb(0,0,0,0.04)] rounded-3xl">
          <CardHeader className="space-y-4 text-center pb-2">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f0fdf4] text-[#16a34a] border border-[#16a34a]/20">
              <BookOpen className="h-7 w-7" />
            </div>
            <div className="space-y-1">
              <CardTitle className="font-heading text-2xl sm:text-3xl font-extrabold text-[#0f3653]">
                Přihlášení
              </CardTitle>
              <CardDescription className="text-sm text-slate-500">
                Přihlaste se svým uživatelským jménem a heslem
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

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5 text-left">
                <Label htmlFor="username" className="text-sm font-semibold text-slate-700">
                  Uživatelské jméno
                </Label>
                <Input
                  id="username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="např. martin"
                  disabled={loading}
                  className="rounded-xl"
                />
              </div>

              <div className="space-y-1.5 text-left">
                <Label htmlFor="password" className="text-sm font-semibold text-slate-700">
                  Heslo
                </Label>
                <PasswordInput
                  id="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  disabled={loading}
                  className="rounded-xl"
                />
              </div>

              <Button
                type="submit"
                size="lg"
                disabled={loading}
                className="w-full gap-2 font-bold mt-3 min-h-[44px] shadow-xs rounded-xl"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Přihlašuji...</span>
                  </>
                ) : (
                  <>
                    <LogIn className="h-4 w-4" />
                    <span>Přihlásit se</span>
                  </>
                )}
              </Button>
            </form>

            <div className="text-center pt-2">
              <span className="text-xs font-medium text-slate-400">
                Rodinný receptář — Všechny recepty na jednom místě
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
