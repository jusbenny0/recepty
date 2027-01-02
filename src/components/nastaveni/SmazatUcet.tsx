"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/PasswordInput";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import { Loader2, Trash2 } from "lucide-react";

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
export function SmazatUcet({ maHeslo = true }: { maHeslo?: boolean }) {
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
    if (maHeslo && !heslo) {
      setError("Zadejte své heslo.");
      return;
    }
    if (!maHeslo && heslo.trim() !== "SMAZAT") {
      setError("Pro potvrzení napište SMAZAT.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/ucet/smazat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(maHeslo ? { heslo } : { potvrzeni: heslo.trim() }),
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
    <section className="scroll-mt-24 rounded-sm border border-danger bg-wash p-4 lg:p-6" aria-labelledby="ucet-smazat">
      <h2 id="ucet-smazat" className="text-xl font-semibold text-danger">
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
                <Label htmlFor="hesloSmazani">
                  {maHeslo ? "Pro potvrzení zadejte své heslo" : "Pro potvrzení napište SMAZAT"}
                </Label>
                {maHeslo ? (
                  <PasswordInput
                    id="hesloSmazani"
                    autoComplete="current-password"
                    required
                    value={heslo}
                    onChange={(e) => setHeslo(e.target.value)}
                    disabled={loading}
                    className="bg-paper"
                  />
                ) : (
                  <Input
                    id="hesloSmazani"
                    autoComplete="off"
                    required
                    value={heslo}
                    onChange={(e) => setHeslo(e.target.value)}
                    disabled={loading}
                    className="bg-paper"
                  />
                )}
              </div>
              <div className="flex flex-col flex-wrap gap-3 lg:flex-row">
                <Button type="submit" variant="destructive" className="h-auto w-full whitespace-normal py-3 sm:w-auto" disabled={loading}>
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
          {!nahled?.stats && (error || nahled) && (
            <Button type="button" variant="outline" onClick={() => { setOtevreno(false); setError(null); setHeslo(""); }}>
              Zavřít
            </Button>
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
