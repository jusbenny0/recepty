"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { OvereniKodu } from "@/components/OvereniKodu";
import { PasswordInput } from "@/components/PasswordInput";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

const akce = { zapnout: "Zapnout", vypnout: "Vypnout", obnovit: "Nové záložní kódy" };
type Akce = keyof typeof akce;
type Krok =
  | { typ: "prehled" }
  | { typ: "heslo"; akce: Akce }
  | { typ: "overeni"; qr: string | null; klic: string; kody: string[] }
  | { typ: "kody"; kody: string[] };

export function Dvoufazove({ zapnuto, siteKey, maHeslo = true }: { zapnuto: boolean; siteKey: string | null; maHeslo?: boolean }) {
  const router = useRouter();
  const [aktivni, setAktivni] = useState(zapnuto);
  const [krok, setKrok] = useState<Krok>({ typ: "prehled" });
  const [ceka, setCeka] = useState(false);
  const [chyba, setChyba] = useState("");
  function prehled() {
    setChyba("");
    setKrok({ typ: "prehled" });
  }

  async function potvrdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (krok.typ !== "heslo") return;
    const password = String(new FormData(e.currentTarget).get("password") ?? "");
    setCeka(true);
    setChyba("");
    try {
      const faktor = authClient.twoFactor;
      function neuspech(error: { code?: string; status: number }) {
        setChyba(error.code === "INVALID_PASSWORD" ? "Heslo nesedí. Zkuste to znovu."
          : error.status === 429 ? "Příliš mnoho pokusů. Zkuste to za chvíli."
          : "Změna se nepovedla. Obnovte stránku a zkuste to znovu.");
      }
      if (krok.akce === "zapnout") {
        const { data, error } = await faktor.enable({ password, method: "totp" });
        if (error) return neuspech(error);
        if (data.method !== "totp") throw new Error();
        const klic = new URL(data.totpURI).searchParams.get("secret");
        if (!klic) throw new Error();
        const { qrSvg } = await import("@/lib/qr");
        const qr = await qrSvg(data.totpURI);
        setKrok({ typ: "overeni", klic, qr, kody: data.backupCodes });
      } else if (krok.akce === "obnovit") {
        const { data, error } = await faktor.generateBackupCodes({ password });
        if (error) return neuspech(error);
        setKrok({ typ: "kody", kody: data.backupCodes });
      } else {
        const { error } = await faktor.disable({ password });
        if (error) return neuspech(error);
        setAktivni(false);
        router.refresh();
        prehled();
      }
    } catch {
      setChyba("Změnu se nepodařilo potvrdit. Zkontrolujte připojení a obnovte stránku.");
    } finally {
      setCeka(false);
    }
  }

  return (
    <section className="scroll-mt-24 space-y-4 rounded-sm bg-wash p-4 text-ink max-sm:rounded-xl sm:border sm:border-rule lg:p-6" aria-labelledby="dve-faze">
      <h2 id="dve-faze" className="scroll-mt-24 font-heading text-xl font-semibold">Dvoufázové přihlášení</h2>
      {krok.typ === "prehled" && (
        <>
          <p role="status" className="text-ink-2">
            {aktivni
              ? "Zapnuto. Po hesle zadáte kód z ověřovací aplikace."
              : maHeslo
                ? "Vypnuto. Účet můžete chránit i kódem z ověřovací aplikace."
                : "Vypnuto. Pro zapnutí dvoufázového přihlášení si nejprve nastavte heslo výše."}
          </p>
          {(aktivni || maHeslo) && (
            <div className="flex flex-wrap gap-3 [&_button]:h-auto [&_button]:max-w-full [&_button]:whitespace-normal [&_button]:py-2">
              {(aktivni ? ["obnovit", "vypnout"] as const : ["zapnout"] as const).map((a) => (
                <Button key={a} type="button" variant={a === "vypnout" ? "outline" : "default"}
                  onClick={() => setKrok({ typ: "heslo", akce: a })}>{akce[a]}</Button>
              ))}
            </div>
          )}
        </>
      )}
      {krok.typ === "heslo" && (
        <form onSubmit={potvrdit} className="space-y-4">
          <p className="text-ink-2">
            {krok.akce === "zapnout"
              ? "Po zapnutí se v mobilní aplikaci Receptáře zatím nepřihlásíte. Pokud už v ní jste přihlášeni, přihlášení vám zůstane."
              : krok.akce === "obnovit" ? "Dosavadní záložní kódy přestanou platit."
              : "Po vypnutí bude k přihlášení stačit heslo."}
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="hesloDveFaze">Současné heslo</Label>
            <PasswordInput id="hesloDveFaze" name="password" autoComplete="current-password" required disabled={ceka} />
          </div>
          {chyba && <p role="alert" className="text-danger">{chyba}</p>}
          <div className="flex flex-wrap gap-3 [&_button]:h-auto [&_button]:max-w-full [&_button]:whitespace-normal [&_button]:py-2">
            <Button disabled={ceka}>{krok.akce === "zapnout" ? "Pokračovat" : akce[krok.akce]}</Button>
            <Button type="button" variant="outline" disabled={ceka} onClick={prehled}>Zrušit</Button>
          </div>
        </form>
      )}
      {krok.typ === "overeni" && (
        <>
          <p>V ověřovací aplikaci (například Google Authenticator, Aegis nebo 1Password) přidejte účet.</p>
          {krok.qr && (
            <>
              <p>Naskenujte tento QR kód nebo opište klíč.</p>
              <div role="img" aria-label="QR kód pro ověřovací aplikaci" className="mx-auto w-60 max-w-full bg-white p-5"
                dangerouslySetInnerHTML={{ __html: krok.qr }} />
            </>
          )}
          <p>Klíč pro ruční zadání <code className="block select-all break-all">{krok.klic}</code></p>
          <OvereniKodu nastaveni siteKey={siteKey} zpet={prehled} hotovo={() => {
            setAktivni(true);
            router.refresh();
            setKrok({ typ: "kody", kody: krok.kody });
          }} />
        </>
      )}
      {krok.typ === "kody" && <ZalozniKody kody={krok.kody} hotovo={prehled} />}
    </section>
  );
}

