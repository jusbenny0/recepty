import type { Metadata } from "next";
import Link from "next/link";
import { Oddil, PravniStranka, PROVOZOVATEL_EMAIL } from "@/components/PravniStranka";

export const metadata: Metadata = {
  title: "Podmínky používání",
  description: "Pravidla používání Receptáře: účet, váš obsah, zakázaný obsah, odpovědnost a zrušení účtu.",
};

/**
 * D6 (docs/PRODUKCE.md kap. 6.3, osnova k obsahu uživatelů od Adama 20. 12., O4, O6). Veřejná stránka (výjimka v src/proxy.ts).
 * Odpovědnost za obsah uživatelů: výluka platí jen do doby, než se provozovatel o protiprávním obsahu dozví (DSA čl. 6).
 */
export default function PodminkyPage() {
  const mail = <a href={`mailto:${PROVOZOVATEL_EMAIL}`}>{PROVOZOVATEL_EMAIL}</a>;
  return (
    <PravniStranka
      nadpis="Podmínky používání"
      aktualizovano="20. prosince 2026"
      uvod={
        <p>
          Krátká pravidla, podle kterých Receptář funguje. Používáním Receptáře s nimi souhlasíte. Jak zacházíme s vašimi údaji, popisuje
          stránka <Link href="/soukromi">Ochrana soukromí</Link>.
        </p>
      }
    >
      <Oddil id="provozovatel" nadpis="Kdo Receptář provozuje">
        <p>Receptář provozuje Adam Beneš (provozovatel, dále též „my“), soukromá osoba, kontakt {mail}.</p>
      </Oddil>

      <Oddil id="sluzba" nadpis="Co Receptář je">
        <p>
          Receptář je osobní a rodinná kuchařka na internetu a v aplikaci pro Android. Můžete si do něj ukládat recepty, sdílet je ve
          skupině nebo odkazem a vařit podle nich. Používání je zdarma.
        </p>
        <p>
          Receptář provozujeme ve volném čase a bez záruky. Snažíme se, aby fungoval a data byla v bezpečí (každou noc je zálohujeme),
          ale nemůžeme slíbit, že bude dostupný vždy a bez chyb. Funkce se mohou měnit. Kdybychom Receptář ukončovali, dáme vám vědět
          předem, abyste si stihli stáhnout svá data.
        </p>
      </Oddil>

      <Oddil id="ucet" nadpis="Váš účet">
        <ul>
          <li>
            Účet si můžete založit sami registrací, nebo vám ho založí správce. Registrací (zaškrtnutím souhlasu) tyto podmínky přijímáte.
          </li>
          <li>Heslo nikomu nesdělujte. Za to, co se z vašeho účtu stane, odpovídáte vy.</li>
          <li>Když máte podezření, že heslo zná někdo další, změňte ho v nastavení a dejte nám vědět.</li>
          <li>Údaje u účtu (jméno, e-mail) mají být pravdivé, aby vás ostatní ve skupině poznali.</li>
          <li>Jeden účet může mít nejvýš 500 receptů a 200 MB fotek. Limity chrání Receptář před zneužitím.</li>
        </ul>
      </Oddil>

      <Oddil id="obsah" nadpis="Váš obsah">
        <ul>
          <li>
            Recepty, texty a fotky, které do Receptáře vložíte, zůstávají vaše. Nahráním potvrzujete, že k nim máte práva (například že
            jste fotku vyfotili sami nebo ji smíte použít) a že za ně odpovídáte.
          </li>
          <li>
            Abychom mohli Receptář provozovat, dáváte nám bezplatné svolení obsah ukládat, upravovat do zobrazitelné podoby (třeba zmenšit
            fotku) a ukazovat ho těm, komu ho sami zpřístupníte: editorům, členům skupiny, lidem se sdíleným odkazem, a pokud recept sami
            zveřejníte ve veřejném katalogu, i ostatním. Svolení končí smazáním obsahu.
          </li>
          <li>
            Recepty, které jste dali do skupiny, zůstanou skupině i po smazání vašeho účtu (s vaším jménem). Pro ně svolení trvá, dokud je
            skupina nesmaže. Nechcete-li to, smažte je nebo je přepněte na „Jen já“ ještě před smazáním účtu.
          </li>
          <li>
            Cizí fotky a texty vkládejte jen tehdy, když to jejich licence dovoluje, a uveďte autora a licenci, jak licence žádá.
          </li>
        </ul>
      </Oddil>

      <Oddil id="zakazano" nadpis="Co do Receptáře nepatří">
        <ul>
          <li>obsah, který porušuje zákon nebo práva jiných (autorská práva, soukromí, dobré jméno),</li>
          <li>cizí fotky a texty bez svolení autora,</li>
          <li>osobní údaje jiných lidí bez jejich souhlasu,</li>
          <li>nenávistný, násilný nebo sexuální obsah,</li>
          <li>reklama, spam a cokoli, co škodí Receptáři nebo jeho uživatelům (viry, zahlcování, zkoušení cizích hesel).</li>
        </ul>
      </Oddil>

      <Oddil id="nahlaseni" nadpis="Protiprávní obsah a nahlášení">
        <p>
          Obsah uživatelů předem nekontrolujeme a neodpovídáme za něj. Když se ale dozvíme, že je někde obsah protiprávní, bez zbytečného
          odkladu ho odstraníme nebo znepřístupníme. Takový obsah nám můžete nahlásit na {mail}: napište, o jaký recept nebo fotku jde
          (nejlépe odkaz) a proč je podle vás protiprávní.
        </p>
        <p>
          Účet, který tyto podmínky vážně nebo opakovaně porušuje, můžeme omezit nebo zrušit. Pokud to půjde, nejdřív vás upozorníme a
          řekneme proč.
        </p>
      </Oddil>

      <Oddil id="limity" nadpis="Limity">
        <p>
          Aby Receptář zůstal rychlý pro všechny, má rozumné limity, například fotka může mít nejvýš 10 MB a některé akce nejdou opakovat
          příliš často. Když na limit narazíte, aplikace vám to řekne.
        </p>
      </Oddil>

      <Oddil id="odpovednost" nadpis="Recepty a odpovědnost">
        <p>
          Recepty píší uživatelé. Za jejich správnost (množství, doby, alergeny) neručíme, při vaření se řiďte i vlastním úsudkem.
          Za škody vzniklé používáním Receptáře odpovídáme jen v rozsahu, ve kterém odpovědnost nelze podle zákona vyloučit.
        </p>
      </Oddil>

      <Oddil id="zruseni" nadpis="Zrušení účtu">
        <p>
          Účet můžete kdykoli smazat v sekci <Link href="/nastaveni/data">Soukromí a data</Link>. Předtím si můžete stáhnout svá data. Co se při smazání
          stane, popisuje stránka <Link href="/soukromi#smazani">Ochrana soukromí</Link>. Neaktivní účty sami nemažeme.
        </p>
      </Oddil>

      <Oddil id="zmeny" nadpis="Změny podmínek">
        <p>
          Podmínky můžeme upravit, třeba když přibude nová funkce. O podstatné změně vám dáme vědět v aplikaci nejméně 14 dní předem.
          Když s novými podmínkami nesouhlasíte, můžete účet smazat.
        </p>
        <p>Podmínky se řídí českým právem. Dotazy a stížnosti posílejte na {mail}.</p>
      </Oddil>
    </PravniStranka>
  );
}
