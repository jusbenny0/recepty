"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/PasswordInput";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import { CheckCircle2, ChevronRight, Download, Folder, Loader2, LogOut, Trash2, Users } from "lucide-react";
import { odhlasit } from "@/lib/odhlaseni";
import { PravniOdkazy } from "@/components/PravniOdkazy";

const MIN_DELKA_HESLA = 8;

interface UcetFormProps {
  dvoufazove: React.ReactNode;
  jmeno: string;
  prihlasovaciJmeno: string | null;
  /** Skutečný e-mail účtu, null = žádný (jen vymyšlený @recepty.local). */
  email: string | null;
  /** V produkci bez RESEND_API_KEY false: odkaz by nikam nedošel, formulář e-mailu se neukáže. */
  emailyZapnute: boolean;
  /** D5: názvy skupin účtu (odkaz na /skupiny) */
  skupiny: string[];
}

const kartaClass = "mt-6 rounded-sm border border-rule bg-wash p-5 sm:p-6";
const nadpisClass = "font-heading text-xl font-semibold text-ink";

function Hlaska({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-3 rounded-sm border border-rule bg-paper p-4" role="status">
      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green" />
      <p className="min-w-0 break-words text-base text-ink">{text}</p>
    </div>
  );
}

export function UcetForm({ dvoufazove, jmeno, prihlasovaciJmeno, email, emailyZapnute, skupiny }: UcetFormProps) {
  return (
    <>
      <section className={kartaClass} aria-labelledby="ucet-prihlaseni">
        <h2 id="ucet-prihlaseni" className={nadpisClass}>
          Přihlášení
        </h2>
        <dl className="mt-3 space-y-3 text-base">
          <div>
            <dt className="text-[14px] text-ink-3">Jméno</dt>
            <dd className="break-words text-ink">{jmeno}</dd>
          </div>
          {prihlasovaciJmeno && (
            <div>
              <dt className="text-[14px] text-ink-3">Uživatelské jméno pro přihlášení</dt>
              <dd className="break-words text-ink">{prihlasovaciJmeno}</dd>
            </div>
          )}
        </dl>
      </section>

      <SkupinySekce skupiny={skupiny} />
      <section className={kartaClass} aria-labelledby="ucet-sekce">
        <h2 id="ucet-sekce" className={nadpisClass}>Sekce</h2>
        <p className="mt-3 text-ink-2">Sdílejte vybrané recepty jen ke čtení, třeba na měsíc.</p>
        <Link href="/stitky" className="mt-4 flex min-h-[48px] items-center gap-3 rounded-sm border-[1.5px] border-line bg-paper px-4 font-semibold text-ink hover:border-green">
          <Folder className="h-5 w-5 shrink-0 text-green" />
          <span className="min-w-0 flex-1">Štítky a sdílené sekce</span>
          <ChevronRight className="h-5 w-5 shrink-0 text-ink-3" />
        </Link>
      </section>
      <EmailSekce email={email} emailyZapnute={emailyZapnute} />
      <HesloSekce />
      {dvoufazove}
      <OdhlasitSekce />
      <DataSekce />
      <SmazatUcetSekce />
      <PravniOdkazy className="mt-8 border-t border-rule pt-4" />
    </>
  );
}

