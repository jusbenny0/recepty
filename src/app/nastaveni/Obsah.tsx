import { Dvoufazove } from "@/components/Dvoufazove";
import { Prepinac, Vareni } from "@/components/nastaveni/Volby";
import { Blok, Odkaz, Radek } from "@/components/nastaveni/Radky";
import { GoogleUcet } from "@/components/nastaveni/GoogleUcet";
import { Prihlaseni, OdebratDuveru, Zrusit } from "@/components/nastaveni/Prihlaseni";
import { SeznamAkci } from "@/components/nastaveni/Uprava";
import { SmazatUcet } from "@/components/nastaveni/SmazatUcet";
import { googleZapnuty } from "@/lib/google";
import { turnstileSiteKey, turnstileZapnuty } from "@/lib/turnstile";
import { emailyZapnute, kontaktProOdpoved } from "@/lib/email";
import { prihlaseni, sdileni, type nastaveniUctu } from "@/lib/nastaveni";
import { groupChoicesFor, listMyGroups, ROLE_POPISEK } from "@/lib/skupiny";
import { shareUrl } from "@/lib/shares";
import { listCollections } from "@/lib/sekce";
import { verzeBuildu } from "@/lib/health";
import { Download } from "lucide-react";

const format = new Intl.DateTimeFormat("cs-CZ", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Prague" });
const datum = (d: Date) => format.format(d);
const platnost = (d: Date | null) => d ? `Do ${datum(d)}` : "Bez omezení";

export async function Zabezpeceni({ id, aktualni, email, overeno, faktor, maHeslo, googleAccount, googleStatus, googleError }: {
  id: string; aktualni: string; email: string | null; overeno: boolean; faktor: boolean;
  maHeslo: boolean; googleAccount: { id: string; createdAt: Date } | null;
  googleStatus: string | null; googleError: string | null;
}) {
  const { relace, duvera } = await prihlaseni(id, aktualni);
  return (
    <>
      <Prihlaseni email={email} overeno={overeno} odesila={emailyZapnute()} maHeslo={maHeslo} />
      <GoogleUcet
        pripojeno={Boolean(googleAccount)}
        accountId={googleAccount?.id ?? null}
        maHeslo={maHeslo}
        muzeOdpojit={maHeslo}
        zapnuto={googleZapnuty()}
        uspech={googleStatus === "pripojeno"}
        chybaKod={googleError}
      />
      <Dvoufazove zapnuto={faktor} siteKey={turnstileZapnuty() ? turnstileSiteKey() : null} maHeslo={maHeslo} />
      {faktor && (
        <Blok nadpis="Důvěryhodná zařízení">
          <SeznamAkci>
            {duvera.length === 0 && <p className="py-4">Žádné zařízení si nepamatujeme.</p>}
            {duvera.map(d => <OdebratDuveru key={d.id} id={d.id} zarizeni={d.device_label} od={datum(d.created_at)} doKdy={datum(d.expires_at)} />)}
          </SeznamAkci>
        </Blok>
      )}
      <Blok nadpis="Kde jste přihlášení">
        <SeznamAkci>
          {relace.map(r => r.toto
            ? <Radek key={r.id} nazev={r.nazev}><span className="font-semibold text-green">Toto zařízení</span> · právě teď</Radek>
            : <Zrusit key={r.id} akce="relace" id={r.id} nazev={r.nazev} popis={<>Naposledy aktivní <span className="whitespace-nowrap">{datum(r.aktivita)}</span></>} />)}
          {relace.length > 1 && <Zrusit nazev="Všechna ostatní zařízení" akce="ostatni" />}
        </SeznamAkci>
      </Blok>
    </>
  );
}

export async function Sdileni({ id }: { id: string }) {
  const [skupiny, sekce, { hoste, odkazy }] = await Promise.all([
    listMyGroups(id), listCollections({ id, isAdmin: false }), sdileni(id),
  ]);
  const pristupy = sekce.filter(s => !s.manager && s.active);
  return (
    <>
      <Blok nadpis="Moje skupiny" id="ucet-skupiny">
        {skupiny.map(g => <Odkaz key={g.id} href={`/skupiny/${g.id}`}>{g.name}
          <span className="block text-sm font-normal text-ink-3">{ROLE_POPISEK[g.role]}</span>
        </Odkaz>)}
        <Odkaz href="/skupiny">Moje skupiny a pozvánky</Odkaz>
      </Blok>
      <Blok nadpis="Sekce, ke kterým mám přístup" id="ucet-sekce">
        {!pristupy.length && <p className="py-4">Nikdo s vámi zatím nesdílí žádnou sekci.</p>}
        {pristupy.map(s => <Odkaz key={s.id} href={`/sekce/${s.id}`}>{s.name}
          <span className="block font-normal text-ink-2">{platnost(s.until)}</span>
        </Odkaz>)}
      </Blok>
      <Blok nadpis="Kdo vidí moje sekce">
        {!hoste.length && <p className="py-4">K vašim sekcím nemá nikdo další přístup.</p>}
        {hoste.map((g, i) => <Odkaz key={i} href={`/sekce/${g.id}`}>{g.host}
          <span className="block font-normal text-ink-2">{g.name} · {platnost(g.do)}</span>
        </Odkaz>)}
        <Odkaz href="/stitky">Spravovat štítky a sekce</Odkaz>
      </Blok>
      <Blok nadpis="Aktivní odkazy na recepty">
        <SeznamAkci>
          {!odkazy.length && <p className="py-4">Nemáte žádný aktivní odkaz.</p>}
          {odkazy.map(o => <Zrusit key={o.id} akce="odkaz" id={o.id} odkaz={shareUrl(o.token)} nazev={o.title} popis={`Vytvořeno ${datum(o.created_at)}`} />)}
        </SeznamAkci>
      </Blok>
    </>
  );
}

export async function VareniUctu({ id, volby }: { id: string; volby: Awaited<ReturnType<typeof nastaveniUctu>> }) {
  return <Vareni porce={volby.servings} skupina={volby.group_id} skupiny={await groupChoicesFor(id)}
    obrazovka={volby.keep_awake} zvuk={volby.timer_sound} />;
}

export function Emaily({ pozvanky }: { pozvanky: boolean }) {
  return (
    <>
      <Blok nadpis="Pozvánky">
        <Prepinac nazev="Pozvánky do skupin e-mailem" zapnuto={pozvanky} akce="pozvanky" />
      </Blok>
      <Blok nadpis="Bezpečnostní zprávy">
        <div className="py-5">
          <p>Tyto zprávy posíláme vždy. Chrání přístup k vašemu účtu.</p>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            <li>Ověření a změna e-mailové adresy</li>
            <li>Odkaz pro obnovu hesla</li>
            <li>Upozornění na registraci se stejnou adresou</li>
            <li>Zapnutí a vypnutí dvoufázového přihlášení</li>
          </ul>
        </div>
      </Blok>
    </>
  );
}

export function Data({ maHeslo }: { maHeslo: boolean }) {
  return (
    <>
      <Blok id="ucet-data">
        <Radek nazev="Kopie vašich dat">Soubor ZIP obsahuje údaje o účtu, recepty, fotky, oblíbené položky, skupiny a záznamy o vaření.
          Stáhnout ho můžete jednou za 10 minut.
          <a href="/api/ucet/export" download className="mt-3 flex min-h-12 w-fit items-center gap-2 font-semibold text-green hover:underline">
            <Download className="size-5" aria-hidden />Stáhnout moje data
          </a>
        </Radek>
        <Odkaz href="/podminky">Podmínky používání</Odkaz>
        <Odkaz href="/soukromi">Ochrana soukromí</Odkaz>
      </Blok>
      <SmazatUcet maHeslo={maHeslo} />
    </>
  );
}

export function Napoveda() {
  const kontakt = kontaktProOdpoved();
  return (
    <Blok>
      {kontakt && <Radek nazev="Napište nám">
        <a className="inline-flex min-h-11 items-center font-semibold text-green underline" href={`mailto:${kontakt}`}>{kontakt}</a>
      </Radek>}
      <Radek nazev="Verze Receptáře">{verzeBuildu()}</Radek>
    </Blok>
  );
}