function ZalozniKody({ kody, hotovo }: { kody: string[]; hotovo: () => void }) {
  const [zprava, setZprava] = useState("");
  const text = kody.join("\n");
  async function kopirovat() {
    try {
      await navigator.clipboard.writeText(text);
      setZprava("Kódy jsou zkopírované.");
    } catch {
      setZprava("Kódy označte a zkopírujte ručně.");
    }
  }
  function stahnout() {
    const odkaz = document.createElement("a");
    odkaz.href = URL.createObjectURL(new Blob([text + "\n"], { type: "text/plain;charset=utf-8" }));
    odkaz.download = "receptar-zalozni-kody.txt";
    odkaz.click();
    setTimeout(() => URL.revokeObjectURL(odkaz.href), 1000);
  }
  return (
    <>
      <p role="status">Dvoufázové přihlášení je zapnuté. Záložní kódy si uložte na bezpečné místo mimo telefon.
        Každý platí jednou. Po zavření už je neuvidíte.</p>
      <pre className="select-all rounded-sm bg-paper p-4 text-base">{text}</pre>
      <div className="flex flex-wrap gap-3 [&_button]:h-auto [&_button]:max-w-full [&_button]:whitespace-normal [&_button]:py-2">
        <Button type="button" variant="outline" onClick={kopirovat}>Zkopírovat</Button>
        <Button type="button" variant="outline" onClick={stahnout}>Stáhnout</Button>
        <Button type="button" onClick={hotovo}>Hotovo</Button>
      </div>
      {zprava && <p role="status">{zprava}</p>}
    </>
  );
}
