"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Copy, Crown, Link2, Loader2, LogOut, Mail, Pencil, Shield, Trash2, UserMinus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { volejApi } from "@/components/skupiny/api";

type Role = "owner" | "admin" | "member";

const ROLE: Record<Role, string> = { owner: "Vlastník", admin: "Správce skupiny", member: "Člen" };

interface Props {
  skupina: { id: number; name: string; rodina: boolean };
  mojeRole: Role;
  mojeId: string;
  clenove: { id: string; jmeno: string; role: Role }[];
  pozvanky: { id: number; email: string | null; role: "admin" | "member"; maxUses: number; uses: number; platiDo: string }[];
  emailyZapnute: boolean;
  platnostDni: number;
}

const kartaClass = "mt-6 rounded-sm border border-rule bg-wash p-5 sm:p-6";
const nadpisClass = "font-heading text-xl font-semibold text-ink";
// dlouhé popisky se na 320 px zalomí místo přetečení (Button má jinak whitespace-nowrap)
const zalomit = "h-auto min-h-[48px] whitespace-normal py-2 text-left";

function Chyba({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p className="mt-3 text-base text-danger" role="alert">
      {text}
    </p>
  );
}

export function SkupinaSprava({ skupina, mojeRole, mojeId, clenove, pozvanky, emailyZapnute, platnostDni }: Props) {
  const router = useRouter();
  const spravce = mojeRole !== "member";
  const vlastnik = mojeRole === "owner";
  const sam = clenove.length === 1;

  return (
    <>
      <Link href="/skupiny" className="inline-flex min-h-[44px] items-center text-base font-semibold text-green hover:underline">
        Zpět na Skupiny
      </Link>
      <Nazev skupina={skupina} muze={spravce} onHotovo={() => router.refresh()} />
      <p className="mt-2 text-base text-ink-2">
        Vaše role: <span className="font-semibold text-ink">{ROLE[mojeRole]}</span>
      </p>

      <Clenove skupinaId={skupina.id} clenove={clenove} mojeRole={mojeRole} mojeId={mojeId} onHotovo={() => router.refresh()} />

      {spravce && (
        <Pozvat
          skupinaId={skupina.id}
          vlastnik={vlastnik}
          emailyZapnute={emailyZapnute}
          platnostDni={platnostDni}
          onHotovo={() => router.refresh()}
        />
      )}
      {spravce && pozvanky.length > 0 && <Pozvanky skupinaId={skupina.id} pozvanky={pozvanky} onHotovo={() => router.refresh()} />}

      <Odejit skupina={skupina} vlastnik={vlastnik} sam={sam} mojeId={mojeId} />
    </>
  );
}

function Nazev({ skupina, muze, onHotovo }: { skupina: Props["skupina"]; muze: boolean; onHotovo: () => void }) {
  const [upravuji, setUpravuji] = useState(false);
  const [nazev, setNazev] = useState(skupina.name);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ulozit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await volejApi("PATCH", `/api/skupiny/${skupina.id}`, { name: nazev });
    setLoading(false);
    if (!res.ok) return setError(res.error);
    setUpravuji(false);
    onHotovo();
  };

  if (upravuji) {
    return (
      <form onSubmit={ulozit} className="mt-3 space-y-3">
        <Label htmlFor="prejmenovat">Nový název skupiny</Label>
        <Input id="prejmenovat" value={nazev} maxLength={80} onChange={(e) => setNazev(e.target.value)} disabled={loading} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-5 w-5" />}
            <span>Uložit název</span>
          </Button>
          <Button type="button" variant="outline" onClick={() => { setUpravuji(false); setNazev(skupina.name); setError(null); }} disabled={loading}>
            <span>Zrušit</span>
          </Button>
        </div>
        <Chyba text={error} />
      </form>
    );
  }
  return (
    <div className="mt-2 flex flex-wrap items-start gap-x-3 gap-y-1">
      <h1 className="min-w-0 break-words font-heading text-[28px] font-semibold leading-[1.1] tracking-[-0.01em] text-ink lg:text-[40px]">
        {skupina.name}
      </h1>
      {muze && (
        <button
          type="button"
          onClick={() => setUpravuji(true)}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-base font-semibold text-green hover:underline"
        >
          <Pencil className="h-4 w-4" />
          Přejmenovat
        </button>
      )}
    </div>
  );
}

