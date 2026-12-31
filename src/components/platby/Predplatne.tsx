import { Blok, Odkaz, Radek } from "@/components/nastaveni/Radky";
import { Portal } from "./Tlacitka";
import { cena, den, ZkusebniRezim } from "./Spolecne";
import { mojeNaroky, type Narok } from "@/lib/platby";
import { platbyRezim } from "@/lib/platby-config";

function stav(n: Narok) {
  if (!n.aktivni) return "Skončilo.";
  if (n.zdroj === "jednorazove") return "Koupeno natrvalo.";
  if (n.stav === "past_due") return `Poslední platba neprošla. Přístup trvá do ${den(n.plati_do!)}.`;
  if (n.konci) return `Zrušeno. Přístup trvá do ${den(n.plati_do!)}, další platba nebude.`;
  if (n.dalsi_platba) return `${n.stav === "trialing" ? "Zkušební doba. První" : "Další"} platba ${den(n.dalsi_platba)}.`;
  return `Přístup do ${den(n.plati_do!)}.`;
}

function Zdarma() {
  return (
    <Blok>
      <Radek nazev="Předplatné je aktivní" akce={<span className="font-medium text-green">Zdarma</span>}>
        <p>Bez platby a bez časového omezení. Kartu nepotřebujete.</p>
      </Radek>
      <Radek nazev="Co máte k dispozici">
        <p>Psaní a úpravy vlastních receptů. Placené sekce se vám otevřou samy, až nějaké přibudou.</p>
      </Radek>
    </Blok>
  );
}

export async function Predplatne({ id, zdarma }: { id: string; zdarma: boolean }) {
  if (!platbyRezim()) return <Zdarma />;
  const { naroky, portal } = await mojeNaroky(id);
  return (
    <>
      <ZkusebniRezim zkusebni={platbyRezim() === "zkusebni"} />
      {zdarma && <Zdarma />}
      <Blok nadpis="Moje platby">
        {!naroky.length && <p className="py-4">Zatím nic nemáte. Po zaplacení se to tady objeví během chvíle.</p>}
        {naroky.map((n) => (
          <Radek key={n.id} nazev={n.zdroj === "jednorazove" && n.sekce ? `${n.nazev}: ${n.sekce}` : n.nazev}>
            <p>{cena(n.cena_kc, n.obdobi)}</p>
            <p>{stav(n)}</p>
          </Radek>
        ))}
        {portal && <Portal />}
        <Odkaz href="/nabidka">Zobrazit nabídku</Odkaz>
      </Blok>
      <p className="text-ink-2">
        Předplatné zrušíte tlačítkem pro správu platby, kde také změníte kartu a najdete doklady. Přístup doběhne do konce
        zaplaceného období. Vlastní recepty vám i potom zůstanou ke čtení a stažení.
      </p>
    </>
  );
}
