/**
 * Staročeská a babiččina kuchyně pro seed (scripts/seed-obedy.ts), doplněk k OBEDY.
 * Texty psané vlastními slovy (19. 12. 2026), ne převzaté z webů ani kuchařek.
 * Formát a tagy stejné jako v ./obedy.ts; minutes = celkový čas včetně kynutí
 * a pečení, bez namáčení přes noc.
 */
import type { SeedRecipe } from "./obedy";

export const STARE_CESKE: SeedRecipe[] = [
  // ───────────── hovězí, telecí ─────────────
  {
    title: "Hovězí dušené v mrkvi",
    description: "Měkké hovězí v nasládlé mrkvové omáčce, jak se vařilo ke knedlíku v týdnu.",
    servings: 4,
    minutes: 150,
    tags: ["obed", "klasika", "maso"],
    ingredients: `700 g hovězí plec
600 g mrkev
1 ks cibule
2 lžíce máslo
2 lžíce hladká mouka
1 lžička cukr
1 ks bobkový list
3 ks nové koření
sůl, pepř
petrželka
houskový knedlík`,
    instructions: `Maso nakrájej na plátky nebo větší kostky, osol a opepři.
Na másle orestuj nadrobno nakrájenou cibuli, přidej maso a zatáhni ho ze všech stran.
Zalij vodou, aby bylo maso skoro ponořené, přidej bobkový list a nové koření a duš pod pokličkou asi hodinu a půl.
Mrkev nastrouhej nahrubo nebo nakrájej na kolečka, přidej k masu a duš dalších 30 minut, až je všechno měkké.
Koření vylov, mouku rozmíchej v hrnku studené vody, vlij do omáčky a 10 minut provař.
Dochuť solí a cukrem, posyp petrželkou a podávej s knedlíkem.`,
  },
  {
    title: "Hovězí na houbách",
    description: "Dušené hovězí plátky v omáčce ze sušených hub a cibule.",
    servings: 4,
    minutes: 140,
    tags: ["obed", "klasika", "maso"],
    ingredients: `700 g hovězí kýta (4 plátky)
30 g sušené houby
2 ks cibule
2 lžíce sádlo
2 lžíce hladká mouka
1 lžička kmín
100 ml smetana ke šlehání
sůl, pepř
houskový knedlík nebo rýže`,
    instructions: `Houby namoč na 30 minut do vlažné vody, vodu si nech.
Plátky masa naklepej, osol, opepři a z jedné strany obal v mouce.
Opeč je na sádle z obou stran dohněda a vyndej.
Na výpeku orestuj cibuli nakrájenou na proužky, přidej houby i s vodou, kmín a vrať maso.
Podlij vodou a duš pod pokličkou asi hodinu a půl, až je maso měkké.
Zbytek mouky rozmíchej se smetanou, vlij do omáčky, 5 minut provař a dochuť. Podávej s knedlíkem nebo rýží.`,
  },
  {
    title: "Cibulová roštěná",
    description: "Hovězí roštěná dušená do měkka a zasypaná křupavou smaženou cibulkou.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "klasika", "maso"],
    ingredients: `4 plátky hovězí roštěná
4 ks cibule
3 lžíce hladká mouka
4 lžíce sádlo
1 lžička plnotučná hořčice
sůl, pepř
vařené brambory nebo hranolky`,
    instructions: `Roštěnou nařízni na okrajích, aby se nekroutila, lehce naklepej, osol a opepři.
Obal ji z jedné strany v mouce a opeč na sádle z obou stran.
Přidej jednu cibuli nakrájenou nadrobno, hořčici a podlij vodou.
Duš pod pokličkou asi hodinu a půl, podle potřeby podlévej, šťávu nakonec zahusti lžící mouky.
Zbylé cibule nakrájej na tenká kolečka, obal v mouce a usmaž na sádle dozlatova a dokřupava.
Maso přelij šťávou, navrch nasyp smaženou cibulku a podávej s bramborem.`,
  },
  {
    title: "Hovězí tokáň",
    description: "Hovězí nudličky dušené s cibulí, rajčatovým protlakem a trochou vína.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "klasika", "maso"],
    ingredients: `700 g hovězí kýta
2 ks cibule
50 g slanina
2 lžíce rajský protlak
100 ml bílé víno
1 lžíce hladká mouka
2 lžíce sádlo
1 lžička sladká paprika
sůl, pepř
rýže`,
    instructions: `Maso nakrájej na silnější nudličky.
Na sádle rozpusť slaninu na kostičky, přidej cibuli a orestuj dozlatova.
Přidej maso a nech ho zatáhnout, pak vmíchej papriku a protlak.
Zalij vínem a trochou vody, osol, opepři a duš pod pokličkou asi hodinu a půl.
Na konci zapraš moukou, podlij a 5 minut provař, aby šťáva zhoustla. Podávej s rýží.`,
  },
  {
    title: "Zadělávané telecí",
    description: "Telecí kousky v jemné světlé omáčce zjemněné žloutkem a citronem.",
    servings: 4,
    minutes: 90,
    tags: ["obed", "klasika", "maso"],
    ingredients: `700 g telecí plec
1 ks mrkev
1 ks petržel
1 ks cibule
50 g máslo
3 lžíce hladká mouka
100 ml smetana ke šlehání
1 ks žloutek
1/2 ks citron
1 špetka muškátový oříšek
sůl, bílý pepř
petrželka
rýže nebo brambory`,
    instructions: `Maso nakrájej na kostky a vař v osolené vodě se zeleninou a cibulí asi hodinu doměkka.
Maso vyndej, vývar přeceď a nech si ho asi 700 ml.
Na másle udělej světlou jíšku, zalij vývarem a rozšlehej dohladka, vař 10 minut.
Smetanu rozmíchej se žloutkem, vlij do odstavené omáčky a už nevař.
Dochuť citronovou šťávou, muškátem, solí a pepřem, vrať maso a posyp petrželkou. Podávej s rýží nebo bramborem.`,
  },

  // ───────────── vepřové ─────────────
  {
    title: "Moravský vrabec",
    description: "Kostky vepřového s česnekem a kmínem pečené v pekáči, k tomu zelí a knedlík.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "klasika", "maso"],
    ingredients: `800 g vepřová plec nebo bůček
2 ks cibule
5 stroužky česnek
1 lžíce kmín
2 lžíce sádlo
sůl
dušené zelí
houskový nebo bramborový knedlík`,
    instructions: `Maso nakrájej na kostky velké asi jako vlašský ořech.
Osol, posyp kmínem, přidej prolisovaný česnek a promíchej.
Do pekáče dej sádlo a cibuli na měsíčky, navrch rozlož maso a podlij sklenkou vody.
Peč přikryté na 180 °C asi hodinu, pak odkryj a dopékej 30 minut, až jsou kostky opečené. Občas promíchej.
Podávej s dušeným zelím, knedlíkem a výpekem.`,
  },
  {
    title: "Vepřová plíčka na smetaně",
    description: "Staročeská omáčka z vařených plíček a srdce s octem a smetanou, k ní houskový knedlík.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "klasika", "maso"],
    ingredients: `600 g vepřové plíce
200 g vepřové srdce
1 ks mrkev
1 ks petržel
1 ks cibule
5 ks nové koření
2 ks bobkový list
50 g máslo
3 lžíce hladká mouka
200 ml smetana ke šlehání
2 lžíce ocet
1 lžička cukr
1/2 ks citron (kůra)
sůl, pepř
houskový knedlík`,
    instructions: `Plíce a srdce opláchni a vař v osolené vodě se zeleninou, cibulí a kořením asi hodinu a čtvrt doměkka.
Maso vyndej, nech trochu zchladnout a nakrájej na tenké nudličky. Vývar přeceď.
Na másle udělej světlou jíšku a zalij ji asi 800 ml vývaru, rozšlehej a vař 15 minut.
Přidej maso, nastrouhanou citronovou kůru a provař.
Vlij smetanu a dochuť octem, cukrem, solí a pepřem, má být příjemně nakyslá.
Podávej s houskovým knedlíkem.`,
  },
  {
    title: "Přírodní vepřový řízek",
    description: "Naklepaný plátek opečený na másle a podlitý šťávou, bez obalu.",
    servings: 4,
    minutes: 30,
    tags: ["obed", "klasika", "maso", "rychle"],
    ingredients: `4 plátky vepřová kýta nebo krkovice
2 lžíce hladká mouka
40 g máslo
1 lžíce olej
1 lžička kmín
sůl, pepř
vařené brambory`,
    instructions: `Brambory oloupej a dej vařit do osolené vody s kmínem.
Plátky masa naklepej, na okrajích nařízni, osol a opepři a z jedné strany obal v mouce.
Na oleji s polovinou másla je opeč z každé strany asi 3 minuty dozlatova.
Podlij malým hrnkem vody, přikryj a duš 10 minut.
Přidej zbytek másla, nech šťávu chvíli probublat a přelij jí řízky. Podávej s bramborem.`,
  },
  {
    title: "Vepřové v kmínu",
    description: "Vepřové plátky dušené s kmínem a cibulí do tmavé šťávy, k rýži nebo bramboru.",
    servings: 4,
    minutes: 75,
    tags: ["obed", "klasika", "maso"],
    ingredients: `700 g vepřová plec
2 ks cibule
2 lžíce sádlo
1 lžíce kmín
1 lžíce hladká mouka
sůl, pepř
rýže nebo vařené brambory`,
    instructions: `Maso nakrájej na plátky, lehce naklepej, osol a opepři.
Na sádle ho opeč z obou stran a vyndej.
Na výpeku orestuj cibuli dohněda, přidej kmín a vrať maso.
Podlij vodou a duš pod pokličkou asi 50 minut doměkka.
Šťávu zapraš moukou, podlij, 5 minut provař a dochuť solí. Podávej s rýží nebo bramborem.`,
  },
  {
    title: "Ovar s křenem",
    description: "Vařené vepřové z hlavy a podbradku, čerstvý křen a chleba. Zabijačková klasika.",
    servings: 4,
    minutes: 150,
    tags: ["obed", "klasika", "maso"],
    ingredients: `1 kg vepřové líčko, podbradek nebo hlava
1 ks cibule
1 ks mrkev
1 lžíce kmín
5 ks nové koření
2 ks bobkový list
1 kus křen
sůl
chleba, kyselé okurky`,
    instructions: `Maso opláchni a dej do hrnce se studenou vodou, aby bylo ponořené.
Přidej cibuli, mrkev, kmín, nové koření, bobkový list a lžíci soli.
Přiveď k varu, sbírej pěnu a pak táhni na mírném ohni asi 2 hodiny, až je maso úplně měkké.
Křen oloupej a nastrouhej najemno, případně ho pokap octem a oslaď lžičkou cukru.
Horké maso nakrájej na plátky, osol a podávej s křenem, chlebem a okurkou. Vývar se hodí na polévku.`,
  },
  {
    title: "Pečené vepřové koleno",
    description: "Koleno nejdřív povařené, pak pečené dokřupava, s hořčicí a křenem.",
    servings: 2,
    minutes: 210,
    tags: ["obed", "klasika", "maso", "nedele"],
    ingredients: `1 ks vepřové koleno (asi 1,5 kg)
1 ks cibule
5 stroužky česnek
1 lžíce kmín
5 ks nové koření
250 ml světlé pivo
sůl, pepř
hořčice, křen, chleba`,
    instructions: `Koleno vař v osolené vodě s cibulí a novým kořením asi hodinu a půl.
Vyndej ho, kůži nařízni do mřížky a potři solí, pepřem, kmínem a prolisovaným česnekem.
Polož ho do pekáče, podlij pivem a trochou vývaru.
Peč na 180 °C asi hodinu, často přelévej výpekem.
Nakonec zvyš teplotu na 220 °C a peč 15 minut, až je kůže křupavá. Podávej s hořčicí, křenem a chlebem.`,
  },
  {
    title: "Opékané jitrnice se zelím a bramborem",
    description: "Jitrnice z řeznictví upečené dozlatova, kysané zelí a vařené brambory.",
    servings: 4,
    minutes: 50,
    tags: ["obed", "klasika", "maso"],
    ingredients: `4 ks jitrnice
1 lžíce sádlo
600 g kysané zelí
1 ks cibule
1 lžička kmín
1 lžíce cukr
1 lžíce hladká mouka
800 g brambory
sůl`,
    instructions: `Brambory oloupej a uvař v osolené vodě.
Na sádle zpěň cibuli, přidej zelí, kmín a trochu vody a duš 25 minut. Zahusti moukou rozmíchanou ve vodě a dochuť cukrem a solí.
Jitrnice propíchej párátkem, aby nepraskly, polož je do pekáčku vymazaného sádlem a podlij lžící vody.
Peč na 180 °C asi 25 minut, až mají křupavé střívko.
Podávej s bramborem a zelím.`,
  },
  {
    title: "Vepřový mozeček s vejci",
    description: "Staročeská rychlovka: mozeček s cibulkou a vejci, k tomu chleba nebo brambory.",
    servings: 4,
    minutes: 20,
    tags: ["obed", "klasika", "maso", "rychle"],
    ingredients: `400 g vepřový mozeček
1 ks cibule
2 lžíce máslo
4 ks vejce
sůl, pepř
pažitka
chleba nebo vařené brambory`,
    instructions: `Mozeček opláchni ve studené vodě a odstraň blány a krvavé žilky.
Na másle zpěň nadrobno nakrájenou cibuli.
Přidej mozeček, rozmělni ho vařečkou a opékej asi 5 minut.
Vlij rozšlehaná vejce a míchej, dokud nezatuhnou.
Osol, opepři, posyp pažitkou a podávej s chlebem nebo bramborem.`,
  },
  {
    title: "Plněné zelné listy",
    description: "Listy bílého zelí plněné masem s rýží, dušené v rajčatové omáčce.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "klasika", "maso"],
    ingredients: `1 ks bílé zelí (hlávka)
500 g mleté vepřové maso
100 g rýže
1 ks vejce
1 ks cibule
1 lžička majoránka
2 lžíce sádlo
2 lžíce rajský protlak
1 lžíce sladká paprika
200 ml zakysaná smetana
1 lžíce hladká mouka
sůl, pepř
vařené brambory`,
    instructions: `Zelí zbav košťálu a celou hlávku vař v osolené vodě, postupně z ní snímej změklé listy. Potřebuješ jich asi 12.
Rýži uvař do poloviny a smíchej s masem, vejcem, nadrobno nakrájenou cibulí, majoránkou, solí a pepřem.
Z listů vyřízni tvrdé žebro, na každý dej lžíci náplně a zabal jako balíček.
Zbylé zelí nakrouhej a rozlož na dno hrnce se sádlem, navrch naskládej závitky.
Protlak a papriku rozmíchej v 500 ml vody, zalij závitky a duš pod pokličkou asi hodinu.
Smetanu rozmíchej s moukou, vlij do šťávy, 5 minut provař a podávej s bramborem.`,
  },
  {
    title: "Katův šleh",
    description: "Pikantní vepřové nudličky se zeleninou a feferonkou, rychle orestované.",
    servings: 4,
    minutes: 40,
    tags: ["obed", "maso"],
    ingredients: `600 g vepřová kýta
1 ks cibule
2 ks paprika
2 ks mrkev
1 ks feferonka
3 stroužky česnek
2 lžíce rajský protlak
2 lžíce olej
1 lžička sladká paprika
1 lžíce hladká mouka
sůl, pepř
rýže nebo hranolky`,
    instructions: `Maso nakrájej na nudličky, zeleninu na proužky a feferonku nadrobno.
Na rozpáleném oleji rychle opeč maso a vyndej.
Na stejném tuku orestuj cibuli, mrkev a papriky asi 5 minut.
Vrať maso, přidej feferonku, česnek, protlak a mletou papriku a zalij malým hrnkem vody.
Duš asi 15 minut, zapraš moukou, provař a dochuť solí a pepřem. Podávej s rýží nebo hranolky.`,
  },
  {
    title: "Dušená kapusta s uzeným a bramborem",
    description: "Kapusta na jíšce s česnekem, plátky uzeného a vařené brambory.",
    servings: 4,
    minutes: 50,
    tags: ["obed", "klasika", "maso"],
    ingredients: `1 ks kapusta
400 g uzené maso
1 ks cibule
2 lžíce sádlo
2 lžíce hladká mouka
300 ml mléko
3 stroužky česnek
1 špetka muškátový oříšek
sůl, pepř
800 g brambory`,
    instructions: `Uzené vař asi 30 minut ve vodě, vývar si nech. Brambory uvař zvlášť v osolené vodě.
Kapustu zbav košťálu, nakrájej na nudličky a 5 minut povař v osolené vodě, pak sceď.
Na sádle zpěň cibuli, přidej mouku a udělej světlou jíšku.
Zalij mlékem a trochou vývaru z uzeného, rozšlehej a přidej kapustu.
Duš 10 minut, dochuť česnekem, muškátem, solí a pepřem.
Podávej s plátky uzeného a bramborem.`,
  },
  {
    title: "Bramborové knedlíky plněné uzeným",
    description: "Knedlíky z vařených brambor s uzeným masem uvnitř, k tomu zelí a cibulka.",
    servings: 4,
    minutes: 80,
    tags: ["obed", "klasika", "maso"],
    ingredients: `1 kg brambory
1 ks vejce
250 g hrubá mouka
50 g krupice
400 g uzené maso
2 ks cibule
2 lžíce sádlo
sůl, pepř
dušené kysané zelí`,
    instructions: `Brambory uvař ve slupce, oloupej, vychladlé nastrouhej najemno.
Uzené nakrájej na kostičky a orestuj s jednou nadrobno nakrájenou cibulí, opepři.
K bramborům přidej vejce, sůl, krupici a mouku a rychle vypracuj těsto, které se nelepí.
Z těsta udělej váleček, krájej kolečka, na každé dej lžíci uzeného a vytvaruj kulatý knedlík.
Vař v osolené vodě asi 8 minut od vyplavání.
Druhou cibuli osmaž na sádle a přelij jí knedlíky. Podávej se zelím.`,
  },
  {
    title: "Halušky s brynzou",
    description: "Slovenská klasika, kterou zná každá česká kuchyně: halušky, brynza a slanina.",
    servings: 4,
    minutes: 40,
    tags: ["obed", "klasika", "maso"],
    ingredients: `800 g brambory
250 g hladká mouka
1 ks vejce
250 g brynza
150 g slanina
1 lžička sůl
pažitka`,
    instructions: `Syrové brambory oloupej a nastrouhej najemno.
Přidej vejce, sůl a tolik mouky, aby vzniklo hustší lepivé těsto.
Těsto protlač přes haluškovač nebo z prkénka nožem odkrajuj malé kousky do vroucí osolené vody.
Vař asi 3 minuty od vyplavání, sceď a krátce propláchni horkou vodou.
Na pánvi vyškvař slaninu na kostičky.
Halušky smíchej s brynzou, přelij slaninou i se škvarky a posyp pažitkou.`,
  },

  // ───────────── drůbež, zvěřina ─────────────
  {
    title: "Kuřecí rizoto s hráškem",
    description: "Česká verze rizota z jídelen i domova: kuře, rýže, hrášek a strouhaný sýr.",
    servings: 4,
    minutes: 45,
    tags: ["obed", "klasika", "maso"],
    ingredients: `500 g kuřecí prsa nebo stehna bez kosti
300 g rýže
1 ks cibule
1 ks mrkev
150 g mražený hrášek
2 lžíce máslo
750 ml kuřecí vývar nebo voda
sůl, pepř
100 g strouhaný eidam`,
    instructions: `Maso nakrájej na kostičky, osol a opepři.
Na másle zpěň cibuli, přidej maso a mrkev na kostičky a opékej 5 minut.
Přisyp propláchnutou rýži a chvíli ji orestuj.
Zalij horkým vývarem, osol, přikryj a duš na mírném ohni asi 20 minut.
Posledních 5 minut přimíchej hrášek.
Rizoto nalož do misky, vyklop na talíř a posyp sýrem. Podávej s okurkou.`,
  },
  {
    title: "Pečený králík na smetaně",
    description: "Králík prošpikovaný slaninou, pečený se zeleninou a podlitý smetanou.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "klasika", "maso", "nedele"],
    ingredients: `1 ks králík (asi 1,5 kg)
100 g slanina
1 ks mrkev
1 ks petržel
1 ks cibule
50 g máslo
200 ml smetana ke šlehání
2 lžíce hladká mouka
5 ks celý pepř
2 ks bobkový list
sůl
houskový knedlík`,
    instructions: `Králíka rozporcuj, osol a prošpikuj proužky slaniny.
Zeleninu a cibuli nakrájej na kolečka a rozlož do pekáče s máslem, přidej koření.
Na zeleninu polož maso, podlij vodou a peč přikryté na 180 °C asi hodinu a čtvrt, občas přelij.
Maso vyndej, koření vylov a zeleninu s výpekem rozmixuj.
Smetanu rozmíchej s moukou, vlij do omáčky a 5 minut provař. Dochuť solí.
Vrať maso do omáčky a podávej s knedlíkem.`,
  },
  {
    title: "Pečená husa se zelím",
    description: "Svatomartinská husa s kmínem, bílé dušené zelí a bramborové knedlíky.",
    servings: 6,
    minutes: 240,
    tags: ["obed", "klasika", "maso", "nedele"],
    ingredients: `1 ks husa (asi 4 kg)
1 lžíce kmín
2 ks jablko
1 ks cibule
800 g kysané zelí
1 lžička kmín do zelí
1 lžíce cukr
1 lžíce hladká mouka
sůl
bramborový knedlík`,
    instructions: `Husu osol zevnitř i zvenku, posyp kmínem a do břicha dej jablka na čtvrtky.
Kůži na prsou propíchej vidličkou, aby z ní vytekl tuk.
Polož ji prsy dolů do pekáče, podlij vodou a peč přikrytou na 160 °C asi 2 a půl hodiny.
Obrať, odkryj a peč ještě hodinu na 180 °C, často přelévej a přebytečný tuk slévej do misky.
Na trošce husího sádla zpěň cibuli, přidej zelí, kmín a vodu a duš 30 minut. Zahusti moukou a dochuť cukrem a solí.
Husu porcuj a podávej se zelím, knedlíkem a výpekem.`,
  },
  {
    title: "Srnčí na smetaně",
    description: "Srnčí kýta s kořenovou zeleninou ve smetanové omáčce s brusinkami.",
    servings: 6,
    minutes: 180,
    tags: ["obed", "klasika", "maso", "nedele"],
    ingredients: `1 kg srnčí kýta
100 g slanina
2 ks mrkev
1 ks petržel
1/4 ks celer
2 ks cibule
50 g máslo
10 ks jalovec
5 ks nové koření
2 ks bobkový list
250 ml smetana ke šlehání
2 lžíce hladká mouka
2 lžíce ocet
1 lžíce cukr
sůl, pepř
houskový knedlík, brusinky`,
    instructions: `Maso zbav blan, prošpikuj slaninou, osol, opepři a potři rozdrceným jalovcem.
Zeleninu a cibuli nakrájej a orestuj na másle, přidej zbylé koření.
Maso opeč ze všech stran, polož na zeleninu do pekáče a podlij vodou.
Peč přikryté na 160 °C asi 2 hodiny, občas obrať a podlij.
Maso vyndej, koření vylov a zeleninu s výpekem rozmixuj.
Smetanu rozmíchej s moukou, vlij do omáčky a 10 minut provař. Dochuť octem, cukrem a solí.
Podávej na plátky s omáčkou, knedlíkem a brusinkami.`,
  },
  {
    title: "Kančí na šípkové omáčce",
    description: "Kančí kýta v sladkokyselé omáčce ze šípkové marmelády s jalovcem.",
    servings: 6,
    minutes: 180,
    tags: ["obed", "klasika", "maso", "nedele"],
    ingredients: `1 kg kančí kýta nebo plec
1 ks mrkev
1 ks petržel
2 ks cibule
2 lžíce sádlo
10 ks jalovec
5 ks nové koření
1 ks bobkový list
150 g šípková marmeláda
200 ml smetana ke šlehání
2 lžíce hladká mouka
1 lžíce ocet
sůl, pepř
houskový knedlík`,
    instructions: `Maso osol, opepři a potři rozdrceným jalovcem.
Na sádle orestuj nakrájenou zeleninu a cibuli, přidej koření a maso ze všech stran opeč.
Podlij vodou a duš přikryté v troubě na 160 °C asi 2 hodiny, až je maso měkké.
Maso vyndej, koření vylov a zeleninu s výpekem rozmixuj.
Vmíchej šípkovou marmeládu, smetanu rozmíchanou s moukou a 10 minut provař.
Dochuť octem a solí, omáčka má být sladkokyselá. Podávej s knedlíkem.`,
  },
  {
    title: "Bažant na slanině",
    description: "Pečený bažant obalený slaninou, s jalovcem a zelím. Myslivecká neděle.",
    servings: 4,
    minutes: 100,
    tags: ["obed", "klasika", "maso", "nedele"],
    ingredients: `2 ks bažant
200 g slanina (tenké plátky)
50 g máslo
8 ks jalovec
1 ks cibule
sůl, pepř
dušené červené zelí
houskový knedlík`,
    instructions: `Bažanty osol a opepři zevnitř i zvenku, do břicha dej po kousku másla a pár kuliček jalovce.
Prsa a stehna obal plátky slaniny a převaž nití.
Polož je do pekáče na cibuli, podlij vodou a peč přikryté na 180 °C asi 50 minut.
Odkryj, slaninu sundej a dopékej 15 minut, aby kůže zezlátla. Přelévej výpekem.
Bažanty rozpůl a podávej se slaninou, červeným zelím, knedlíkem a šťávou.`,
  },

  // ───────────── ryby ─────────────
  {
    title: "Kapr na černo",
    description: "Staročeský vánoční kapr v tmavé omáčce s perníkem, pivem, švestkami a ořechy.",
    servings: 4,
    minutes: 90,
    tags: ["obed", "klasika", "ryba"],
    ingredients: `4 ks porce kapra
1 ks mrkev
1 ks petržel
1/4 ks celer
1 ks cibule
250 ml tmavé pivo
80 g perník
100 g sušené švestky
50 g vlašské ořechy
50 g rozinky
1 lžíce povidla
5 ks nové koření
1 ks bobkový list
2 lžíce ocet
1 lžíce cukr
50 g máslo
sůl
houskový knedlík`,
    instructions: `Zeleninu a cibuli nakrájej a orestuj na másle, přidej koření, zalij pivem a 500 ml vody a vař 20 minut.
Přidej nastrouhaný perník a vař, až se rozvaří a omáčka zhoustne. Pak ji propasíruj.
Do omáčky přidej švestky, rozinky, nasekané ořechy a povidla a 10 minut povař.
Dochuť octem, cukrem a solí, má být tmavá a sladkokyselá.
Porce kapra osol a vlož do omáčky, duš na mírném ohni asi 20 minut.
Podávej s knedlíkem a omáčkou.`,
  },

  // ───────────── polévky ─────────────
  {
    title: "Dršťková polévka",
    description: "Hustá papriková polévka z hovězích dršťek s majoránkou a česnekem.",
    servings: 6,
    minutes: 120,
    tags: ["polevka", "klasika", "maso"],
    ingredients: `600 g hovězí dršťky (předvařené)
2 ks cibule
3 lžíce sádlo
3 lžíce hladká mouka
2 lžíce sladká paprika
1 lžička pálivá paprika
1 lžička kmín
4 stroužky česnek
1 lžíce majoránka
sůl, pepř
chleba`,
    instructions: `Dršťky propláchni, zalij 2 litry vody a vař s kmínem asi hodinu, až jsou měkké. Vodu si nech.
Vychladlé dršťky nakrájej na tenké nudličky.
Na sádle orestuj nadrobno nakrájenou cibuli dozlatova, přidej mouku a udělej tmavší jíšku.
Odstav, vmíchej obě papriky a hned zalij vodou z dršťek, rozšlehej dohladka.
Přidej dršťky a vař 20 minut.
Na konci vmíchej česnek a majoránku, dochuť solí a pepřem. Podávej s chlebem.`,
  },
  {
    title: "Kmínová polévka s vejcem",
    description: "Chudá, ale poctivá polévka z jíšky a kmínu, do které se zavaří vejce.",
    servings: 4,
    minutes: 20,
    tags: ["polevka", "klasika", "bezmasa", "rychle"],
    ingredients: `2 lžíce máslo
3 lžíce hladká mouka
1 lžíce kmín
1,2 l voda
2 ks vejce
sůl
4 plátky chleba
petrželka`,
    instructions: `Na másle krátce osmaž kmín, přidej mouku a udělej světle hnědou jíšku.
Zalij studenou vodou, rozšlehej, aby nebyly hrudky, osol a vař 10 minut.
Polévku přeceď, chceš-li ji bez kmínu.
Vejce rozšlehej a za stálého míchání ho tenkým proudem vlij do vroucí polévky.
Posyp petrželkou a podávej s opečenými kostičkami chleba.`,
  },
  {
    title: "Frankfurtská polévka",
    description: "Paprikový základ, brambory a kolečka párků. Hotová za chvíli.",
    servings: 4,
    minutes: 25,
    tags: ["polevka", "klasika", "maso", "rychle"],
    ingredients: `4 ks párek
2 ks brambory
1 ks cibule
2 lžíce máslo
2 lžíce hladká mouka
1 lžíce sladká paprika
1 lžička kmín
100 ml smetana ke šlehání
sůl, pepř`,
    instructions: `Na másle zpěň nadrobno nakrájenou cibuli, přidej mouku a udělej světlou jíšku.
Odstav, vmíchej papriku a zalij 1,2 litru vody, rozšlehej.
Přidej brambory na kostičky a kmín, osol a vař 15 minut.
Přidej párky na kolečka a 3 minuty povař.
Vmíchej smetanu a dochuť solí a pepřem.`,
  },
  {
    title: "Rajská polévka s rýží",
    description: "Sladkokyselá polévka z rajčat se skořicí, s rýží.",
    servings: 4,
    minutes: 35,
    tags: ["polevka", "klasika", "bezmasa"],
    ingredients: `1 plechovka loupaná rajčata
3 lžíce rajský protlak
1 ks cibule
2 lžíce máslo
2 lžíce hladká mouka
1 l vývar nebo voda
2 lžíce cukr
1 špetka skořice
60 g rýže
sůl`,
    instructions: `Rýži uvař zvlášť v osolené vodě.
Na másle zpěň cibuli, přidej mouku a udělej světlou jíšku.
Přidej rajčata a protlak, zalij vývarem a rozšlehej.
Vař 15 minut a rozmixuj dohladka.
Dochuť cukrem, solí a špetkou skořice. Do talířů dej rýži a zalij polévkou.`,
  },
  {
    title: "Krupicová polévka s vejcem",
    description: "Jemná polévka z krupice zavařené do vývaru, babiččino jídlo pro nemocné.",
    servings: 4,
    minutes: 20,
    tags: ["polevka", "klasika", "bezmasa", "rychle"],
    ingredients: `1,2 l zeleninový vývar
4 lžíce dětská krupice
1 ks mrkev
1 lžíce máslo
1 ks vejce
1 špetka muškátový oříšek
sůl
petrželka`,
    instructions: `Mrkev nastrouhej a krátce ji poduš na másle.
Zalij vývarem a přiveď k varu.
Za stálého míchání sypej krupici, aby se nesrazila do hrudek, a vař 8 minut.
Vlij rozšlehané vejce a nech ho zatáhnout.
Dochuť solí a muškátem a posyp petrželkou.`,
  },
  {
    title: "Kroupová polévka s houbami",
    description: "Kroupy, sušené houby a kořenová zelenina, zahuštěné vlastním škrobem.",
    servings: 6,
    minutes: 60,
    tags: ["polevka", "klasika", "bezmasa"],
    ingredients: `100 g kroupy
20 g sušené houby
2 ks mrkev
1 ks petržel
1 ks brambory
1 ks cibule
2 lžíce máslo
2 stroužky česnek
1 lžička majoránka
sůl, pepř
petrželka`,
    instructions: `Houby namoč na 30 minut do vlažné vody.
Kroupy propláchni a vař v 1,5 litru osolené vody asi 30 minut.
Na másle zpěň cibuli, přidej zeleninu na kostičky a krátce poduš.
Přidej zeleninu, brambor na kostičky a houby i s vodou ke kroupám a vař dalších 20 minut.
Dochuť česnekem, majoránkou, solí a pepřem a posyp petrželkou.`,
  },
  {
    title: "Pivní polévka",
    description: "Stará hospodská polévka z piva, mléka a žloutků, sladká i slaná zároveň.",
    servings: 4,
    minutes: 20,
    tags: ["polevka", "klasika", "bezmasa", "rychle"],
    ingredients: `500 ml světlé pivo
500 ml mléko
2 lžíce máslo
2 lžíce hladká mouka
2 ks žloutek
1 lžička cukr
1 lžička kmín
sůl
4 plátky chleba`,
    instructions: `Na másle osmaž kmín, přidej mouku a udělej světlou jíšku.
Zalij pivem, rozšlehej a 5 minut povař, aby vyprchala hořkost.
Přilij mléko a znovu přiveď k varu.
Odstav, vmíchej žloutky rozšlehané s trochou polévky, už nevař.
Dochuť solí a cukrem a podávej s opečeným chlebem.`,
  },
  {
    title: "Slepičí polévka s játrovými knedlíčky",
    description: "Vývar ze slepice se zeleninou a malými knedlíčky z kuřecích jater.",
    servings: 6,
    minutes: 180,
    tags: ["polevka", "klasika", "maso"],
    ingredients: `1 ks slepice nebo polévkové kuře
2 ks mrkev
1 ks petržel
1/4 ks celer
1 ks cibule
5 ks celý pepř
150 g kuřecí játra
1 ks vejce
60 g strouhanka
1 stroužek česnek
1 špetka majoránka
sůl
petrželka`,
    instructions: `Slepici zalij 3 litry studené vody, přiveď k varu a sbírej pěnu.
Přidej opečenou rozpůlenou cibuli a pepř a táhni na mírném ohni asi 2 a půl hodiny.
Poslední půlhodinu přidej zeleninu, pak vývar přeceď a osol. Maso ober a vrať do polévky se zeleninou na kolečka.
Játra umel nebo najemno nasekej a smíchej s vejcem, česnekem, majoránkou, solí a strouhankou na hustou hmotu.
Lžičkou ji vykrajuj do vroucího vývaru a vař knedlíčky asi 5 minut.
Posyp petrželkou a podávej.`,
  },
  {
    title: "Hrachová polévka s osmaženým chlebem",
    description: "Hustá polévka ze žlutého hrachu s uzeným a kostičkami osmaženého chleba.",
    servings: 6,
    minutes: 90,
    tags: ["polevka", "klasika", "maso"],
    ingredients: `250 g loupaný žlutý hrách
150 g uzené maso
1 ks mrkev
1 ks cibule
2 lžíce sádlo
1 lžíce hladká mouka
2 stroužky česnek
1 lžička majoránka
4 plátky chleba
sůl, pepř`,
    instructions: `Hrách přes noc namoč, pak ho sceď.
Zalij ho 1,5 litrem vody, přidej uzené a vař asi hodinu, až se rozvaří.
Na sádle zpěň cibuli, přidej mouku a udělej jíšku, rozmíchej ji v polévce a přidej mrkev na kostičky.
Vař 15 minut, uzené vyndej, nakrájej a vrať.
Dochuť česnekem, majoránkou, solí a pepřem.
Chleba nakrájej na kostky, osmaž dokřupava a dávej ho do talířů.`,
  },
  {
    title: "Drožďová polévka",
    description: "Levná polévka z droždí orestovaného na cibulce, s vejcem a pažitkou.",
    servings: 4,
    minutes: 20,
    tags: ["polevka", "klasika", "bezmasa", "rychle"],
    ingredients: `40 g droždí
1 ks cibule
2 lžíce máslo
1 ks mrkev
1 ks brambory
1,2 l voda
1 ks vejce
1 lžička kmín
sůl, pepř
pažitka`,
    instructions: `Na másle zpěň nadrobno nakrájenou cibuli.
Přidej rozdrobené droždí a za stálého míchání ho opékej, až zhnědne a přestane pěnit.
Zalij vodou, přidej kmín, nastrouhanou mrkev a brambor na drobné kostičky a vař 12 minut.
Vlij rozšlehané vejce a nech ho zatáhnout.
Dochuť solí a pepřem a posyp pažitkou.`,
  },
  {
    title: "Květáková polévka",
    description: "Polévka z květáku zjemněná smetanou a žloutkem, s muškátem.",
    servings: 4,
    minutes: 35,
    tags: ["polevka", "klasika", "bezmasa"],
    ingredients: `1 ks květák
1 ks brambory
2 lžíce máslo
2 lžíce hladká mouka
1,2 l voda nebo zeleninový vývar
100 ml smetana ke šlehání
1 ks žloutek
1 špetka muškátový oříšek
sůl, pepř
petrželka`,
    instructions: `Květák rozeber na malé růžičky, brambor nakrájej na kostičky.
Na másle udělej světlou jíšku, zalij vodou a rozšlehej dohladka.
Přidej květák a brambor, osol a vař asi 15 minut, aby květák nebyl rozvařený.
Smetanu rozmíchej se žloutkem a vlij do odstavené polévky.
Dochuť muškátem a pepřem a posyp petrželkou.`,
  },
  {
    title: "Chlebová polévka",
    description: "Polévka ze starého chleba, cibule a česneku. Z toho, co zbylo ve spíži.",
    servings: 4,
    minutes: 30,
    tags: ["polevka", "klasika", "bezmasa", "rychle"],
    ingredients: `250 g starší žitný chléb
1 ks cibule
2 lžíce sádlo
1 lžička kmín
1,2 l voda nebo vývar
3 stroužky česnek
1 lžička majoránka
2 ks vejce
sůl, pepř`,
    instructions: `Chléb nakrájej na kostky.
Na sádle orestuj cibuli, přidej kmín a polovinu chleba a chvíli opékej.
Zalij vodou, osol a vař 15 minut, až se chléb rozvaří. Polévku rozšlehej metlou.
Vlij rozšlehaná vejce a nech je zatáhnout.
Dochuť česnekem, majoránkou a pepřem. Zbylý chléb opeč nasucho a dej navrch.`,
  },
  {
    title: "Vánoční rybí polévka",
    description: "Polévka z kapří hlavy a mlíčí s kořenovou zeleninou, na Štědrý den.",
    servings: 6,
    minutes: 90,
    tags: ["polevka", "klasika", "ryba"],
    ingredients: `1 ks kapří hlava
200 g kapří mlíčí nebo jikry
2 ks mrkev
1 ks petržel
1/4 ks celer
1 ks cibule
5 ks celý pepř
3 ks nové koření
1 ks bobkový list
2 lžíce máslo
2 lžíce hladká mouka
1 špetka tymián
sůl
petrželka, osmažené kostičky chleba`,
    instructions: `Kapří hlavu zbav žaber, zalij 2 litry studené vody, přidej koření a cibuli a vař na mírném ohni 40 minut.
Vývar přeceď, z hlavy obeber maso.
Na másle udělej světlou jíšku, zalij ji vývarem a rozšlehej.
Přidej zeleninu nakrájenou na nudličky a vař 15 minut.
Přidej mlíčí a obrané maso a vař ještě 5 minut.
Dochuť solí a tymiánem a podávej s petrželkou a osmaženým chlebem.`,
  },
  {
    title: "Játrová polévka s rýží",
    description: "Vývar s nastrouhanými hovězími játry a rýží, polévka z babiččiny kuchařky.",
    servings: 4,
    minutes: 40,
    tags: ["polevka", "klasika", "maso"],
    ingredients: `200 g hovězí játra
1 ks mrkev
1 ks petržel
1 ks cibule
2 lžíce máslo
1,2 l vývar
60 g rýže
1 stroužek česnek
1 lžička majoránka
sůl, pepř
petrželka`,
    instructions: `Rýži propláchni a uvař zvlášť.
Na másle zpěň cibuli, přidej nastrouhanou mrkev a petržel a krátce poduš.
Zalij vývarem a vař 10 minut.
Játra nastrouhej nahrubo nebo nasekej a vmíchej do vroucí polévky, vař jen 5 minut.
Přidej rýži, česnek a majoránku, teprve teď osol a opepři. Posyp petrželkou.`,
  },
  {
    title: "Kopřivová polévka",
    description: "Jarní polévka z mladých kopřiv s bramborem a vejcem.",
    servings: 4,
    minutes: 30,
    tags: ["polevka", "klasika", "bezmasa", "rychle"],
    ingredients: `100 g mladé kopřivy (vršky)
2 ks brambory
1 ks cibule
2 lžíce máslo
1 lžíce hladká mouka
1,2 l voda nebo vývar
100 ml smetana ke šlehání
2 ks vejce natvrdo
1 stroužek česnek
sůl, pepř`,
    instructions: `Kopřivy v rukavicích opláchni a sesbírej jen vršky s mladými lístky.
Na másle zpěň cibuli, přidej mouku a udělej světlou jíšku, zalij vodou a rozšlehej.
Přidej brambory na kostičky a vař 12 minut.
Přidej nasekané kopřivy a vař jen 3 minuty, ať zůstanou zelené.
Vmíchej smetanu a česnek, dochuť solí a pepřem. Do talířů dej nakrájená vejce.`,
  },
  {
    title: "Krkonošské kyselo",
    description: "Horská polévka z chlebového kvasu s houbami a bramborem, navrch míchaná vajíčka.",
    servings: 4,
    minutes: 40,
    tags: ["polevka", "klasika", "bezmasa"],
    ingredients: `250 ml žitný kvas (chlebový)
20 g sušené houby
1 ks cibule
3 ks brambory
2 lžíce máslo
1 lžička kmín
4 ks vejce
200 ml mléko
sůl, pepř`,
    instructions: `Houby namoč na 30 minut do vlažné vody.
Brambory oloupej a uvař zvlášť v osolené vodě s kmínem.
Do 800 ml vody přidej houby, přiveď k varu a postupně vmíchej kvas, metlou rozšlehej a vař 10 minut.
Přilij mléko a znovu povař, dochuť solí.
Na másle osmaž cibuli a vmíchej ji do kysela.
Na pánvi udělej míchaná vajíčka. Do talíře dej brambor, zalij kyselem a navrch dej vajíčka.`,
  },

  // ───────────── bez masa ─────────────
  {
    title: "Houbová omáčka s knedlíkem",
    description: "Smetanová omáčka z lesních hub s kmínem, k ní houskový knedlík.",
    servings: 4,
    minutes: 40,
    tags: ["obed", "klasika", "bezmasa"],
    ingredients: `500 g čerstvé houby (nebo 40 g sušených)
1 ks cibule
50 g máslo
2 lžíce hladká mouka
1 lžička kmín
200 ml smetana ke šlehání
1 lžíce ocet
sůl, pepř
petrželka
houskový knedlík`,
    instructions: `Houby očisti a nakrájej na plátky, sušené namoč na 30 minut.
Na másle zpěň nadrobno nakrájenou cibuli, přidej houby a kmín a duš 15 minut.
Zapraš moukou, promíchej a zalij 500 ml vody, rozšlehej, aby nebyly hrudky.
Vař 10 minut, pak přilij smetanu a krátce provař.
Dochuť solí, pepřem a kapkou octu, posyp petrželkou a podávej s knedlíkem.`,
  },
  {
    title: "Špenát s vejcem a bramborem",
    description: "Hustý špenát na jíšce s česnekem, sázené vejce a vařené brambory.",
    servings: 4,
    minutes: 30,
    tags: ["obed", "klasika", "bezmasa", "rychle"],
    ingredients: `450 g mražený listový špenát
2 lžíce máslo
2 lžíce hladká mouka
250 ml mléko
3 stroužky česnek
4 ks vejce
sůl, pepř
800 g brambory`,
    instructions: `Brambory oloupej a uvař v osolené vodě.
Na másle udělej světlou jíšku a zalij ji mlékem, rozšlehej dohladka.
Přidej rozmražený špenát a vař 10 minut za občasného míchání.
Dochuť prolisovaným česnekem, solí a pepřem.
Na pánvi usmaž volská oka a podávej je na špenátu s bramborem.`,
  },
  {
    title: "Smažený květák s bramborem",
    description: "Růžičky květáku v trojobalu, vařené brambory a tatarka.",
    servings: 4,
    minutes: 45,
    tags: ["obed", "klasika", "bezmasa"],
    ingredients: `1 ks květák
2 ks vejce
100 g hladká mouka
150 g strouhanka
olej na smažení
sůl
800 g brambory
tatarská omáčka`,
    instructions: `Brambory oloupej a uvař v osolené vodě.
Květák rozeber na větší růžičky a povař 5 minut v osolené vodě, aby nebyl úplně měkký. Nech okapat.
Růžičky obal v mouce, rozšlehaném vejci a strouhance.
Smaž je na rozpáleném oleji asi 4 minuty dozlatova.
Nech okapat na papíře a podávej s bramborem a tatarkou.`,
  },
  {
    title: "Chlupaté knedlíky se zelím",
    description: "Knedlíky ze syrových brambor s dušeným zelím a smaženou cibulkou.",
    servings: 4,
    minutes: 70,
    tags: ["obed", "klasika", "bezmasa"],
    ingredients: `1 kg brambory
1 ks vejce
250 g hrubá mouka
1 lžička sůl
600 g kysané zelí
2 ks cibule
3 lžíce sádlo
1 lžička kmín
1 lžíce cukr`,
    instructions: `Na sádle zpěň jednu cibuli, přidej zelí, kmín a trochu vody a duš 30 minut, dochuť cukrem a solí.
Brambory oloupej, nastrouhej najemno a lehce vymačkej vodu.
Přidej vejce, sůl a mouku a zamíchej hustší těsto.
Mokrou lžící vykrajuj knedlíčky do vroucí osolené vody a vař je asi 10 minut od vyplavání.
Druhou cibuli osmaž na sádle dozlatova.
Knedlíky přelij cibulkou se sádlem a podávej se zelím.`,
  },
  {
    title: "Zelné fleky",
    description: "Těstoviny s orestovaným bílým zelím, cibulí a pepřem. Lacině a sytě.",
    servings: 4,
    minutes: 35,
    tags: ["obed", "klasika", "bezmasa"],
    ingredients: `400 g fleky
1/2 ks bílé zelí
2 ks cibule
3 lžíce sádlo
1 lžička kmín
1 lžička cukr
sůl, pepř`,
    instructions: `Zelí nakrájej na čtverečky asi jako fleky.
Na sádle orestuj nadrobno nakrájenou cibuli dozlatova.
Přidej zelí, kmín a cukr a opékej za občasného míchání asi 15 minut, až zelí zezlátne a změkne.
Mezitím uvař fleky v osolené vodě a sceď.
Smíchej je se zelím, hodně opepři, dosol a ještě chvíli opékej.`,
  },
  {
    title: "Fazolové lusky na smetaně",
    description: "Zelené lusky v kyselkavé smetanové omáčce s koprem, k nim vejce a brambory.",
    servings: 4,
    minutes: 35,
    tags: ["obed", "klasika", "bezmasa"],
    ingredients: `600 g zelené fazolové lusky
2 lžíce máslo
2 lžíce hladká mouka
200 ml smetana ke šlehání
1 lžíce ocet
1 lžička cukr
1 svazek kopr
4 ks vejce natvrdo
sůl
800 g brambory`,
    instructions: `Brambory oloupej a uvař v osolené vodě.
Luskům odstraň konce a nakrájej je na kousky dlouhé asi 3 cm.
Vař je v osolené vodě 10 minut, sceď a vývar si nech.
Na másle udělej světlou jíšku a zalij ji 400 ml vývaru, rozšlehej a vař 5 minut.
Přidej lusky a smetanu, provař a dochuť octem, cukrem a solí. Vmíchej nasekaný kopr.
Podávej s bramborem a vejci natvrdo.`,
  },
  {
    title: "Brambory s tvarohem a máslem",
    description: "Vařené brambory, tvaroh s pažitkou a rozpuštěné máslo. Venkovská večeře i oběd.",
    servings: 4,
    minutes: 30,
    tags: ["obed", "klasika", "bezmasa", "rychle"],
    ingredients: `1 kg brambory
500 g tučný tvaroh
100 ml mléko
1 svazek pažitka
1 ks cibule
80 g máslo
1 lžička kmín
sůl, pepř`,
    instructions: `Brambory oloupej, nakrájej na půlky a uvař v osolené vodě s kmínem.
Tvaroh rozmíchej s mlékem, solí, pepřem a nasekanou pažitkou dohladka.
Cibuli nakrájej nadrobno a na másle ji zpěň dozlatova.
Brambory sceď a přelij máslem s cibulkou.
Podávej s tvarohem a sklenicí kyšky nebo podmáslí.`,
  },
  {
    title: "Houbová smaženice",
    description: "Čerstvé houby z lesa podušené na cibulce a zalité vejci. K chlebu.",
    servings: 4,
    minutes: 25,
    tags: ["obed", "klasika", "bezmasa", "rychle"],
    ingredients: `600 g čerstvé lesní houby
1 ks cibule
2 lžíce máslo
1 lžička kmín
6 ks vejce
sůl, pepř
pažitka
chleba`,
    instructions: `Houby očisti a nakrájej na plátky.
Na másle zpěň nadrobno nakrájenou cibuli.
Přidej houby a kmín a duš asi 15 minut, až se odpaří voda, kterou pustí.
Vlij rozšlehaná vejce a míchej, dokud nezatuhnou.
Osol, opepři, posyp pažitkou a podávej s chlebem.`,
  },
  {
    title: "Pohanková kaše s cibulkou",
    description: "Pohanka uvařená do sypka, smažená cibulka a sázené vejce.",
    servings: 4,
    minutes: 30,
    tags: ["obed", "klasika", "bezmasa", "rychle"],
    ingredients: `300 g pohanka lámanka
600 ml voda
2 ks cibule
3 lžíce sádlo nebo máslo
4 ks vejce
sůl, pepř
kyselé okurky`,
    instructions: `Pohanku propláchni a nasypej do vroucí osolené vody.
Vař 5 minut, pak přikryj, odstav a nech 15 minut dojít.
Na sádle osmaž cibuli nakrájenou na kolečka dozlatova.
Pohanku promíchej s polovinou cibulky a opepři.
Na pánvi usmaž volská oka, dej je na kaši, přelij zbytkem cibulky a podávej s okurkou.`,
  },
  {
    title: "Mrkev s hráškem a sázeným vejcem",
    description: "Dušená mrkev s hráškem na másle, volské oko a vařené brambory.",
    servings: 4,
    minutes: 30,
    tags: ["obed", "klasika", "bezmasa", "rychle"],
    ingredients: `500 g mrkev
300 g mražený hrášek
2 lžíce máslo
1 lžíce hladká mouka
200 ml mléko
1 lžička cukr
sůl
petrželka
4 ks vejce
800 g brambory`,
    instructions: `Brambory oloupej a uvař v osolené vodě.
Mrkev nakrájej na kostičky a duš ji na másle s trochou vody 10 minut.
Přidej hrášek a duš dalších 5 minut.
Zapraš moukou, zalij mlékem a krátce provař, dochuť cukrem a solí a posyp petrželkou.
Usmaž volská oka a podávej je se zeleninou a bramborem.`,
  },

  // ───────────── sladké obědy ─────────────
  {
    title: "Kynuté knedlíky s borůvkami",
    description: "Nadýchané kynuté knedlíky plněné borůvkami, s tvarohem, cukrem a máslem.",
    servings: 4,
    minutes: 100,
    tags: ["obed", "klasika", "bezmasa", "sladke"],
    ingredients: `500 g polohrubá mouka
20 g droždí
250 ml mléko
1 ks vejce
1 lžíce cukr
1 špetka sůl
400 g borůvky
250 g tvaroh na posypání
moučkový cukr
100 g máslo`,
    instructions: `Droždí rozmíchej v trošce vlažného mléka s cukrem a nech vzejít kvásek.
Smíchej mouku, sůl, vejce, zbytek mléka a kvásek a vypracuj hladké vláčné těsto.
Nech ho kynout přikryté asi 45 minut.
Těsto rozděl na 12 kousků, každý rozplácni, dej doprostřed lžíci borůvek a pečlivě uzavři.
Knedlíky nech 15 minut dokynout na pomoučeném vále.
Vař je v osolené vodě pod pokličkou asi 6 minut, obrať a vař ještě 2 minuty. Hned je propíchni vidličkou.
Podávej posypané tvarohem a cukrem a přelité rozpuštěným máslem.`,
  },
  {
    title: "Lívance s povidly",
    description: "Kynuté lívance pečené na lívanečníku, povidla a zakysaná smetana.",
    servings: 4,
    minutes: 60,
    tags: ["obed", "klasika", "bezmasa", "sladke"],
    ingredients: `400 g polohrubá mouka
20 g droždí
500 ml mléko
2 ks vejce
2 lžíce cukr
1 špetka sůl
olej nebo máslo na pečení
200 g švestková povidla
200 ml zakysaná smetana`,
    instructions: `Droždí rozmíchej v trošce vlažného mléka s lžičkou cukru a nech vzejít.
Smíchej mouku, cukr, sůl, žloutky, zbytek mléka a kvásek na hustší hladké těsto.
Nech kynout 30 minut, pak vmíchej sníh z bílků.
Lívanečník nebo pánev potři tukem a peč lívance po lžících z každé strany asi 2 minuty dozlatova.
Podávej teplé s povidly a zakysanou smetanou.`,
  },
  {
    title: "Krupicová kaše",
    description: "Hustá mléčná kaše s krupicí, kakaem a rozpuštěným máslem.",
    servings: 4,
    minutes: 15,
    tags: ["obed", "klasika", "bezmasa", "sladke", "rychle"],
    ingredients: `1 l mléko
100 g dětská krupice
2 lžíce cukr
1 špetka sůl
80 g máslo
3 lžíce kakao
3 lžíce moučkový cukr`,
    instructions: `Mléko s cukrem a špetkou soli přiveď k varu.
Za stálého míchání do něj sypej krupici tenkým proudem.
Vař na mírném ohni asi 5 minut, až kaše zhoustne. Pořád míchej, ať se nepřipálí.
Kakao smíchej s moučkovým cukrem.
Kaši rozlij do talířů, posyp kakaem a přelij rozpuštěným máslem.`,
  },
  {
    title: "Jahelná kaše s jablky",
    description: "Jáhly uvařené v mléce se skořicí a dušenými jablky, jak je znaly prababičky.",
    servings: 4,
    minutes: 35,
    tags: ["obed", "klasika", "bezmasa", "sladke"],
    ingredients: `250 g jáhly
800 ml mléko
1 špetka sůl
3 ks jablko
3 lžíce cukr
1 lžička skořice
50 g máslo`,
    instructions: `Jáhly propláchni horkou vodou, aby nebyly hořké.
Dej je do mléka se špetkou soli, přiveď k varu a vař na mírném ohni asi 20 minut za občasného míchání.
Jablka nakrájej na kostičky a poduš na polovině másla s cukrem a skořicí asi 5 minut.
Kaši přendej do talířů a navrch dej jablka.
Přelij zbytkem rozpuštěného másla a posyp skořicí.`,
  },
  {
    title: "Rýžový nákyp s ovocem",
    description: "Rýže vařená v mléce, zapečená s jablky a meruňkami pod sněhem.",
    servings: 4,
    minutes: 75,
    tags: ["obed", "klasika", "bezmasa", "sladke"],
    ingredients: `250 g kulatozrnná rýže
800 ml mléko
1 špetka sůl
80 g cukr
3 ks vejce
50 g máslo
2 ks jablko
200 g meruňky (kompotované nebo čerstvé)
1 balíček vanilkový cukr
1 lžička skořice`,
    instructions: `Rýži propláchni a vař v mléce se solí asi 20 minut, až je měkká a krémová. Nech trochu zchladnout.
Vmíchej máslo, žloutky, polovinu cukru a vanilkový cukr.
Polovinu rýže rozprostři do vymazaného pekáčku, navrch dej plátky jablek se skořicí a meruňky.
Zakryj zbytkem rýže a peč na 180 °C asi 25 minut.
Z bílků a zbytku cukru ušlehej tuhý sníh, rozetři ho navrch a peč ještě 10 minut dozlatova.`,
  },
  {
    title: "Povidlové taštičky",
    description: "Taštičky z bramborového těsta plněné povidly, s mákem nebo perníkem a máslem.",
    servings: 4,
    minutes: 70,
    tags: ["obed", "klasika", "bezmasa", "sladke"],
    ingredients: `800 g brambory
1 ks vejce
250 g hrubá mouka
1 špetka sůl
250 g švestková povidla
100 g mletý mák
60 g moučkový cukr
100 g máslo`,
    instructions: `Brambory uvař ve slupce, oloupej a vychladlé nastrouhej najemno.
Přidej vejce, sůl a mouku a vypracuj těsto, které se nelepí.
Těsto rozválej na plát silný asi 3 mm a vykrajuj kolečka o průměru asi 7 cm.
Na každé dej lžičku povidel, přelož napůl a okraje pevně přimáčkni.
Vař v osolené vodě asi 5 minut od vyplavání.
Podávej posypané mákem s cukrem a přelité rozpuštěným máslem.`,
  },
  {
    title: "Palačinky s marmeládou",
    description: "Tenké palačinky z mléčného těsta, marmeláda a moučkový cukr.",
    servings: 4,
    minutes: 30,
    tags: ["obed", "klasika", "bezmasa", "sladke", "rychle"],
    ingredients: `250 g hladká mouka
500 ml mléko
2 ks vejce
1 špetka sůl
1 lžíce cukr
olej na pečení
200 g meruňková marmeláda
moučkový cukr`,
    instructions: `Mouku, mléko, vejce, sůl a cukr rozšlehej na řídké hladké těsto bez hrudek.
Nech ho 10 minut odpočinout.
Pánev potři tenkou vrstvou oleje a rozehřej.
Nalij naběračku těsta, kroužením rozlij po celém dně a peč asi minutu z každé strany.
Palačinky potři marmeládou, srolij a posyp moučkovým cukrem.`,
  },
  {
    title: "Císařský trhanec",
    description: "Nadýchaná omeleta roztrhaná vidličkou, s rozinkami a moučkovým cukrem.",
    servings: 4,
    minutes: 25,
    tags: ["obed", "klasika", "bezmasa", "sladke", "rychle"],
    ingredients: `4 ks vejce
200 g hladká mouka
300 ml mléko
2 lžíce cukr
1 špetka sůl
50 g rozinky
50 g máslo
moučkový cukr
jablečná přesnídávka nebo kompot`,
    instructions: `Žloutky rozmíchej s mlékem, cukrem, solí a moukou na hladké těsto.
Z bílků ušlehej tuhý sníh a lehce ho vmíchej do těsta, přidej rozinky.
Na pánvi rozpusť polovinu másla, vlij těsto a peč na mírném ohni asi 5 minut, až spodek zezlátne.
Obrať po částech, přidej zbytek másla a dvěma vidličkami trhanec roztrhej na kousky.
Opékej ještě 3 minuty, posyp moučkovým cukrem a podávej s kompotem.`,
  },
  {
    title: "Smažené vdolky s povidly",
    description: "Kynuté vdolky smažené dozlatova, povidla, tvaroh a šlehačka.",
    servings: 6,
    minutes: 120,
    tags: ["obed", "klasika", "bezmasa", "sladke"],
    ingredients: `500 g polohrubá mouka
30 g droždí
250 ml mléko
2 ks žloutek
60 g cukr
60 g máslo
1 špetka sůl
1 ks citron (kůra)
olej na smažení
200 g švestková povidla
250 g tvaroh
moučkový cukr`,
    instructions: `Droždí rozmíchej v trošce vlažného mléka s lžičkou cukru a nech vzejít.
Smíchej mouku, cukr, sůl, žloutky, rozpuštěné máslo, citronovou kůru, mléko a kvásek a vypracuj vláčné těsto.
Nech kynout asi hodinu, až zdvojnásobí objem.
Těsto rozválej na 1,5 cm, vykrajuj kolečka a nech je 20 minut dokynout.
Uprostřed každého udělej prsty důlek a smaž vdolky v oleji na 170 °C asi 2 minuty z každé strany.
Do důlku dej povidla a tvaroh rozmíchaný s cukrem.`,
  },
  {
    title: "Bramborové placky s povidly",
    description: "Placky z vařených brambor pečené nasucho na plotně, s povidly a mákem.",
    servings: 4,
    minutes: 60,
    tags: ["obed", "klasika", "bezmasa", "sladke"],
    ingredients: `1 kg brambory
250 g hladká mouka
1 špetka sůl
50 g sádlo
200 g švestková povidla
100 g mletý mák
60 g moučkový cukr
80 g máslo`,
    instructions: `Brambory uvař ve slupce, oloupej a ještě teplé prolisuj nebo nastrouhej. Nech vychladnout.
Přidej sůl, sádlo a mouku a vypracuj hladké těsto.
Rozděl ho na kousky a vyválej tenké placky velké jako talířek.
Peč je nasucho na rozpálené plotně nebo pánvi asi minutu z každé strany, až se objeví hnědé puchýřky.
Horké placky potři rozpuštěným máslem, namaž povidly, posyp mákem s cukrem a přelož napůl.`,
  },
  {
    title: "Třešňová bublanina",
    description: "Letní piškotové těsto s třešněmi, teplé k obědu s mlékem nebo kakaem.",
    servings: 6,
    minutes: 50,
    tags: ["obed", "klasika", "bezmasa", "sladke"],
    ingredients: `4 ks vejce
150 g cukr
150 g polohrubá mouka
100 ml mléko
100 g máslo
1 lžička kypřicí prášek
1 balíček vanilkový cukr
500 g třešně
moučkový cukr`,
    instructions: `Třešně omyj a vypeckuj.
Vejce vyšlehej s cukrem a vanilkovým cukrem do husté pěny.
Přimíchej rozpuštěné vychladlé máslo a mléko, pak lehce vmíchej mouku s kypřicím práškem.
Těsto rozetři na plech vyložený pečicím papírem a poklaď třešněmi.
Peč na 180 °C asi 30 minut, až je bublanina zlatá a špejle vyjde suchá.
Posyp moučkovým cukrem a podávej teplou.`,
  },
];