function EmailSekce({ email, emailyZapnute }: { email: string | null; emailyZapnute: boolean }) {
  const [hesloEmail, setHesloEmail] = useState("");
  const [novy, setNovy] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [odeslano, setOdeslano] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const adresa = novy.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adresa)) {
      setError("Zadejte e-mailovou adresu ve tvaru jmeno@domena.cz.");
      return;
    }
    if (adresa.endsWith(".local")) {
      setError("Tahle adresa nepřijímá poštu. Zadejte svůj skutečný e-mail.");
      return;
    }
    if (email && adresa === email.toLowerCase()) {
      setError("Tohle už je váš e-mail.");
      return;
    }
    setLoading(true);
    try {
      const body = { newEmail: adresa, currentPassword: hesloEmail, callbackURL: "/overeno?co=email" };
      const res = await authClient.changeEmail(body);
      if (res?.error) {
        setError(
          res.error.status === 429
            ? "Příliš mnoho pokusů. Zkuste to prosím za chvíli znovu."
            : res.error.status === 401
              ? "Přihlášení vypršelo. Obnovte stránku a přihlaste se znovu."
              : res.error.message || "E-mail se nepodařilo změnit. Zkontrolujte adresu a zkuste to znovu."
        );
        return;
      }
      setHesloEmail("");
      setOdeslano(adresa);
      setNovy("");
    } catch {
      setError("Nepodařilo se spojit se serverem. Zkontrolujte připojení k internetu a zkuste to znovu.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className={kartaClass} aria-labelledby="ucet-email">
      <h2 id="ucet-email" className={nadpisClass}>
        E-mail
      </h2>
      {email ? (
        <p className="mt-3 break-words text-base text-ink">{email}</p>
      ) : (
        <p className="mt-3 text-base text-ink-2">
          Zatím nemáte e-mail. S ním si zapomenuté heslo obnovíte sami a můžete se jím i přihlašovat.
        </p>
      )}

      {!emailyZapnute ? (
        <p className="mt-4 text-base text-ink-2">
          Posílání e-mailů zatím není zapnuté, e-mail půjde {email ? "změnit" : "doplnit"} později.
        </p>
      ) : odeslano ? (
        <div className="mt-4">
          <Hlaska
            text={`Poslali jsme odkaz na ${odeslano}. E-mail se u účtu změní, až na odkaz kliknete. Odkaz platí 24 hodin.`}
          />
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="hesloEmail">Současné heslo</Label>
            <Input id="hesloEmail" type="password" autoComplete="current-password" required
              value={hesloEmail} onChange={(e) => setHesloEmail(e.target.value)} disabled={loading} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="novyEmail">{email ? "Nový e-mail" : "Váš e-mail"}</Label>
            <Input
              id="novyEmail"
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              maxLength={254}
              value={novy}
              onChange={(e) => setNovy(e.target.value)}
              disabled={loading}
              className="bg-paper"
            />
          </div>
          <Button type="submit" className="w-full sm:w-auto" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Odesílám...</span>
              </>
            ) : (
              <span>{email ? "Změnit e-mail" : "Doplnit e-mail"}</span>
            )}
          </Button>
          <p className="text-[14px] text-ink-3">Na adresu přijde odkaz. E-mail se uloží, až ho potvrdíte.</p>
          {error && (
            <p className="text-base text-danger" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  );
}

function HesloSekce() {
  const [soucasne, setSoucasne] = useState("");
  const [nove, setNove] = useState("");
  const [znovu, setZnovu] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hotovo, setHotovo] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setHotovo(false);
    if (!soucasne) {
      setError("Zadejte současné heslo.");
      return;
    }
    if (nove.length < MIN_DELKA_HESLA) {
      setError(`Nové heslo musí mít alespoň ${MIN_DELKA_HESLA} znaků.`);
      return;
    }
    if (nove !== znovu) {
      setError("Nová hesla se neshodují.");
      return;
    }
    setLoading(true);
    try {
      const res = await authClient.changePassword({ currentPassword: soucasne, newPassword: nove, revokeOtherSessions: true });
      if (res?.error) {
        const code = res.error.code;
        setError(
          code === "INVALID_PASSWORD"
            ? "Současné heslo nesedí."
            : code === "PASSWORD_TOO_SHORT"
              ? `Nové heslo musí mít alespoň ${MIN_DELKA_HESLA} znaků.`
              : res.error.status === 429
                ? "Příliš mnoho pokusů. Zkuste to prosím za chvíli znovu."
                : "Heslo se nepodařilo změnit. Zkuste to prosím znovu."
        );
        return;
      }
      setHotovo(true);
      setSoucasne("");
      setNove("");
      setZnovu("");
    } catch {
      setError("Nepodařilo se spojit se serverem. Zkontrolujte připojení k internetu a zkuste to znovu.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className={kartaClass} aria-labelledby="ucet-heslo">
      <h2 id="ucet-heslo" className={nadpisClass}>
        Heslo
      </h2>
      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="soucasneHeslo">Současné heslo</Label>
          <PasswordInput
            id="soucasneHeslo"
            autoComplete="current-password"
            required
            value={soucasne}
            onChange={(e) => setSoucasne(e.target.value)}
            disabled={loading}
            className="bg-paper"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="noveHesloUcet">Nové heslo</Label>
          <PasswordInput
            id="noveHesloUcet"
            autoComplete="new-password"
            required
            minLength={MIN_DELKA_HESLA}
            value={nove}
            onChange={(e) => setNove(e.target.value)}
            placeholder={`Minimálně ${MIN_DELKA_HESLA} znaků`}
            disabled={loading}
            className="bg-paper"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="hesloZnovuUcet">Nové heslo znovu</Label>
          <PasswordInput
            id="hesloZnovuUcet"
            autoComplete="new-password"
            required
            minLength={MIN_DELKA_HESLA}
            value={znovu}
            onChange={(e) => setZnovu(e.target.value)}
            disabled={loading}
            className="bg-paper"
          />
        </div>
        <Button type="submit" className="w-full sm:w-auto" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Ukládám...</span>
            </>
          ) : (
            <span>Změnit heslo</span>
          )}
        </Button>
        {hotovo && <Hlaska text="Heslo je změněné. Ostatní zařízení jsme odhlásili." />}
        {error && (
          <p className="text-base text-danger" role="alert">
            {error}
          </p>
        )}
      </form>
    </section>
  );
}

