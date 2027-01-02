import type { Metadata } from "next";
import Link from "next/link";
import { Oddil, PravniStranka, PROVOZOVATEL_EMAIL } from "@/components/PravniStranka";

export const metadata: Metadata = {
  title: "Ochrana soukromí",
  description: "Jaké údaje Receptář ukládá, proč, jak dlouho a jaká máte práva.",
};

/**
 * D6 (docs/PRODUKCE.md kap. 6.3): zásady zpracování osobních údajů. Veřejná stránka (výjimka v src/proxy.ts).
 * Každé tvrzení odpovídá kódu nebo rozhodnutí v PRODUKCE.md (O3, O5, O6); při změně chování upravit i tady.
 */
export default function SoukromiPage() {
  const mail = <a href={`mailto:${PROVOZOVATEL_EMAIL}`}>{PROVOZOVATEL_EMAIL}</a>;
  return (
    <PravniStranka
      nadpis="Ochrana soukromí"
      aktualizovano="20. prosince 2026"
      uvod={
        <p>
          Tady najdete, jaké údaje o vás Receptář ukládá, k čemu je potřebuje, kdo je vidí a jak dlouho je držíme. Údaje neprodáváme,
          nepoužíváme je k reklamě a nesledujeme vás.
        </p>
      }
    >
      <Oddil id="spravce" nadpis="Kdo vaše údaje zpracovává">
        <p>
          Receptář provozuje Adam Beneš (provozovatel, dále též „my“), soukromá osoba, kontakt {mail}. S čímkoli ohledně vašich údajů pište tam.
        </p>
      </Oddil>

      <Oddil id="udaje" nadpis="Jaké údaje ukládáme">
        <ul>
          <li>
            <strong>Účet:</strong> jméno, které ostatní vidí, e-mail, heslo (pokud ho máte nastavené), u účtu založeného správcem
            uživatelské jméno a při přihlášení přes Google také identifikátor vašeho účtu Google. Účet z registrace nebo z Googlu e-mail
            mít musí, u účtu od správce je e-mail nepovinný. Heslo ukládáme jen jako otisk (hash), v čitelné podobě ho nezná nikdo,
            ani provozovatel. Přístupové tokeny Googlu neukládáme. U registrace (včetně registrace přes Google) si pamatujeme, kdy
            jste souhlasili s podmínkami.
          </li>
          <li>
            <strong>Co do Receptáře napíšete:</strong> recepty, jejich verze, lístečky s poznámkami, oblíbené recepty a záznamy o vaření
            (třeba že jste recept uvařila nebo přeskočila).
          </li>
          <li>
            <strong>Fotky:</strong> každou nahranou fotku převedeme do jednotného formátu a přitom z ní odstraníme skrytá data (EXIF),
            například polohu, kde byla vyfocena, nebo typ telefonu. Pokud nemáte vlastní profilovou fotku a ani jste ji dříve
            neodebrali, stáhneme při prvním přihlášení přes Google vaši profilovou fotku od Googlu a uložíme ji stejně jako vlastní fotku.
          </li>
          <li>
            <strong>Skupiny:</strong> ve kterých skupinách jste a s jakou rolí. U pozvánky poslané na e-mail si pamatujeme adresu
            pozvaného, dokud pozvánka existuje.
          </li>
          <li>
            <strong>Přihlášení:</strong> u každého přihlášeného zařízení IP adresu a typ prohlížeče nebo aplikace a čas přihlášení. Slouží
            k bezpečnosti a k tomu, abyste zůstali přihlášeni.
          </li>
          <li>
            <strong>Provozní záznamy serveru:</strong> technické záznamy o chybách a bezpečnostních událostech (například opakované
            neúspěšné přihlášení). Hesla, tokeny ani celé e-mailové adresy do nich nezapisujeme.
          </li>
        </ul>
      </Oddil>

      <Oddil id="proc" nadpis="Proč údaje zpracováváme">
        <ul>
          <li>
            Abychom vám mohli Receptář poskytovat: vést účet, ukládat recepty a ukazovat je těm, komu je zpřístupníte. Právním důvodem je
            plnění smlouvy, tedy těchto <Link href="/podminky">podmínek používání</Link> (čl. 6 odst. 1 písm. b) GDPR).
          </li>
          <li>
            Abychom Receptář chránili před zneužitím a uměli obnovit data po poruše: údaje o přihlášení, limity pokusů, provozní záznamy
            a zálohy. Právním důvodem je náš oprávněný zájem na bezpečném provozu (čl. 6 odst. 1 písm. f) GDPR).
          </li>
        </ul>
        <p>Údaje nepoužíváme k reklamě, profilování ani automatickému rozhodování a nikomu je neprodáváme.</p>
      </Oddil>

      <Oddil id="kdo-vidi" nadpis="Kdo co vidí">
        <ul>
          <li>
            <strong>Soukromý recept</strong> („Jen já“) vidíte vy a lidé, které k receptu přidáte jako editory.
          </li>
          <li>
            <strong>Recept ve skupině</strong> vidí všichni členové skupiny. Členové skupiny vidí i vaše jméno u receptů a v seznamu
            členů a u receptů skupiny i to, kdy jste je vařila.
          </li>
          <li>
            <strong>Sdílený odkaz</strong> otevře kdokoli, kdo ho má, i bez účtu. Uvidí recept a fotku, ale ne vaše jméno, lístečky ani
            záznamy o vaření. Odkaz můžete kdykoli zrušit.
          </li>
          <li>
            <strong>Správce aplikace</strong> (provozovatel) vidí seznam účtů a kvůli správě i obsah receptů včetně soukromých. Soukromé
            recepty se mu ukazují se štítkem „Soukromé“ a nevidí je v běžném přehledu, jen když recept otevře.
          </li>
        </ul>
      </Oddil>

      <Oddil id="kde" nadpis="Kde údaje jsou a kdo nám pomáhá">
        <p>
          Databáze, fotky i zálohy jsou na vlastním serveru provozovatele, ne u cloudové služby. Ke službám, které nám s provozem pomáhají,
          se dostane jen to nejnutnější:
        </p>
        <ul>
          <li>
            <strong>Cloudflare</strong> zajišťuje spojení mezi internetem a naším serverem (doménu a šifrované připojení). Přes jeho síť
            proto prochází veškerý provoz, včetně vaší IP adresy. Pokud zapneme ochranu proti robotům (Cloudflare Turnstile), ověří
            Cloudflare při registraci, při žádosti o nové heslo a po několika chybných přihlášeních, že formulář nevyplňuje robot.
            Zpracuje přitom technické údaje o vašem prohlížeči a výsledek nám jen potvrdí.
          </li>
          <li>
            <strong>Resend</strong> bude rozesílat e-maily (potvrzení adresy, obnovení hesla, pozvánky), až e-maily zapneme. Dostane jen
            adresu příjemce a text e-mailu. Dokud e-maily nejsou zapnuté, žádné neodcházejí.
          </li>
          <li>
            <strong>Google</strong> slouží pouze tehdy, když se přes Google dobrovolně přihlásíte nebo si ho připojíte k účtu. Po vašem
            potvrzení nám Google předá jen základní údaje profilu (<code>openid email profile</code>: jméno, e-mail, stav ověření adresy
            a odkaz na profilovou fotku). Tokeny Googlu neukládáme.
          </li>
        </ul>
        <p>Všechny uvedené služby mají sídlo v USA. Předání údajů se řídí jejich smlouvami o zpracování údajů.</p>
      </Oddil>

      <Oddil id="jak-dlouho" nadpis="Jak dlouho údaje držíme">
        <ul>
          <li>
            <strong>Účet a obsah</strong> do doby, než účet smažete. Odstraněný recept je 30 dní v Koši, pak se smaže natrvalo.
          </li>
          <li>
            <strong>Přihlášení na zařízení</strong> platí rok od posledního použití, po odhlášení se záznam smaže.
          </li>
          <li>
            <strong>Provozní záznamy serveru</strong> jen po dobu potřebnou k řešení poruch a zabezpečení, server je průběžně a automaticky přepisuje.
          </li>
          <li>
            <strong>Zálohy</strong> děláme každou noc a uchováváme je jen na našem serveru: 7 denních, 4 týdenní a 6 měsíčních. Starší
            zálohy se postupně mažou, takže smazaná data zmizí i ze záloh, zhruba do 6 měsíců. Ze zálohy data obnovujeme jen
            po poruše, nikdy proto, abychom vrátili něco, co jste smazali.
          </li>
        </ul>
      </Oddil>

      <Oddil id="smazani" nadpis="Co se stane, když účet smažete">
        <p>
          Účet smažete sami v sekci <Link href="/nastaveni/data">Soukromí a data</Link>. Natrvalo se smažou vaše soukromé recepty (i v Koši) a jejich fotky,
          propojení s Googlem, profilová fotka, oblíbené recepty, záznamy o vaření, členství ve skupinách a všechna přihlášení na všech zařízeních.
        </p>
        <p>
          Recepty, které jste dali do skupiny, zůstanou skupině, protože s nimi počítají i ostatní členové. Bude u nich dál uvedeno vaše
          jméno, ale ne váš účet, a starají se o ně správci skupiny. Pokud chcete, aby zmizely i ty, smažte je nebo je přepněte na „Jen já“
          ještě před smazáním účtu.
        </p>
      </Oddil>

      <Oddil id="prava" nadpis="Vaše práva">
        <ul>
          <li>
            <strong>Vědět, co o vás máme, a dostat kopii:</strong> v nastavení v části Soukromí a data tlačítko Stáhnout moje data. Dostanete soubor ZIP se všemi
            svými údaji ve strojově čitelné podobě (JSON) a s fotkami, můžete je tak přenést i jinam.
          </li>
          <li>
            <strong>Opravit údaje:</strong> jméno, profilovou fotku a heslo změníte v nastavení, recepty přímo u receptu. Pokud je zapnuté odesílání e-mailů, můžete si změnit i adresu. S dalšími žádostmi napište na {mail}.
          </li>
          <li>
            <strong>Výmaz:</strong> smazáním účtu, viz výše.
          </li>
          <li>
            <strong>Omezení zpracování a námitka</strong> proti zpracování z oprávněného zájmu: napište na {mail}.
          </li>
          <li>
            <strong>Stížnost</strong> u Úřadu pro ochranu osobních údajů (
            <a href="https://uoou.gov.cz" rel="noopener noreferrer">
              uoou.gov.cz
            </a>
            ). Budeme rádi, když se nejdřív ozvete nám.
          </li>
        </ul>
        <p>Na žádosti odpovíme nejpozději do jednoho měsíce.</p>
      </Oddil>

      <Oddil id="cookies" nadpis="Cookies a data v prohlížeči">
        <p>
          Používáme jen cookies nutné k přihlášení. Analytické ani reklamní cookies nepoužíváme, proto se vás na souhlas s cookies
          neptáme.
        </p>
        <p>
          V prohlížeči si Receptář pamatuje pár drobností jen pro vaše pohodlí, například odškrtnuté suroviny nebo běžící minutky. Zůstávají
          ve vašem zařízení a na server se neposílají.
        </p>
      </Oddil>

      <Oddil id="zmeny" nadpis="Změny těchto zásad">
        <p>
          Když zásady změníme, dáme vám vědět v aplikaci. Datum poslední změny je nahoře na stránce. Dotazy posílejte na {mail}.
        </p>
      </Oddil>
    </PravniStranka>
  );
}