function Clenove({
  skupinaId,
  clenove,
  mojeRole,
  mojeId,
  onHotovo,
}: {
  skupinaId: number;
  clenove: Props["clenove"];
  mojeRole: Role;
  mojeId: string;
  onHotovo: () => void;
}) {
  const [otevreny, setOtevreny] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const akce = async (clen: Props["clenove"][number], co: "admin" | "member" | "owner" | "odebrat") => {
    const otazka =
      co === "owner"
        ? `Předat vlastnictví skupiny členovi ${clen.jmeno}? Vy se stanete správcem skupiny a vrátit to může jen nový vlastník.`
        : co === "odebrat"
          ? `Odebrat ${clen.jmeno} ze skupiny? Jeho recepty v této skupině budou soukromé a zůstanou jen jemu.`
          : null;
    if (otazka && !window.confirm(otazka)) return;
    setLoading(true);
    setError(null);
    const res =
      co === "odebrat"
        ? await volejApi("DELETE", `/api/skupiny/${skupinaId}/clenove/${encodeURIComponent(clen.id)}`)
        : await volejApi("PATCH", `/api/skupiny/${skupinaId}/clenove/${encodeURIComponent(clen.id)}`, { role: co });
    setLoading(false);
    if (!res.ok) return setError(res.error);
    setOtevreny(null);
    onHotovo();
  };

  return (
    <section className={kartaClass} aria-labelledby="clenove">
      <h2 id="clenove" className={nadpisClass}>
        Členové ({clenove.length})
      </h2>
      <ul className="mt-3 divide-y divide-rule">
        {clenove.map((c) => {
          const ja = c.id === mojeId;
          const muzeRole = mojeRole === "owner" && !ja;
          const muzeOdebrat = !ja && c.role !== "owner" && mojeRole !== "member";
          const maAkce = muzeRole || muzeOdebrat;
          return (
            <li key={c.id} className="py-3">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-paper text-ink-3">
                  {c.role === "owner" ? <Crown className="h-4 w-4" /> : c.role === "admin" ? <Shield className="h-4 w-4" /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-base font-semibold text-ink">
                    {c.jmeno}
                    {ja && <span className="font-normal text-ink-3"> (vy)</span>}
                  </span>
                  <span className="block text-sm text-ink-3">{ROLE[c.role]}</span>
                </span>
                {maAkce && (
                  <button
                    type="button"
                    aria-expanded={otevreny === c.id}
                    onClick={() => setOtevreny(otevreny === c.id ? null : c.id)}
                    className="inline-flex min-h-[44px] shrink-0 items-center rounded-sm border-[1.5px] border-line bg-paper px-3 text-base font-semibold text-ink hover:border-green"
                  >
                    {otevreny === c.id ? "Zavřít" : "Upravit"}
                  </button>
                )}
              </div>
              {maAkce && otevreny === c.id && (
                <div className="mt-3 flex flex-col gap-2 sm:pl-12">
                  {muzeRole && c.role === "member" && (
                    <Button variant="outline" className={zalomit} disabled={loading} onClick={() => akce(c, "admin")}>
                      <Shield className="h-5 w-5" />
                      <span>Udělat správcem skupiny</span>
                    </Button>
                  )}
                  {muzeRole && c.role === "admin" && (
                    <Button variant="outline" className={zalomit} disabled={loading} onClick={() => akce(c, "member")}>
                      <Shield className="h-5 w-5" />
                      <span>Zrušit správce, nechat jako člena</span>
                    </Button>
                  )}
                  {muzeRole && (
                    <Button variant="outline" className={zalomit} disabled={loading} onClick={() => akce(c, "owner")}>
                      <Crown className="h-5 w-5" />
                      <span>Předat vlastnictví skupiny</span>
                    </Button>
                  )}
                  {muzeOdebrat && (
                    <Button variant="destructiveOutline" className={zalomit} disabled={loading} onClick={() => akce(c, "odebrat")}>
                      <UserMinus className="h-5 w-5" />
                      <span>Odebrat ze skupiny</span>
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {mojeRole !== "member" && (
        <p className="mt-2 text-sm text-ink-3">
          Správce skupiny může zvát a odebírat členy a upravovat recepty skupiny. Role mění jen vlastník.
        </p>
      )}
      <Chyba text={error} />
    </section>
  );
}

function Pozvat({
  skupinaId,
  vlastnik,
  emailyZapnute,
  platnostDni,
  onHotovo,
}: {
  skupinaId: number;
  vlastnik: boolean;
  emailyZapnute: boolean;
  platnostDni: number;
  onHotovo: () => void;
}) {
  const [email, setEmail] = useState("");
  const [maxUses, setMaxUses] = useState(1);
  const [role, setRole] = useState<"member" | "admin">("member");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hotovo, setHotovo] = useState<{ odkaz: string; email: string | null; odeslano: boolean } | null>(null);
  const [zkopirovano, setZkopirovano] = useState(false);

  const vytvorit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setZkopirovano(false);
    const res = await volejApi<{ odkaz: string; email: string | null; emailVysledek: string | null }>(
      "POST",
      `/api/skupiny/${skupinaId}/pozvanky`,
      { email: email.trim() || undefined, maxUses, role }
    );
    setLoading(false);
    if (!res.ok) return setError(res.error);
    setHotovo({ odkaz: res.data.odkaz, email: res.data.email, odeslano: res.data.emailVysledek === "odeslano" });
    setEmail("");
    onHotovo();
  };

  const kopirovat = async () => {
    if (!hotovo) return;
    try {
      await navigator.clipboard.writeText(hotovo.odkaz);
      setZkopirovano(true);
    } catch {
      setZkopirovano(false);
      setError("Odkaz se nepodařilo zkopírovat. Označte ho v poli a zkopírujte ručně.");
    }
  };

  return (
    <section className={kartaClass} aria-labelledby="pozvat">
      <h2 id="pozvat" className={nadpisClass}>
        Pozvat do skupiny
      </h2>
      <p className="mt-3 text-base text-ink-2">
        Vytvoříte odkaz a pošlete ho, komu chcete (zprávou, e-mailem). Kdo ho otevře a přihlásí se, přidá se do skupiny.
        Odkaz platí {platnostDni} dní.
      </p>

      {hotovo ? (
        <div className="mt-4 space-y-3 rounded-sm border border-rule bg-paper p-4" role="status">
          <p className="text-base font-semibold text-ink">Pozvánka je hotová</p>
          {hotovo.email && (
            <p className="break-words text-base text-ink-2">
              {hotovo.odeslano
                ? `E-mail s pozvánkou jsme poslali na ${hotovo.email}. Pozvánku přijme jen účet s touto adresou.`
                : `E-maily se zatím neposílají, pošlete prosím odkaz na ${hotovo.email} sami. Pozvánku přijme jen účet s touto adresou.`}
            </p>
          )}
          <Label htmlFor="odkaz-pozvanky">Odkaz na pozvánku</Label>
          <Input id="odkaz-pozvanky" readOnly value={hotovo.odkaz} onFocus={(e) => e.currentTarget.select()} className="bg-wash text-sm" />
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="button" onClick={kopirovat} className="w-full sm:w-auto">
              {zkopirovano ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
              <span>{zkopirovano ? "Zkopírováno" : "Zkopírovat odkaz"}</span>
            </Button>
            <Button type="button" variant="outline" onClick={() => setHotovo(null)} className="w-full sm:w-auto">
              <span>Vytvořit další pozvánku</span>
            </Button>
          </div>
          <p className="text-sm text-ink-3">Odkaz uvidíte jen teď. Kdybyste ho ztratili, vytvořte nový a starý zrušte.</p>
        </div>
      ) : (
        <form onSubmit={vytvorit} className="mt-4 space-y-4">
          {emailyZapnute && (
            <div className="space-y-1.5">
              <Label htmlFor="email-pozvanky">E-mail (nepovinné)</Label>
              <Input
                id="email-pozvanky"
                type="email"
                autoComplete="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loading}
              />
              <p className="text-sm text-ink-3">S e-mailem pozvánku přijme jen účet s touto adresou a odkaz jí i pošleme.</p>
            </div>
          )}
          {!email.trim() && (
            <div className="space-y-1.5">
              <Label htmlFor="pocet-pozvanky">Kolik lidí může odkaz použít</Label>
              <select
                id="pocet-pozvanky"
                value={maxUses}
                onChange={(e) => setMaxUses(Number(e.target.value))}
                disabled={loading}
                className="h-12 min-h-[48px] w-full rounded-sm border-[1.5px] border-line bg-paper px-3 text-base text-ink"
              >
                <option value={1}>1 člověk</option>
                <option value={2}>2 lidé</option>
                <option value={5}>5 lidí</option>
                <option value={10}>10 lidí</option>
                <option value={20}>20 lidí</option>
              </select>
            </div>
          )}
          {vlastnik && (
            <div className="space-y-1.5">
              <Label htmlFor="role-pozvanky">Role nového člena</Label>
              <select
                id="role-pozvanky"
                value={role}
                onChange={(e) => setRole(e.target.value === "admin" ? "admin" : "member")}
                disabled={loading}
                className="h-12 min-h-[48px] w-full rounded-sm border-[1.5px] border-line bg-paper px-3 text-base text-ink"
              >
                <option value="member">Člen</option>
                <option value="admin">Správce skupiny</option>
              </select>
            </div>
          )}
          <Button type="submit" disabled={loading} className="w-full sm:w-auto">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : email.trim() ? <Mail className="h-5 w-5" /> : <Link2 className="h-5 w-5" />}
            <span>{email.trim() ? "Poslat pozvánku" : "Vytvořit odkaz"}</span>
          </Button>
        </form>
      )}
      <Chyba text={error} />
    </section>
  );
}

function Pozvanky({ skupinaId, pozvanky, onHotovo }: { skupinaId: number; pozvanky: Props["pozvanky"]; onHotovo: () => void }) {
  const [loading, setLoading] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const zrusit = async (id: number) => {
    if (!window.confirm("Zrušit tuto pozvánku? Odkaz pak už nikoho do skupiny nepřidá.")) return;
    setLoading(id);
    setError(null);
    const res = await volejApi("DELETE", `/api/skupiny/${skupinaId}/pozvanky/${id}`);
    setLoading(null);
    if (!res.ok) return setError(res.error);
    onHotovo();
  };

  return (
    <section className={kartaClass} aria-labelledby="pozvanky">
      <h2 id="pozvanky" className={nadpisClass}>
        Platné pozvánky
      </h2>
      <ul className="mt-3 divide-y divide-rule">
        {pozvanky.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
            <span className="min-w-0 flex-1 basis-48">
              <span className="block break-words text-base font-semibold text-ink">
                {p.email ? `Pro ${p.email}` : p.maxUses === 1 ? "Odkaz pro 1 člověka" : `Odkaz pro ${p.maxUses} lidí`}
              </span>
              <span className="block text-sm text-ink-3">
                {p.role === "admin" ? "Správce skupiny · " : ""}
                Použito {p.uses} z {p.maxUses} · platí do {p.platiDo}
              </span>
            </span>
            <Button variant="outline" size="sm" disabled={loading === p.id} onClick={() => zrusit(p.id)}>
              {loading === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-5 w-5" />}
              <span>Zrušit</span>
            </Button>
          </li>
        ))}
      </ul>
      <Chyba text={error} />
    </section>
  );
}

function Odejit({ skupina, vlastnik, sam, mojeId }: { skupina: Props["skupina"]; vlastnik: boolean; sam: boolean; mojeId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const odejit = async () => {
    const otazka = sam
      ? `Jste ve skupině ${skupina.name} sami. Odchodem se skupina smaže a vaše recepty v ní budou soukromé. Pokračovat?`
      : `Opravdu odejít ze skupiny ${skupina.name}? Vaše recepty v ní budou soukromé (zůstanou vám) a recepty ostatních ze skupiny přestanete vidět.`;
    if (!window.confirm(otazka)) return;
    setLoading(true);
    setError(null);
    const res = await volejApi("DELETE", `/api/skupiny/${skupina.id}/clenove/${encodeURIComponent(mojeId)}`);
    if (!res.ok) {
      setLoading(false);
      return setError(res.error);
    }
    router.push("/skupiny");
    router.refresh();
  };

  const smazat = async () => {
    if (
      !window.confirm(
        `Smazat skupinu ${skupina.name}? Recepty ve skupině budou soukromé, každý je dál uvidí jen jejich autor. Členové a pozvánky se zruší. Vrátit to nejde.`
      )
    )
      return;
    setLoading(true);
    setError(null);
    const res = await volejApi("DELETE", `/api/skupiny/${skupina.id}`);
    if (!res.ok) {
      setLoading(false);
      return setError(res.error);
    }
    router.push("/skupiny");
    router.refresh();
  };

  const muzeOdejit = !vlastnik || (sam && !skupina.rodina);
  return (
    <section className={cn(kartaClass, "mb-4")} aria-labelledby="odejit">
      <h2 id="odejit" className={nadpisClass}>
        {vlastnik ? "Odejít nebo smazat" : "Odejít ze skupiny"}
      </h2>
      {vlastnik && !sam && (
        <p className="mt-3 text-base text-ink-2">
          Skupinu vlastníte. Než z ní odejdete, předejte vlastnictví jinému členovi (u jeho jména Upravit).
        </p>
      )}
      {skupina.rodina && vlastnik && (
        <p className="mt-3 text-base text-ink-2">Skupinu Rodina nejde smazat, jsou v ní recepty celé rodiny.</p>
      )}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {muzeOdejit && (
          <Button variant="outline" className={zalomit} disabled={loading} onClick={odejit}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-5 w-5" />}
            <span>Odejít ze skupiny</span>
          </Button>
        )}
        {vlastnik && !skupina.rodina && (
          <Button variant="destructiveOutline" className={zalomit} disabled={loading} onClick={smazat}>
            <Trash2 className="h-5 w-5" />
            <span>Smazat skupinu</span>
          </Button>
        )}
      </div>
      <Chyba text={error} />
    </section>
  );
}
