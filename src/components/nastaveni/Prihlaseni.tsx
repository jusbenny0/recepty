"use client";

import type { ReactNode } from "react";

import { authClient } from "@/lib/auth-client";
import { MIN_DELKA_HESLA } from "@/lib/heslo";
import { PasswordInput } from "@/components/PasswordInput";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { chybaZOdpovedi } from "@/lib/pripravit-fotku";
import { Blok, EmailText, Radek } from "./Radky";
import { Uprava, uloz } from "./Uprava";

function Heslo({ id, text }: { id: string; text?: string }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{text ?? "Současné heslo"}</Label>
      <PasswordInput id={id} name={id} autoComplete={text ? "new-password" : "current-password"}
        minLength={text ? MIN_DELKA_HESLA : undefined} required className="bg-paper" />
    </div>
  );
}

function chyba(status: number, code?: string) {
  if (code === "INVALID_PASSWORD") return "Současné heslo nesedí. Zkuste ho zadat znovu.";
  if (status === 429) return "Příliš mnoho pokusů. Zkuste to prosím později.";
  if (status === 401 || status === 403) return "Přihlaste se znovu a opakujte změnu.";
  return "Změna se nepodařila. Zkontrolujte zadané údaje.";
}

export function Prihlaseni({
  email,
  overeno,
  odesila,
  maHeslo = true,
}: {
  email: string | null;
  overeno: boolean;
  odesila: boolean;
  maHeslo?: boolean;
}) {
  const adresa = email ? <><EmailText email={email} /><span className="block text-sm">{overeno ? "Ověřeno" : "Neověřeno"}</span></> : "Zatím nemáte e-mail.";
  async function zmenitEmail(data: FormData) {
    const newEmail = String(data.get("email")).trim().toLowerCase();
    if (newEmail === email?.toLowerCase()) return "Tohle už je váš e-mail.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail) || newEmail.endsWith(".local")) return "Zadejte platnou e-mailovou adresu.";
    const res = await fetch("/api/auth/change-email", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ newEmail, currentPassword: data.get("emailHeslo"), callbackURL: "/overeno?co=email" }),
    });
    return res.ok ? null : chyba(res.status, (await res.json()).code);
  }
  async function zmenitHeslo(data: FormData) {
    const newPassword = String(data.get("nove"));
    if (newPassword !== data.get("znovu")) return "Nová hesla se neshodují.";
    const { error } = await authClient.changePassword({ currentPassword: String(data.get("soucasne")), newPassword, revokeOtherSessions: true });
    return error ? chyba(error.status, error.code) : null;
  }
  async function nastavitHeslo(data: FormData) {
    const newPassword = String(data.get("nove"));
    if (newPassword !== data.get("znovu")) return "Hesla se neshodují.";
    const res = await fetch("/api/nastaveni/heslo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ newPassword }),
    });
    return res.ok ? null : chybaZOdpovedi(res, "Heslo se nepodařilo nastavit.");
  }
  return (
    <Blok>
      <div id="ucet-email" className="scroll-mt-24">
        {odesila && maHeslo ? <Uprava nazev="E-mail" hodnota={adresa} akce={email ? "Změnit e-mail" : "Doplnit e-mail"}
          potvrdit="Poslat ověřovací odkaz" proved={zmenitEmail} obnovit={false}
          hotovo="Novou adresu potvrďte odkazem z e-mailu. Potvrzení vás nepřihlásí.">
          <div className="space-y-2">
            <Label htmlFor="email">Nový e-mail</Label>
            <Input type="email" name="email" id="email" required autoComplete="email" maxLength={254} className="bg-paper" />
          </div>
          <Heslo id="emailHeslo" />
        </Uprava> : <Radek nazev="E-mail">
          {adresa}
          {odesila && !maHeslo && (
            <span className="block text-sm text-ink-3">Pro změnu e-mailu si nejprve nastavte heslo níže.</span>
          )}
        </Radek>}
      </div>
      <div id="ucet-heslo" className="scroll-mt-24">
        {maHeslo ? (
          <Uprava nazev="Heslo" akce="Změnit heslo" hodnota="Současné heslo budete potřebovat ke změně." proved={zmenitHeslo}
            hotovo="Heslo je změněné. Ostatní zařízení jsou odhlášená. Důvěra zařízení byla zrušena.">
            <Heslo id="soucasne" />
            <Heslo id="nove" text={`Nové heslo (alespoň ${MIN_DELKA_HESLA} znaků)`} />
            <Heslo id="znovu" text="Nové heslo znovu" />
          </Uprava>
        ) : (
          <Uprava nazev="Heslo" akce="Nastavit heslo" potvrdit="Nastavit heslo"
            hodnota="Nemáte nastavené heslo (přihlašujete se přes Google)."
            hotovo="Heslo je nastavené. Můžete se přihlašovat i heslem." proved={nastavitHeslo}>
            <Heslo id="nove" text={`Nové heslo (alespoň ${MIN_DELKA_HESLA} znaků)`} />
            <Heslo id="znovu" text="Nové heslo znovu" />
          </Uprava>
        )}
      </div>
    </Blok>
  );
}

export function OdebratDuveru({ id, od, doKdy, zarizeni }: { id: string; zarizeni: string | null; od: string; doKdy: string }) {
  return <Uprava nazev={zarizeni || "Důvěryhodné zařízení"} hodnota={`Zapamatováno ${od} · Platí do ${doKdy}`}
    akce="Odebrat" hotovo="Příště bude zařízení vyžadovat kód." potvrdit="Odebrat důvěru" proved={form => uloz({ akce: "duvera", id, heslo: form.get(`heslo-${id}`) })}>
    <p>Při příštím přihlášení na tomto zařízení bude potřeba kód.</p>
    <Heslo id={`heslo-${id}`} />
  </Uprava>;
}

export function Zrusit({ akce, id, nazev, popis, odkaz }: {
  akce: "relace" | "ostatni" | "odkaz"; id?: string | number; nazev: string; popis?: ReactNode; odkaz?: string;
}) {
  const text = akce === "odkaz" ? "Zrušit odkaz" : akce === "ostatni" ? "Odhlásit ostatní" : "Odhlásit";
  return <Uprava nazev={odkaz ? <a href={odkaz} className="text-green underline underline-offset-4">{nazev}</a> : nazev}
    hotovo={akce === "odkaz" ? "Odkaz už neplatí." : akce === "ostatni" ? "Ostatní zařízení jsou odhlášená." : "Zařízení je odhlášené."}
    hodnota={popis} akce={text} potvrdit={text} nebezpeci
    proved={() => uloz({ akce, id })}>
    <p>{akce === "odkaz" ? "Odkaz přestane fungovat každému, kdo ho má."
      : akce === "ostatni" ? "Přihlášení zůstane jen na tomto zařízení." : "Na zařízení bude nutné se znovu přihlásit."}</p>
  </Uprava>;
}