function OdhlasitSekce() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const handle = async () => {
    setLoading(true);
    setError(null);
    try {
      await odhlasit();
    } catch {
      setError("Odhlášení se nepovedlo. Zkontrolujte připojení k internetu a zkuste to znovu.");
      setLoading(false);
    }
  };
  return (
    <div className="mt-6">
      <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={handle} disabled={loading}>
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-5 w-5" />}
        <span>Odhlásit se</span>
      </Button>
      {error && (
        <p className="mt-2 text-base text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function SkupinySekce({ skupiny }: { skupiny: string[] }) {
  return (
    <section className={kartaClass} aria-labelledby="ucet-skupiny">
      <h2 id="ucet-skupiny" className={nadpisClass}>
        Skupiny
      </h2>
      <p className="mt-3 break-words text-base text-ink-2">
        {skupiny.length === 0
          ? "Zatím nejste v žádné skupině. Recepty ve skupině vidí všichni její členové."
          : skupiny.length === 1
            ? `Jste ve skupině ${skupiny[0]}.`
            : `Jste ve skupinách: ${skupiny.join(", ")}.`}
      </p>
      <Link
        href="/skupiny"
        className="mt-4 flex min-h-[48px] items-center gap-3 rounded-sm border-[1.5px] border-line bg-paper px-4 text-base font-semibold text-ink hover:border-green"
      >
        <Users className="h-5 w-5 shrink-0 text-green" />
        <span className="min-w-0 flex-1">Moje skupiny a pozvánky</span>
        <ChevronRight className="h-5 w-5 shrink-0 text-ink-3" />
      </Link>
    </section>
  );
}

/** D6: „Stáhnout moje data“ (ZIP z /api/ucet/export, obyčejný odkaz: prohlížeč soubor sám stáhne). */
function DataSekce() {
  return (
    <section className={kartaClass} aria-labelledby="ucet-data">
      <h2 id="ucet-data" className={nadpisClass}>
        Vaše data
      </h2>
      <p className="mt-3 text-base text-ink-2">
        Stáhněte si všechno, co o vás Receptář má: účet, recepty, které jste napsala, oblíbené, záznamy o vaření, skupiny a fotky.
        Dostanete soubor ZIP.
      </p>
      <a
        href="/api/ucet/export"
        download
        className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-sm border-[1.5px] border-line bg-paper px-5 text-base font-semibold text-ink hover:border-green hover:bg-wash sm:w-auto"
      >
        <Download className="h-5 w-5" aria-hidden="true" />
        <span>Stáhnout moje data</span>
      </a>
      <p className="mt-3 text-[14px] text-ink-3">Stáhnout jde jednou za 10 minut.</p>
    </section>
  );
}

interface NahledSmazani {
  skupinyKPredani: { id: number; name: string; clenu: number }[];
  posledniAdmin: boolean;
  stats: { smazanoReceptu: number; ponechanoSkupine: number; smazanoSkupin: number } | null;
}

/** 2–4: množné číslo slovesa („smažou se 2 recepty“), jinak jednotné („smaže se 5 receptů“). */
const mn = (n: number) => n >= 2 && n <= 4;

function recepty(n: number) {
  return n === 1 ? "1 recept" : n >= 2 && n <= 4 ? `${n} recepty` : `${n} receptů`;
}

/** D6: smazání vlastního účtu: náhled důsledků (GET /api/ucet/smazat), potvrzení heslem (POST). */
function SmazatUcetSekce() {
  const [otevreno, setOtevreno] = useState(false);
  const [nahled, setNahled] = useState<NahledSmazani | null>(null);
  const [heslo, setHeslo] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const otevrit = async () => {
    setOtevreno(true);
    setError(null);
    setNahled(null);
    try {
      const res = await fetch("/api/ucet/smazat", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      setNahled((await res.json()) as NahledSmazani);
    } catch {
      setError("Nepodařilo se načíst, co by se smazalo. Obnovte stránku a zkuste to znovu.");
    }
  };

  const smazat = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!heslo) {
      setError("Zadejte své heslo.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/ucet/smazat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ heslo }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
      if (!res.ok) {
        setError(
          data.code === "spatne_heslo"
            ? "Heslo nesedí. Zkuste ho zadat znovu."
            : data.error ?? "Účet se nepodařilo smazat. Zkuste to prosím znovu."
        );
        if (data.code === "vlastnik_skupiny" || data.code === "posledni_admin") void otevrit();
        return;
      }
      // Tvrdý přechod jako u odhlášení: vyčistí stav klienta i RSC.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/login?smazano=1");
    } catch {
      setError("Nepodařilo se spojit se serverem. Zkontrolujte připojení k internetu a zkuste to znovu.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className={kartaClass} aria-labelledby="ucet-smazat">
      <h2 id="ucet-smazat" className={nadpisClass}>
        Smazat účet
      </h2>
      <p className="mt-3 text-base text-ink-2">
        Smaže se váš účet a soukromé recepty i s fotkami. Recepty ve skupinách zůstanou skupině. Vrátit to nejde.
      </p>
      {!otevreno ? (
        <Button type="button" variant="destructiveOutline" className="mt-4 w-full sm:w-auto" onClick={otevrit}>
          <Trash2 className="h-5 w-5" />
          <span>Smazat účet</span>
        </Button>
      ) : (
        <div className="mt-4 space-y-4">
          {!nahled && !error && (
            <p className="flex items-center gap-2 text-base text-ink-2">
              <Loader2 className="h-4 w-4 animate-spin" /> Zjišťuji, co by se smazalo…
            </p>
          )}
          {nahled && nahled.skupinyKPredani.length > 0 && (
            <div className="rounded-sm border border-danger bg-danger-wash p-4 text-base text-ink">
              <p className="font-semibold">
                Nejdřív předejte vlastnictví {nahled.skupinyKPredani.length === 1 ? "skupiny" : "skupin"}
              </p>
              <p className="mt-2">
                {nahled.skupinyKPredani.length === 1 ? "Jste vlastníkem skupiny, ve které jsou další lidé." : "Jste vlastníkem skupin, ve kterých jsou další lidé."} Ve skupině u člena klikněte na Upravit a pak na Předat vlastnictví skupiny. Potom účet smažete.
              </p>
              <ul className="mt-3 space-y-2">
                {nahled.skupinyKPredani.map((g) => (
                  <li key={g.id}>
                    <Link href={`/skupiny/${g.id}`} className="inline-flex min-h-[44px] items-center font-semibold text-green underline underline-offset-4">
                      {g.name} ({g.clenu >= 5 ? `${g.clenu} členů` : `${g.clenu} členové`})
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {nahled && nahled.skupinyKPredani.length === 0 && nahled.posledniAdmin && (
            <p className="rounded-sm border border-danger bg-danger-wash p-4 text-base text-ink">
              Jste jediný správce aplikace. Účet nejde smazat, dokud ve Správě nebude jiný správce.
            </p>
          )}
          {nahled?.stats && (
            <form onSubmit={smazat} className="space-y-4">
              <ul className="list-disc space-y-2 pl-5 text-base text-ink">
                <li>
                  {nahled.stats.smazanoReceptu === 0
                    ? "Nemáte žádné soukromé recepty, žádný recept se nesmaže."
                    : `Natrvalo se ${mn(nahled.stats.smazanoReceptu) ? "smažou" : "smaže"} ${recepty(nahled.stats.smazanoReceptu)} (soukromé a v Koši) i s fotkami.`}
                </li>
                {nahled.stats.ponechanoSkupine > 0 && (
                  <li>
                    {`${recepty(nahled.stats.ponechanoSkupine)} ve skupinách ${mn(nahled.stats.ponechanoSkupine) ? "zůstanou" : "zůstane"} skupině. Bude u nich vaše jméno, starat se o ně budou správci skupiny.`}
                  </li>
                )}
                {nahled.stats.smazanoSkupin > 0 && (
                  <li>{`Smaže se ${nahled.stats.smazanoSkupin === 1 ? "skupina" : "skupiny"}, ve které jste sama.`}</li>
                )}
                <li>Smažou se oblíbené recepty, záznamy o vaření a členství ve skupinách.</li>
                <li>Odhlásíte se na všech zařízeních, i v aplikaci v telefonu.</li>
                <li>Ze záloh data zmizí zhruba do 6 měsíců.</li>
              </ul>
              <p className="text-base text-ink-2">
                Než účet smažete, můžete si výš stáhnout svá data.
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="hesloSmazani">Pro potvrzení zadejte své heslo</Label>
                <PasswordInput
                  id="hesloSmazani"
                  autoComplete="current-password"
                  required
                  value={heslo}
                  onChange={(e) => setHeslo(e.target.value)}
                  disabled={loading}
                  className="bg-paper"
                />
              </div>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Button type="submit" variant="destructive" className="w-full sm:w-auto" disabled={loading}>
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-5 w-5" />}
                  <span>Smazat účet natrvalo</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full sm:w-auto"
                  onClick={() => {
                    setOtevreno(false);
                    setHeslo("");
                    setError(null);
                  }}
                  disabled={loading}
                >
                  Nechat účet
                </Button>
              </div>
            </form>
          )}
          {error && (
            <p className="text-base text-danger" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
