"use client";

import { MIN_DELKA_HESLA } from "@/lib/heslo";
import { useState } from "react";
import Link from "next/link";
import { authClient } from "@/lib/auth-client";
import { Button, buttonVariants } from "@/components/ui/button";
import { PasswordInput } from "@/components/PasswordInput";
import { Label } from "@/components/ui/label";
import { CheckCircle2, Loader2 } from "lucide-react";


export function ResetHeslaForm({ token }: { token: string }) {
  const [heslo, setHeslo] = useState("");
  const [znovu, setZnovu] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hotovo, setHotovo] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (heslo.length < MIN_DELKA_HESLA) {
      setError(`Heslo musí mít alespoň ${MIN_DELKA_HESLA} znaků.`);
      return;
    }
    if (heslo !== znovu) {
      setError("Hesla se neshodují.");
      return;
    }
    setLoading(true);
    try {
      const res = await authClient.resetPassword({ newPassword: heslo, token });
      if (res?.error) {
        const code = res.error.code;
        setError(
          code === "INVALID_TOKEN"
            ? "Odkaz už neplatí (vypršel nebo byl použitý). Požádejte o nový na stránce Zapomenuté heslo."
            : code === "PASSWORD_TOO_SHORT"
              ? `Heslo musí mít alespoň ${MIN_DELKA_HESLA} znaků.`
              : res.error.status === 429
                ? "Příliš mnoho pokusů. Zkuste to prosím za chvíli znovu."
                : "Heslo se nepodařilo změnit. Zkuste to prosím znovu."
        );
        return;
      }
      setHotovo(true);
    } catch {
      setError("Nepodařilo se spojit se serverem. Zkontrolujte připojení k internetu a zkuste to znovu.");
    } finally {
      setLoading(false);
    }
  };

  if (hotovo) {
    return (
      <div className="space-y-6">
        <div className="flex items-start gap-3 rounded-sm border border-rule bg-paper p-4" role="status">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green" />
          <p className="text-base text-ink">Heslo je změněné. Přihlaste se prosím novým heslem. Pokud jste měli připojený Google, z bezpečnostních důvodů se odpojil — znovu ho připojíte v Nastavení.</p>
        </div>
        <Link href="/login" className={buttonVariants({ className: "w-full" })}>
          Přejít na přihlášení
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="noveHeslo">Nové heslo</Label>
        <PasswordInput
          id="noveHeslo"
          autoComplete="new-password"
          required
          minLength={MIN_DELKA_HESLA}
          value={heslo}
          onChange={(e) => setHeslo(e.target.value)}
          placeholder={`Minimálně ${MIN_DELKA_HESLA} znaků`}
          disabled={loading}
          className="bg-paper"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="hesloZnovu">Nové heslo znovu</Label>
        <PasswordInput
          id="hesloZnovu"
          autoComplete="new-password"
          required
          minLength={MIN_DELKA_HESLA}
          value={znovu}
          onChange={(e) => setZnovu(e.target.value)}
          disabled={loading}
          className="bg-paper"
        />
      </div>
      <Button type="submit" className="w-full" disabled={loading}>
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
        <p className="text-base text-danger" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
