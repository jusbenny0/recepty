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
1 cibule
2 lžíce máslo
2 lžíce hladká mouka
1 lžička cukr
1 bobkový list
3 kuličky nového koření
sůl
pepř
petrželka
houskový knedlík`,
    instructions: `Maso nakrájíme na plátky nebo větší kostky, osolíme a opepříme.
Na másle orestujeme nadrobno nakrájenou cibuli, přidáme maso a zatáhneme ho ze všech stran.
Zalijeme vodou, aby bylo maso skoro ponořené, přidáme bobkový list a nové koření a dusíme pod pokličkou asi hodinu a půl.
Mrkev nastrouháme nahrubo nebo nakrájíme na kolečka, přidáme k masu a dusíme dalších 30 minut, až je všechno měkké.
Koření vylovíme, mouku rozmícháme v hrnku studené vody, vlijeme do omáčky a 10 minut provaříme.
Dochutíme solí a cukrem, posypeme petrželkou a podáváme s knedlíkem.`,
  },
  {
    title: "Hovězí na houbách",
    description: "Dušené hovězí plátky v omáčce ze sušených hub a cibule.",
    servings: 4,
    minutes: 140,
    tags: ["obed", "klasika", "maso"],
    ingredients: `700 g hovězí kýta (4 plátky)
30 g sušené houby
2 cibule
2 lžíce sádlo
2 lžíce hladká mouka
1 lžička kmín
100 ml smetana ke šlehání
sůl
pepř
houskový knedlík nebo rýže`,
    instructions: `Houby namočíme na 30 minut do vlažné vody, vodu si necháme.
Plátky masa naklepeme, osolíme, opepříme a z jedné strany obalíme v mouce.
Opečeme je na sádle z obou stran dohněda a vyndáme.
Na výpeku orestujeme cibuli nakrájenou na proužky, přidáme houby i s vodou, kmín a vrátíme maso.
Podlijeme vodou a dusíme pod pokličkou asi hodinu a půl, až je maso měkké.
Zbytek mouky rozmícháme se smetanou, vlijeme do omáčky, 5 minut provaříme a dochutíme. Podáváme s knedlíkem nebo rýží.`,
  },
  {
    title: "Cibulová roštěná",
    description: "Hovězí roštěná dušená do měkka a zasypaná křupavou smaženou cibulkou.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "klasika", "maso"],
    ingredients: `4 plátky hovězí roštěná (asi 700 g)
4 cibule
3 lžíce hladká mouka
4 lžíce sádlo
1 lžička plnotučná hořčice
sůl
pepř
vařené brambory nebo hranolky`,
    instructions: `Roštěnou nařízneme na okrajích, aby se nekroutila, lehce naklepeme, osolíme a opepříme.
Obalíme ji z jedné strany v mouce a opečeme na sádle z obou stran.
Přidáme jednu cibuli nakrájenou nadrobno, hořčici a podlijeme vodou.
Dusíme pod pokličkou asi hodinu a půl, podle potřeby podléváme, šťávu nakonec zahustíme lžící mouky.
Zbylé cibule nakrájíme na tenká kolečka, obalíme v mouce a usmažíme na sádle dozlatova a dokřupava.
Maso přelijeme šťávou, navrch nasypeme smaženou cibulku a podáváme s bramborem.`,
  },
  {
    title: "Hovězí tokáň",
    description: "Hovězí nudličky dušené s cibulí, rajčatovým protlakem a trochou vína.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "klasika", "maso"],
    ingredients: `700 g hovězí kýta
2 cibule
50 g slanina
2 lžíce rajský protlak
100 ml bílé víno
1 lžíce hladká mouka
2 lžíce sádlo
1 lžička sladká paprika
sůl
pepř
rýže`,
    instructions: `Maso nakrájíme na silnější nudličky.
Na sádle rozpustíme slaninu na kostičky, přidáme cibuli a orestujeme dozlatova.
Přidáme maso a necháme ho zatáhnout, pak vmícháme papriku a protlak.
Zalijeme vínem a trochou vody, osolíme, opepříme a dusíme pod pokličkou asi hodinu a půl.
Na konci zaprášíme moukou, podlijeme a 5 minut provaříme, aby šťáva zhoustla. Podáváme s rýží.`,
  },
  {
    title: "Zadělávané telecí",
    description: "Telecí kousky v jemné světlé omáčce zjemněné žloutkem a citronem.",
    servings: 4,
    minutes: 90,
    tags: ["obed", "klasika", "maso"],
    ingredients: `700 g telecí plec
1 mrkev
1 petržel
1 cibule
50 g máslo
3 lžíce hladká mouka
100 ml smetana ke šlehání
1 žloutek
1/2 citronu
1 špetka muškátový oříšek
sůl
bílý pepř
petrželka
rýže nebo brambory`,
    instructions: `Maso nakrájíme na kostky a vaříme v osolené vodě se zeleninou a cibulí asi hodinu doměkka.
Maso vyndáme, vývar přecedíme a necháme si ho asi 700 ml.
Na másle uděláme světlou jíšku, zalijeme vývarem a rozšleháme dohladka, vaříme 10 minut.
Smetanu rozmícháme se žloutkem, vlijeme do odstavené omáčky a už nevaříme.
Dochutíme citronovou šťávou, muškátem, solí a pepřem, vrátíme maso a posypeme petrželkou. Podáváme s rýží nebo bramborem.`,
  },

  // ───────────── vepřové ─────────────
  {
    title: "Moravský vrabec",
    description: "Kostky vepřového s česnekem a kmínem pečené v pekáči, k tomu zelí a knedlík.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "klasika", "maso"],
    ingredients: `800 g vepřová plec nebo bůček
2 cibule
5 stroužků česnek
1 lžíce kmín
2 lžíce sádlo
sůl
dušené zelí
houskový nebo bramborový knedlík`,
    instructions: `Maso nakrájíme na kostky velké asi jako vlašský ořech.
Osolíme, posypeme kmínem, přidáme prolisovaný česnek a promícháme.
Do pekáče dáme sádlo a cibuli na měsíčky, navrch rozložíme maso a podlijeme sklenkou vody.
Pečeme přikryté na 180 °C asi hodinu, pak odkryjeme a dopékáme 30 minut, až jsou kostky opečené. Občas promícháme.
Podáváme s dušeným zelím, knedlíkem a výpekem.`,
  },
  {
    title: "Vepřová plíčka na smetaně",
    description: "Staročeská omáčka z vařených plíček a srdce s octem a smetanou, k ní houskový knedlík.",
    servings: 4,
    minutes: 120,
    tags: ["klasika", "maso"],
    ingredients: `600 g vepřové plíce
200 g vepřové srdce
1 mrkev
1 petržel
1 cibule
5 kuliček nového koření
2 bobkové listy
50 g máslo
3 lžíce hladká mouka
200 ml smetana ke šlehání
2 lžíce ocet
1 lžička cukr
1/2 citronu (kůra)
sůl
pepř
houskový knedlík`,
    instructions: `Plíce a srdce opláchneme a vaříme v osolené vodě se zeleninou, cibulí a kořením asi hodinu a čtvrt doměkka.
Maso vyndáme, necháme trochu zchladnout a nakrájíme na tenké nudličky. Vývar přecedíme.
Na másle uděláme světlou jíšku a zalijeme ji asi 800 ml vývaru, rozšleháme a vaříme 15 minut.
Přidáme maso, nastrouhanou citronovou kůru a provaříme.
Vlijeme smetanu a dochutíme octem, cukrem, solí a pepřem, má být příjemně nakyslá.
Podáváme s houskovým knedlíkem.`,
  },
  {
    title: "Přírodní vepřový řízek",
    description: "Naklepaný plátek opečený na másle a podlitý šťávou, bez obalu.",
    servings: 4,
    minutes: 30,
    tags: ["obed", "klasika", "maso", "rychle"],
    ingredients: `4 plátky vepřová kýta nebo krkovice (asi 600 g)
2 lžíce hladká mouka
40 g máslo
1 lžíce olej
1 lžička kmín
sůl
pepř
vařené brambory`,
    instructions: `Brambory oloupeme a dáme vařit do osolené vody s kmínem.
Plátky masa naklepeme, na okrajích nařízneme, osolíme a opepříme a z jedné strany obalíme v mouce.
Na oleji s polovinou másla je opečeme z každé strany asi 3 minuty dozlatova.
Podlijeme malým hrnkem vody, přikryjeme a dusíme 10 minut.
Přidáme zbytek másla, necháme šťávu chvíli probublat a přelijeme jí řízky. Podáváme s bramborem.`,
  },
  {
    title: "Vepřové v kmínu",
    description: "Vepřové plátky dušené s kmínem a cibulí do tmavé šťávy, k rýži nebo bramboru.",
    servings: 4,
    minutes: 75,
    tags: ["obed", "klasika", "maso"],
    ingredients: `700 g vepřová plec
2 cibule
2 lžíce sádlo
1 lžíce kmín
1 lžíce hladká mouka
sůl
pepř
rýže nebo vařené brambory`,
    instructions: `Maso nakrájíme na plátky, lehce naklepeme, osolíme a opepříme.
Na sádle ho opečeme z obou stran a vyndáme.
Na výpeku orestujeme cibuli dohněda, přidáme kmín a vrátíme maso.
Podlijeme vodou a dusíme pod pokličkou asi 50 minut doměkka.
Šťávu zaprášíme moukou, podlijeme, 5 minut provaříme a dochutíme solí. Podáváme s rýží nebo bramborem.`,
  },
  {
    title: "Ovar s křenem",
    description: "Vařené vepřové z hlavy a podbradku, čerstvý křen a chleba. Zabijačková klasika.",
    servings: 4,
    minutes: 150,
    tags: ["obed", "klasika", "maso"],
    ingredients: `1 kg vepřové líčko, podbradek nebo hlava
1 cibule
1 mrkev
1 lžíce kmín
5 kuliček nového koření
2 bobkové listy
1 křen
ocet ke křenu
1 lžička cukr ke křenu
sůl
chleba
kyselé okurky`,
    instructions: `Maso opláchneme a dáme do hrnce se studenou vodou, aby bylo ponořené.
Přidáme cibuli, mrkev, kmín, nové koření, bobkový list a lžíci soli.
Přivedeme k varu, sbíráme pěnu a pak táhneme na mírném ohni asi 2 hodiny, až je maso úplně měkké.
Křen oloupeme a nastrouháme najemno, případně ho pokapeme octem a osladíme lžičkou cukru.
Horké maso nakrájíme na plátky, osolíme a podáváme s křenem, chlebem a okurkou. Vývar se hodí na polévku.`,
  },
  {
    title: "Pečené vepřové koleno",
    description: "Koleno nejdřív povařené, pak pečené dokřupava, s hořčicí a křenem.",
    servings: 4,
    minutes: 210,
    tags: ["obed", "klasika", "maso", "nedele"],
    ingredients: `2 vepřová kolena (asi po 1,5 kg)
2 cibule
10 stroužků česnek
2 lžíce kmín
10 kuliček nového koření
500 ml světlé pivo
sůl
pepř
hořčice
křen
chleba`,
    instructions: `Kolena vaříme v osolené vodě s cibulí a novým kořením asi hodinu a půl.
Vyndáme je, kůži nařízneme do mřížky a potřeme solí, pepřem, kmínem a prolisovaným česnekem.
Položíme je do pekáče, podlijeme pivem a trochou vývaru.
Pečeme na 180 °C asi hodinu, často přeléváme výpekem.
Nakonec zvýšíme teplotu na 220 °C a pečeme 15 minut, až je kůže křupavá. Podáváme s hořčicí, křenem a chlebem.`,
  },
  {
    title: "Opékané jitrnice se zelím a bramborem",
    description: "Jitrnice z řeznictví upečené dozlatova, kysané zelí a vařené brambory.",
    servings: 4,
    minutes: 50,
    tags: ["obed", "klasika", "maso"],
    ingredients: `4 jitrnice
1 lžíce sádlo
600 g kysané zelí
1 cibule
1 lžička kmín
1 lžíce cukr
1 lžíce hladká mouka
800 g brambory
sůl`,
    instructions: `Brambory oloupeme a uvaříme v osolené vodě.
Na sádle zpěníme cibuli, přidáme zelí, kmín a trochu vody a dusíme 25 minut. Zahustíme moukou rozmíchanou ve vodě a dochutíme cukrem a solí.
Jitrnice propícháme párátkem, aby nepraskly, položíme je do pekáčku vymazaného sádlem a podlijeme lžící vody.
Pečeme na 180 °C asi 25 minut, až mají křupavé střívko.
Podáváme s bramborem a zelím.`,
  },
  {
    title: "Vepřový mozeček s vejci",
    description: "Staročeská rychlovka: mozeček s cibulkou a vejci, k tomu chleba nebo brambory.",
    servings: 4,
    minutes: 20,
    tags: ["klasika", "maso", "rychle"],
    ingredients: `400 g vepřový mozeček
1 cibule
2 lžíce máslo
4 vejce
sůl
pepř
pažitka
chleba nebo vařené brambory`,
    instructions: `Mozeček opláchneme ve studené vodě a odstraníme blány a krvavé žilky.
Na másle zpěníme nadrobno nakrájenou cibuli.
Přidáme mozeček, rozmělníme ho vařečkou a opékáme asi 5 minut.
Vlijeme rozšlehaná vejce a mícháme, dokud nezatuhnou.
Osolíme, opepříme, posypeme pažitkou a podáváme s chlebem nebo bramborem.`,
  },
  {
    title: "Plněné zelné listy",
    description: "Listy bílého zelí plněné masem s rýží, dušené v rajčatové omáčce.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "klasika", "maso"],
    ingredients: `1 bílé zelí (hlávka)
500 g mleté vepřové maso
100 g rýže
1 vejce
1 cibule
1 lžička majoránka
2 lžíce sádlo
2 lžíce rajský protlak
1 lžíce sladká paprika
200 ml zakysaná smetana
1 lžíce hladká mouka
sůl
pepř
vařené brambory`,
    instructions: `Zelí zbavíme košťálu a celou hlávku vaříme v osolené vodě, postupně z ní snímáme změklé listy. Potřebujeme jich asi 12.
Rýži uvaříme do poloviny a smícháme s masem, vejcem, nadrobno nakrájenou cibulí, majoránkou, solí a pepřem.
Z listů vyřízneme tvrdé žebro, na každý dáme lžíci náplně a zabalíme jako balíček.
Zbylé zelí nakrouháme a rozložíme na dno hrnce se sádlem, navrch naskládáme závitky.
Protlak a papriku rozmícháme v 500 ml vody, zalijeme závitky a dusíme pod pokličkou asi hodinu.
Smetanu rozmícháme s moukou, vlijeme do šťávy, 5 minut provaříme a podáváme s bramborem.`,
  },
  {
    title: "Katův šleh",
    description: "Pikantní vepřové nudličky se zeleninou a feferonkou, rychle orestované.",
    servings: 4,
    minutes: 40,
    tags: ["obed", "maso"],
    ingredients: `600 g vepřová kýta
1 cibule
2 papriky
2 mrkve
1 feferonka
3 stroužky česnek
2 lžíce rajský protlak
2 lžíce olej
1 lžička sladká paprika
1 lžíce hladká mouka
sůl
pepř
rýže nebo hranolky`,
    instructions: `Maso nakrájíme na nudličky, zeleninu na proužky a feferonku nadrobno.
Na rozpáleném oleji rychle opečeme maso a vyndáme.
Na stejném tuku orestujeme cibuli, mrkev a papriky asi 5 minut.
Vrátíme maso, přidáme feferonku, česnek, protlak a mletou papriku a zalijeme malým hrnkem vody.
Dusíme asi 15 minut, zaprášíme moukou, provaříme a dochutíme solí a pepřem. Podáváme s rýží nebo hranolky.`,
  },
  {
    title: "Dušená kapusta s uzeným a bramborem",
    description: "Kapusta na jíšce s česnekem, plátky uzeného a vařené brambory.",
    servings: 4,
    minutes: 50,
    tags: ["obed", "klasika", "maso"],
    ingredients: `1 kapusta
400 g uzené maso
1 cibule
2 lžíce sádlo
2 lžíce hladká mouka
300 ml mléko
3 stroužky česnek
1 špetka muškátový oříšek
sůl
pepř
800 g brambory`,
    instructions: `Uzené vaříme asi 30 minut ve vodě, vývar si necháme. Brambory uvaříme zvlášť v osolené vodě.
Kapustu zbavíme košťálu, nakrájíme na nudličky a 5 minut povaříme v osolené vodě, pak scedíme.
Na sádle zpěníme cibuli, přidáme mouku a uděláme světlou jíšku.
Zalijeme mlékem a trochou vývaru z uzeného, rozšleháme a přidáme kapustu.
Dusíme 10 minut, dochutíme česnekem, muškátem, solí a pepřem.
Podáváme s plátky uzeného a bramborem.`,
  },
  {
    title: "Bramborové knedlíky plněné uzeným",
    description: "Knedlíky z vařených brambor s uzeným masem uvnitř, k tomu zelí a cibulka.",
    servings: 4,
    minutes: 80,
    tags: ["obed", "klasika", "maso"],
    ingredients: `1 kg brambory
1 vejce
250 g hrubá mouka
50 g krupice
400 g uzené maso
2 cibule
2 lžíce sádlo
sůl
pepř
dušené kysané zelí`,
    instructions: `Brambory uvaříme ve slupce, oloupeme, vychladlé nastrouháme najemno.
Uzené nakrájíme na kostičky a orestujeme s jednou nadrobno nakrájenou cibulí, opepříme.
K bramborům přidáme vejce, sůl, krupici a mouku a rychle vypracujeme těsto, které se nelepí.
Z těsta uděláme váleček, krájíme kolečka, na každé dáme lžíci uzeného a vytvarujeme kulatý knedlík.
Vaříme v osolené vodě asi 8 minut od vyplavání.
Druhou cibuli osmažíme na sádle a přelijeme jí knedlíky. Podáváme se zelím.`,
  },
  {
    title: "Halušky s brynzou",
    description: "Slovenská klasika, kterou zná každá česká kuchyně: halušky, brynza a slanina.",
    servings: 4,
    minutes: 40,
    tags: ["obed", "maso"],
    ingredients: `800 g brambory
250 g hladká mouka
1 vejce
250 g brynza
150 g slanina
1 lžička sůl
pažitka`,
    instructions: `Syrové brambory oloupeme a nastrouháme najemno.
Přidáme vejce, sůl a tolik mouky, aby vzniklo hustší lepivé těsto.
Těsto protlačíme přes haluškovač nebo z prkénka nožem odkrajujeme malé kousky do vroucí osolené vody.
Vaříme asi 3 minuty od vyplavání, scedíme a krátce propláchneme horkou vodou.
Na pánvi vyškvaříme slaninu na kostičky.
Halušky smícháme s brynzou, přelijeme slaninou i se škvarky a posypeme pažitkou.`,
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
1 cibule
1 mrkev
150 g mražený hrášek
2 lžíce máslo
750 ml kuřecí vývar nebo voda
sůl
pepř
100 g strouhaný eidam
kyselé okurky k podávání`,
    instructions: `Maso nakrájíme na kostičky, osolíme a opepříme.
Na másle zpěníme cibuli, přidáme maso a mrkev na kostičky a opékáme 5 minut.
Přisypeme propláchnutou rýži a chvíli ji orestujeme.
Zalijeme horkým vývarem, osolíme, přikryjeme a dusíme na mírném ohni asi 20 minut.
Posledních 5 minut přimícháme hrášek.
Rizoto naložíme do misky, vyklopíme na talíř a posypeme sýrem. Podáváme s okurkou.`,
  },
  {
    title: "Pečený králík na smetaně",
    description: "Králík prošpikovaný slaninou, pečený se zeleninou a podlitý smetanou.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "klasika", "maso", "nedele"],
    ingredients: `1 králík (asi 1,5 kg)
100 g slanina
1 mrkev
1 petržel
1 cibule
50 g máslo
200 ml smetana ke šlehání
2 lžíce hladká mouka
5 kuliček celého pepře
2 bobkové listy
sůl
houskový knedlík`,
    instructions: `Králíka rozporcujeme, osolíme a prošpikujeme proužky slaniny.
Zeleninu a cibuli nakrájíme na kolečka a rozložíme do pekáče s máslem, přidáme koření.
Na zeleninu položíme maso, podlijeme vodou a pečeme přikryté na 180 °C asi hodinu a čtvrt, občas přelijeme.
Maso vyndáme, koření vylovíme a zeleninu s výpekem rozmixujeme.
Smetanu rozmícháme s moukou, vlijeme do omáčky a 5 minut provaříme. Dochutíme solí.
Vrátíme maso do omáčky a podáváme s knedlíkem.`,
  },
  {
    title: "Pečená husa se zelím",
    description: "Svatomartinská husa s kmínem, bílé dušené zelí a bramborové knedlíky.",
    servings: 6,
    minutes: 240,
    tags: ["obed", "klasika", "maso"],
    ingredients: `1 husa (asi 4 kg)
1 lžíce kmín
2 jablka
1 cibule
800 g kysané zelí
1 lžička kmín do zelí
1 lžíce cukr
1 lžíce hladká mouka
sůl
bramborový knedlík`,
    instructions: `Husu osolíme zevnitř i zvenku, posypeme kmínem a do břicha dáme jablka na čtvrtky.
Kůži na prsou propícháme vidličkou, aby z ní vytekl tuk.
Položíme ji prsy dolů do pekáče, podlijeme vodou a pečeme přikrytou na 160 °C asi 2 a půl hodiny.
Obrátíme, odkryjeme a pečeme ještě hodinu na 180 °C, často přeléváme a přebytečný tuk sléváme do misky.
Na trošce husího sádla zpěníme cibuli, přidáme zelí, kmín a vodu a dusíme 30 minut. Zahustíme moukou a dochutíme cukrem a solí.
Husu porcujeme a podáváme se zelím, knedlíkem a výpekem.`,
  },
  {
    title: "Srnčí na smetaně",
    description: "Srnčí kýta s kořenovou zeleninou ve smetanové omáčce s brusinkami.",
    servings: 6,
    minutes: 180,
    tags: ["obed", "klasika", "maso"],
    ingredients: `1 kg srnčí kýta
100 g slanina
2 mrkve
1 petržel
1/4 celeru
2 cibule
50 g máslo
1 lžička jalovec (asi 10 kuliček)
5 kuliček nového koření
2 bobkové listy
250 ml smetana ke šlehání
2 lžíce hladká mouka
2 lžíce ocet
1 lžíce cukr
sůl
pepř
houskový knedlík
brusinky`,
    instructions: `Maso zbavíme blan, prošpikujeme slaninou, osolíme, opepříme a potřeme rozdrceným jalovcem.
Zeleninu a cibuli nakrájíme a orestujeme na másle, přidáme zbylé koření.
Maso opečeme ze všech stran, položíme na zeleninu do pekáče a podlijeme vodou.
Pečeme přikryté na 160 °C asi 2 hodiny, občas obrátíme a podlijeme.
Maso vyndáme, koření vylovíme a zeleninu s výpekem rozmixujeme.
Smetanu rozmícháme s moukou, vlijeme do omáčky a 10 minut provaříme. Dochutíme octem, cukrem a solí.
Podáváme na plátky s omáčkou, knedlíkem a brusinkami.`,
  },
  {
    title: "Kančí na šípkové omáčce",
    description: "Kančí kýta v sladkokyselé omáčce ze šípkové marmelády s jalovcem.",
    servings: 6,
    minutes: 180,
    tags: ["obed", "klasika", "maso"],
    ingredients: `1 kg kančí kýta nebo plec
1 mrkev
1 petržel
2 cibule
2 lžíce sádlo
1 lžička jalovec (asi 10 kuliček)
5 kuliček nového koření
1 bobkový list
150 g šípková marmeláda
200 ml smetana ke šlehání
2 lžíce hladká mouka
1 lžíce ocet
sůl
pepř
houskový knedlík`,
    instructions: `Maso osolíme, opepříme a potřeme rozdrceným jalovcem.
Na sádle orestujeme nakrájenou zeleninu a cibuli, přidáme koření a maso ze všech stran opečeme.
Podlijeme vodou a dusíme přikryté v troubě na 160 °C asi 2 hodiny, až je maso měkké.
Maso vyndáme, koření vylovíme a zeleninu s výpekem rozmixujeme.
Vmícháme šípkovou marmeládu, smetanu rozmíchanou s moukou a 10 minut provaříme.
Dochutíme octem a solí, omáčka má být sladkokyselá. Podáváme s knedlíkem.`,
  },
  {
    title: "Bažant na slanině",
    description: "Pečený bažant obalený slaninou, s jalovcem a zelím. Myslivecká neděle.",
    servings: 4,
    minutes: 100,
    tags: ["obed", "klasika", "maso"],
    ingredients: `2 bažanti
200 g slanina (tenké plátky)
50 g máslo
1 lžička jalovec (asi 8 kuliček)
1 cibule
sůl
pepř
dušené červené zelí
houskový knedlík`,
    instructions: `Bažanty osolíme a opepříme zevnitř i zvenku, do břicha dáme po kousku másla a pár kuliček jalovce.
Prsa a stehna obalíme plátky slaniny a převážeme nití.
Položíme je do pekáče na cibuli, podlijeme vodou a pečeme přikryté na 180 °C asi 50 minut.
Odkryjeme, slaninu sundáme a dopékáme 15 minut, aby kůže zezlátla. Přeléváme výpekem.
Bažanty rozpůlíme a podáváme se slaninou, červeným zelím, knedlíkem a šťávou.`,
  },

  // ───────────── ryby ─────────────
  {
    title: "Kapr na černo",
    description: "Staročeský vánoční kapr v tmavé omáčce s perníkem, pivem, švestkami a ořechy.",
    servings: 4,
    minutes: 90,
    tags: ["obed", "klasika", "ryba"],
    ingredients: `4 porce kapra
1 mrkev
1 petržel
1/4 celeru
1 cibule
250 ml tmavé pivo
80 g perník
100 g sušené švestky
50 g vlašské ořechy
50 g rozinky
1 lžíce povidla
5 kuliček nového koření
1 bobkový list
2 lžíce ocet
1 lžíce cukr
50 g máslo
sůl
houskový knedlík`,
    instructions: `Zeleninu a cibuli nakrájíme a orestujeme na másle, přidáme koření, zalijeme pivem a 500 ml vody a vaříme 20 minut.
Přidáme nastrouhaný perník a vaříme, až se rozvaří a omáčka zhoustne. Pak ji propasírujeme.
Do omáčky přidáme švestky, rozinky, nasekané ořechy a povidla a 10 minut povaříme.
Dochutíme octem, cukrem a solí, má být tmavá a sladkokyselá.
Porce kapra osolíme a vložíme do omáčky, dusíme na mírném ohni asi 20 minut.
Podáváme s knedlíkem a omáčkou.`,
  },

  // ───────────── polévky ─────────────
  {
    title: "Dršťková polévka",
    description: "Hustá papriková polévka z hovězích dršťek s majoránkou a česnekem.",
    servings: 6,
    minutes: 120,
    tags: ["polevka", "klasika", "maso"],
    ingredients: `600 g hovězí dršťky (předvařené)
2 cibule
3 lžíce sádlo
3 lžíce hladká mouka
2 lžíce sladká paprika
1 lžička pálivá paprika
1 lžička kmín
4 stroužky česnek
1 lžíce majoránka
sůl
pepř
chleba`,
    instructions: `Dršťky propláchneme, zalijeme 2 litry vody a vaříme s kmínem asi hodinu, až jsou měkké. Vodu si necháme.
Vychladlé dršťky nakrájíme na tenké nudličky.
Na sádle orestujeme nadrobno nakrájenou cibuli dozlatova, přidáme mouku a uděláme tmavší jíšku.
Odstavíme, vmícháme obě papriky a hned zalijeme vodou z dršťek, rozšleháme dohladka.
Přidáme dršťky a vaříme 20 minut.
Na konci vmícháme česnek a majoránku, dochutíme solí a pepřem. Podáváme s chlebem.`,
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
2 vejce
sůl
4 plátky chleba
petrželka`,
    instructions: `Na másle krátce osmažíme kmín, přidáme mouku a uděláme světle hnědou jíšku.
Zalijeme studenou vodou, rozšleháme, aby nebyly hrudky, osolíme a vaříme 10 minut.
Polévku přecedíme, chceme-li ji bez kmínu.
Vejce rozšleháme a za stálého míchání je tenkým proudem vlijeme do vroucí polévky.
Posypeme petrželkou a podáváme s opečenými kostičkami chleba.`,
  },
  {
    title: "Frankfurtská polévka",
    description: "Paprikový základ, brambory a kolečka párků. Hotová za chvíli.",
    servings: 4,
    minutes: 25,
    tags: ["polevka", "klasika", "maso", "rychle"],
    ingredients: `4 párky
2 brambory
1 cibule
2 lžíce máslo
2 lžíce hladká mouka
1 lžíce sladká paprika
1 lžička kmín
100 ml smetana ke šlehání
sůl
pepř`,
    instructions: `Na másle zpěníme nadrobno nakrájenou cibuli, přidáme mouku a uděláme světlou jíšku.
Odstavíme, vmícháme papriku a zalijeme 1,2 litru vody, rozšleháme.
Přidáme brambory na kostičky a kmín, osolíme a vaříme 15 minut.
Přidáme párky na kolečka a 3 minuty povaříme.
Vmícháme smetanu a dochutíme solí a pepřem.`,
  },
  {
    title: "Rajská polévka s rýží",
    description: "Sladkokyselá polévka z rajčat se skořicí, s rýží.",
    servings: 4,
    minutes: 35,
    tags: ["polevka", "klasika", "bezmasa"],
    ingredients: `400 g loupaná rajčata
3 lžíce rajský protlak
1 cibule
2 lžíce máslo
2 lžíce hladká mouka
1 l vývar nebo voda
2 lžíce cukr
1 špetka skořice
60 g rýže
sůl`,
    instructions: `Rýži uvaříme zvlášť v osolené vodě.
Na másle zpěníme cibuli, přidáme mouku a uděláme světlou jíšku.
Přidáme rajčata a protlak, zalijeme vývarem a rozšleháme.
Vaříme 15 minut a rozmixujeme dohladka.
Dochutíme cukrem, solí a špetkou skořice. Do talířů dáme rýži a zalijeme polévkou.`,
  },
  {
    title: "Krupicová polévka s vejcem",
    description: "Jemná polévka z krupice zavařené do vývaru, babiččino jídlo pro nemocné.",
    servings: 4,
    minutes: 20,
    tags: ["polevka", "klasika", "bezmasa", "rychle"],
    ingredients: `1,2 l zeleninový vývar
4 lžíce dětská krupice
1 mrkev
1 lžíce máslo
1 vejce
1 špetka muškátový oříšek
sůl
petrželka`,
    instructions: `Mrkev nastrouháme a krátce ji podusíme na másle.
Zalijeme vývarem a přivedeme k varu.
Za stálého míchání sypeme krupici, aby se nesrazila do hrudek, a vaříme 8 minut.
Vlijeme rozšlehané vejce a necháme ho zatáhnout.
Dochutíme solí a muškátem a posypeme petrželkou.`,
  },
  {
    title: "Kroupová polévka s houbami",
    description: "Kroupy, sušené houby a kořenová zelenina, zahuštěné vlastním škrobem.",
    servings: 6,
    minutes: 60,
    tags: ["polevka", "klasika", "bezmasa"],
    ingredients: `100 g kroupy
20 g sušené houby
2 mrkve
1 petržel
1 brambora
1 cibule
2 lžíce máslo
2 stroužky česnek
1 lžička majoránka
sůl
pepř
petrželka`,
    instructions: `Houby namočíme na 30 minut do vlažné vody.
Kroupy propláchneme a vaříme v 1,5 litru osolené vody asi 30 minut.
Na másle zpěníme cibuli, přidáme mrkev a petržel na kostičky a krátce podusíme.
Ke kroupám přidáme podušenou zeleninu, brambor na kostičky a houby i s vodou a vaříme dalších 20 minut.
Dochutíme česnekem, majoránkou, solí a pepřem a posypeme petrželkou.`,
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
2 žloutky
1 lžička cukr
1 lžička kmín
sůl
4 plátky chleba`,
    instructions: `Na másle osmažíme kmín, přidáme mouku a uděláme světlou jíšku.
Zalijeme pivem, rozšleháme a 5 minut povaříme, aby vyprchala hořkost.
Přilijeme mléko a znovu přivedeme k varu.
Odstavíme, vmícháme žloutky rozšlehané s trochou polévky, už nevaříme.
Dochutíme solí a cukrem a podáváme s opečeným chlebem.`,
  },
  {
    title: "Slepičí polévka s játrovými knedlíčky",
    description: "Vývar ze slepice se zeleninou a malými knedlíčky z kuřecích jater.",
    servings: 6,
    minutes: 180,
    tags: ["polevka", "klasika", "maso"],
    ingredients: `1 slepice nebo polévkové kuře
2 mrkve
1 petržel
1/4 celeru
1 cibule
5 kuliček celého pepře
150 g kuřecí játra
1 vejce
60 g strouhanka
1 stroužek česnek
1 špetka majoránka
sůl
petrželka`,
    instructions: `Slepici zalijeme 3 litry studené vody, přivedeme k varu a sbíráme pěnu.
Přidáme opečenou rozpůlenou cibuli a pepř a táhneme na mírném ohni asi 2 a půl hodiny.
Poslední půlhodinu přidáme zeleninu, pak vývar přecedíme a osolíme. Maso obereme a vrátíme do polévky se zeleninou na kolečka.
Játra umeleme nebo najemno nasekáme a smícháme s vejcem, česnekem, majoránkou, solí a strouhankou na hustou hmotu.
Lžičkou ji vykrajujeme do vroucího vývaru a vaříme knedlíčky asi 5 minut.
Posypeme petrželkou a podáváme.`,
  },
  {
    title: "Hrachová polévka s osmaženým chlebem",
    description: "Hustá polévka ze žlutého hrachu s uzeným a kostičkami osmaženého chleba.",
    servings: 6,
    minutes: 90,
    tags: ["polevka", "klasika", "maso"],
    ingredients: `250 g loupaný žlutý hrách
150 g uzené maso
1 mrkev
1 cibule
2 lžíce sádlo
1 lžíce hladká mouka
2 stroužky česnek
1 lžička majoránka
4 plátky chleba
sůl
pepř`,
    instructions: `Hrách přes noc namočíme, pak ho scedíme.
Zalijeme ho 1,5 litrem vody, přidáme uzené a vaříme asi hodinu, až se rozvaří.
Na sádle zpěníme cibuli, přidáme mouku a uděláme jíšku, rozmícháme ji v polévce a přidáme mrkev na kostičky.
Vaříme 15 minut, uzené vyndáme, nakrájíme a vrátíme.
Dochutíme česnekem, majoránkou, solí a pepřem.
Chleba nakrájíme na kostky, osmažíme dokřupava a dáváme ho do talířů.`,
  },
  {
    title: "Drožďová polévka",
    description: "Levná polévka z droždí orestovaného na cibulce, s vejcem a pažitkou.",
    servings: 4,
    minutes: 20,
    tags: ["polevka", "klasika", "bezmasa", "rychle"],
    ingredients: `40 g droždí
1 cibule
2 lžíce máslo
1 mrkev
1 brambora
1,2 l voda
1 vejce
1 lžička kmín
sůl
pepř
pažitka`,
    instructions: `Na másle zpěníme nadrobno nakrájenou cibuli.
Přidáme rozdrobené droždí a za stálého míchání ho opékáme, až zhnědne a přestane pěnit.
Zalijeme vodou, přidáme kmín, nastrouhanou mrkev a brambor na drobné kostičky a vaříme 12 minut.
Vlijeme rozšlehané vejce a necháme ho zatáhnout.
Dochutíme solí a pepřem a posypeme pažitkou.`,
  },
  {
    title: "Květáková polévka",
    description: "Polévka z květáku zjemněná smetanou a žloutkem, s muškátem.",
    servings: 4,
    minutes: 35,
    tags: ["polevka", "klasika", "bezmasa"],
    ingredients: `1 květák
1 brambora
2 lžíce máslo
2 lžíce hladká mouka
1,2 l voda nebo zeleninový vývar
100 ml smetana ke šlehání
1 žloutek
1 špetka muškátový oříšek
sůl
pepř
petrželka`,
    instructions: `Květák rozebereme na malé růžičky, brambor nakrájíme na kostičky.
Na másle uděláme světlou jíšku, zalijeme vodou a rozšleháme dohladka.
Přidáme květák a brambor, osolíme a vaříme asi 15 minut, aby květák nebyl rozvařený.
Smetanu rozmícháme se žloutkem a vlijeme do odstavené polévky.
Dochutíme muškátem a pepřem a posypeme petrželkou.`,
  },
  {
    title: "Chlebová polévka",
    description: "Polévka ze starého chleba, cibule a česneku. Z toho, co zbylo ve spíži.",
    servings: 4,
    minutes: 30,
    tags: ["polevka", "klasika", "bezmasa", "rychle"],
    ingredients: `250 g starší žitný chléb
1 cibule
2 lžíce sádlo
1 lžička kmín
1,2 l voda nebo vývar
3 stroužky česnek
1 lžička majoránka
2 vejce
sůl
pepř`,
    instructions: `Chléb nakrájíme na kostky.
Na sádle orestujeme cibuli, přidáme kmín a polovinu chleba a chvíli opékáme.
Zalijeme vodou, osolíme a vaříme 15 minut, až se chléb rozvaří. Polévku rozšleháme metlou.
Vlijeme rozšlehaná vejce a necháme je zatáhnout.
Dochutíme česnekem, majoránkou a pepřem. Zbylý chléb opečeme nasucho a dáme navrch.`,
  },
  {
    title: "Vánoční rybí polévka",
    description: "Polévka z kapří hlavy a mlíčí s kořenovou zeleninou, na Štědrý den.",
    servings: 6,
    minutes: 90,
    tags: ["polevka", "klasika", "ryba"],
    ingredients: `1 kapří hlava
200 g kapří mlíčí nebo jikry
2 mrkve
1 petržel
1/4 celeru
1 cibule
5 kuliček celého pepře
3 kuličky nového koření
1 bobkový list
2 lžíce máslo
2 lžíce hladká mouka
1 špetka tymián
sůl
petrželka
osmažené kostičky chleba`,
    instructions: `Kapří hlavu zbavíme žaber, zalijeme 2 litry studené vody, přidáme koření a cibuli a vaříme na mírném ohni 40 minut.
Vývar přecedíme, z hlavy obereme maso.
Na másle uděláme světlou jíšku, zalijeme ji vývarem a rozšleháme.
Přidáme zeleninu nakrájenou na nudličky a vaříme 15 minut.
Přidáme mlíčí a obrané maso a vaříme ještě 5 minut.
Dochutíme solí a tymiánem a podáváme s petrželkou a osmaženým chlebem.`,
  },
  {
    title: "Játrová polévka s rýží",
    description: "Vývar s nastrouhanými hovězími játry a rýží, polévka z babiččiny kuchařky.",
    servings: 4,
    minutes: 40,
    tags: ["polevka", "klasika", "maso"],
    ingredients: `200 g hovězí játra
1 mrkev
1 petržel
1 cibule
2 lžíce máslo
1,2 l vývar
60 g rýže
1 stroužek česnek
1 lžička majoránka
sůl
pepř
petrželka`,
    instructions: `Rýži propláchneme a uvaříme zvlášť.
Na másle zpěníme cibuli, přidáme nastrouhanou mrkev a petržel a krátce podusíme.
Zalijeme vývarem a vaříme 10 minut.
Játra nastrouháme nahrubo nebo nasekáme a vmícháme do vroucí polévky, vaříme jen 5 minut.
Přidáme rýži, česnek a majoránku, teprve teď osolíme a opepříme. Posypeme petrželkou.`,
  },
  {
    title: "Kopřivová polévka",
    description: "Jarní polévka z mladých kopřiv s bramborem a vejcem.",
    servings: 4,
    minutes: 30,
    tags: ["polevka", "klasika", "bezmasa", "rychle"],
    ingredients: `100 g mladé kopřivy (vršky)
2 brambory
1 cibule
2 lžíce máslo
1 lžíce hladká mouka
1,2 l voda nebo vývar
100 ml smetana ke šlehání
2 vejce natvrdo
1 stroužek česnek
sůl
pepř`,
    instructions: `Kopřivy v rukavicích opláchneme a sesbíráme jen vršky s mladými lístky.
Na másle zpěníme cibuli, přidáme mouku a uděláme světlou jíšku, zalijeme vodou a rozšleháme.
Přidáme brambory na kostičky a vaříme 12 minut.
Přidáme nasekané kopřivy a vaříme jen 3 minuty, ať zůstanou zelené.
Vmícháme smetanu a česnek, dochutíme solí a pepřem. Do talířů dáme nakrájená vejce.`,
  },
  {
    title: "Krkonošské kyselo",
    description: "Horská polévka z chlebového kvasu s houbami a bramborem, navrch míchaná vajíčka. Žitný kvas je potřeba založit několik dní předem, do času přípravy se nepočítá.",
    servings: 4,
    minutes: 40,
    tags: ["polevka", "klasika", "bezmasa"],
    ingredients: `250 ml žitný kvas (chlebový)
20 g sušené houby
1 cibule
3 brambory
2 lžíce máslo
1 lžička kmín
4 vejce
200 ml mléko
sůl
pepř`,
    instructions: `Houby namočíme na 30 minut do vlažné vody.
Brambory oloupeme a uvaříme zvlášť v osolené vodě s kmínem.
Do 800 ml vody přidáme houby, přivedeme k varu a postupně vmícháme kvas, metlou rozšleháme a vaříme 10 minut.
Přilijeme mléko a znovu povaříme, dochutíme solí.
Na másle osmažíme cibuli a vmícháme ji do kysela.
Na pánvi uděláme míchaná vajíčka. Do talíře dáme brambor, zalijeme kyselem a navrch dáme vajíčka.`,
  },

  // ───────────── bez masa ─────────────
  {
    title: "Houbová omáčka s knedlíkem",
    description: "Smetanová omáčka z lesních hub s kmínem, k ní houskový knedlík.",
    servings: 4,
    minutes: 40,
    tags: ["obed", "klasika", "bezmasa"],
    ingredients: `500 g čerstvé houby (nebo 40 g sušených)
1 cibule
50 g máslo
2 lžíce hladká mouka
1 lžička kmín
200 ml smetana ke šlehání
1 lžíce ocet
sůl
pepř
petrželka
houskový knedlík`,
    instructions: `Houby očistíme a nakrájíme na plátky, sušené namočíme na 30 minut.
Na másle zpěníme nadrobno nakrájenou cibuli, přidáme houby a kmín a dusíme 15 minut.
Zaprášíme moukou, promícháme a zalijeme 500 ml vody, rozšleháme, aby nebyly hrudky.
Vaříme 10 minut, pak přilijeme smetanu a krátce provaříme.
Dochutíme solí, pepřem a kapkou octa, posypeme petrželkou a podáváme s knedlíkem.`,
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
4 vejce
sůl
pepř
800 g brambory`,
    instructions: `Brambory oloupeme a uvaříme v osolené vodě.
Na másle uděláme světlou jíšku a zalijeme ji mlékem, rozšleháme dohladka.
Přidáme rozmražený špenát a vaříme 10 minut za občasného míchání.
Dochutíme prolisovaným česnekem, solí a pepřem.
Na pánvi usmažíme volská oka a podáváme je na špenátu s bramborem.`,
  },
  {
    title: "Smažený květák s bramborem",
    description: "Růžičky květáku v trojobalu, vařené brambory a tatarka.",
    servings: 4,
    minutes: 45,
    tags: ["obed", "klasika", "bezmasa"],
    ingredients: `1 květák
2 vejce
100 g hladká mouka
150 g strouhanka
olej na smažení
sůl
800 g brambory
tatarská omáčka`,
    instructions: `Brambory oloupeme a uvaříme v osolené vodě.
Květák rozebereme na větší růžičky a povaříme 5 minut v osolené vodě, aby nebyl úplně měkký. Necháme okapat.
Růžičky obalíme v mouce, rozšlehaném vejci a strouhance.
Smažíme je na rozpáleném oleji asi 4 minuty dozlatova.
Necháme okapat na papíře a podáváme s bramborem a tatarkou.`,
  },
  {
    title: "Chlupaté knedlíky se zelím",
    description: "Knedlíky ze syrových brambor s dušeným zelím a smaženou cibulkou.",
    servings: 4,
    minutes: 70,
    tags: ["obed", "klasika", "bezmasa"],
    ingredients: `1 kg brambory
1 vejce
250 g hrubá mouka
1 lžička sůl
600 g kysané zelí
2 cibule
3 lžíce sádlo
1 lžička kmín
1 lžíce cukr`,
    instructions: `Na sádle zpěníme jednu cibuli, přidáme zelí, kmín a trochu vody a dusíme 30 minut, dochutíme cukrem a solí.
Brambory oloupeme, nastrouháme najemno a lehce vymačkáme vodu.
Přidáme vejce, sůl a mouku a zamícháme hustší těsto.
Mokrou lžící vykrajujeme knedlíčky do vroucí osolené vody a vaříme je asi 10 minut od vyplavání.
Druhou cibuli osmažíme na sádle dozlatova.
Knedlíky přelijeme cibulkou se sádlem a podáváme se zelím.`,
  },
  {
    title: "Zelné fleky",
    description: "Těstoviny s orestovaným bílým zelím, cibulí a pepřem. Lacině a sytě.",
    servings: 4,
    minutes: 35,
    tags: ["obed", "klasika", "bezmasa"],
    ingredients: `400 g fleky
1/2 bílého zelí
2 cibule
3 lžíce sádlo
1 lžička kmín
1 lžička cukr
sůl
pepř`,
    instructions: `Zelí nakrájíme na čtverečky asi jako fleky.
Na sádle orestujeme nadrobno nakrájenou cibuli dozlatova.
Přidáme zelí, kmín a cukr a opékáme za občasného míchání asi 15 minut, až zelí zezlátne a změkne.
Mezitím uvaříme fleky v osolené vodě a scedíme.
Smícháme je se zelím, hodně opepříme, dosolíme a ještě chvíli opékáme.`,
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
4 vejce natvrdo
sůl
800 g brambory`,
    instructions: `Brambory oloupeme a uvaříme v osolené vodě.
Luskům odstraníme konce a nakrájíme je na kousky dlouhé asi 3 cm.
Vaříme je v osolené vodě 10 minut, scedíme a vývar si necháme.
Na másle uděláme světlou jíšku a zalijeme ji 400 ml vývaru, rozšleháme a vaříme 5 minut.
Přidáme lusky a smetanu, provaříme a dochutíme octem, cukrem a solí. Vmícháme nasekaný kopr.
Podáváme s bramborem a vejci natvrdo.`,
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
1 cibule
80 g máslo
1 lžička kmín
sůl
pepř
kyška nebo podmáslí k pití`,
    instructions: `Brambory oloupeme, nakrájíme na půlky a uvaříme v osolené vodě s kmínem.
Tvaroh rozmícháme s mlékem, solí, pepřem a nasekanou pažitkou dohladka.
Cibuli nakrájíme nadrobno a na másle ji zpěníme dozlatova.
Brambory scedíme a přelijeme máslem s cibulkou.
Podáváme s tvarohem a sklenicí kyšky nebo podmáslí.`,
  },
  {
    title: "Houbová smaženice",
    description: "Čerstvé houby z lesa podušené na cibulce a zalité vejci. K chlebu.",
    servings: 4,
    minutes: 25,
    tags: ["obed", "klasika", "bezmasa", "rychle"],
    ingredients: `600 g čerstvé lesní houby
1 cibule
2 lžíce máslo
1 lžička kmín
6 vajec
sůl
pepř
pažitka
chleba`,
    instructions: `Houby očistíme a nakrájíme na plátky.
Na másle zpěníme nadrobno nakrájenou cibuli.
Přidáme houby a kmín a dusíme asi 15 minut, až se odpaří voda, kterou pustí.
Vlijeme rozšlehaná vejce a mícháme, dokud nezatuhnou.
Osolíme, opepříme, posypeme pažitkou a podáváme s chlebem.`,
  },
  {
    title: "Pohanková kaše s cibulkou",
    description: "Pohanka uvařená do sypka, smažená cibulka a sázené vejce.",
    servings: 4,
    minutes: 30,
    tags: ["obed", "klasika", "bezmasa", "rychle"],
    ingredients: `300 g pohanka lámanka
600 ml voda
2 cibule
3 lžíce sádlo nebo máslo
4 vejce
sůl
pepř
kyselé okurky`,
    instructions: `Pohanku propláchneme a nasypeme do vroucí osolené vody.
Vaříme 5 minut, pak přikryjeme, odstavíme a necháme 15 minut dojít.
Na sádle osmažíme cibuli nakrájenou na kolečka dozlatova.
Pohanku promícháme s polovinou cibulky a opepříme.
Na pánvi usmažíme volská oka, dáme je na kaši, přelijeme zbytkem cibulky a podáváme s okurkou.`,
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
4 vejce
800 g brambory`,
    instructions: `Brambory oloupeme a uvaříme v osolené vodě.
Mrkev nakrájíme na kostičky a dusíme ji na másle s trochou vody 10 minut.
Přidáme hrášek a dusíme dalších 5 minut.
Zaprášíme moukou, zalijeme mlékem a krátce provaříme, dochutíme cukrem a solí a posypeme petrželkou.
Usmažíme volská oka a podáváme je se zeleninou a bramborem.`,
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
1 vejce
1 lžíce cukr
1 špetka sůl
400 g borůvky
250 g tvaroh na posypání
moučkový cukr
100 g máslo`,
    instructions: `Droždí rozmícháme v trošce vlažného mléka s cukrem a necháme vzejít kvásek.
Smícháme mouku, sůl, vejce, zbytek mléka a kvásek a vypracujeme hladké vláčné těsto.
Necháme ho kynout přikryté asi 45 minut.
Těsto rozdělíme na 12 kousků, každý rozplácneme, dáme doprostřed lžíci borůvek a pečlivě uzavřeme.
Knedlíky necháme 15 minut dokynout na pomoučeném vále.
Vaříme je v osolené vodě pod pokličkou asi 6 minut, obrátíme a vaříme ještě 2 minuty. Hned je propíchneme vidličkou.
Podáváme posypané tvarohem a cukrem a přelité rozpuštěným máslem.`,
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
2 vejce
2 lžíce cukr
1 špetka sůl
olej nebo máslo na pečení
200 g švestková povidla
200 ml zakysaná smetana`,
    instructions: `Droždí rozmícháme v trošce vlažného mléka s lžičkou cukru a necháme vzejít.
Smícháme mouku, cukr, sůl, žloutky, zbytek mléka a kvásek na hustší hladké těsto.
Necháme kynout 30 minut, pak vmícháme sníh z bílků.
Lívanečník nebo pánev potřeme tukem a pečeme lívance po lžících z každé strany asi 2 minuty dozlatova.
Podáváme teplé s povidly a zakysanou smetanou.`,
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
    instructions: `Mléko s cukrem a špetkou soli přivedeme k varu.
Za stálého míchání do něj sypeme krupici tenkým proudem.
Vaříme na mírném ohni asi 5 minut, až kaše zhoustne. Pořád mícháme, ať se nepřipálí.
Kakao smícháme s moučkovým cukrem.
Kaši rozlijeme do talířů, posypeme kakaem a přelijeme rozpuštěným máslem.`,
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
3 jablka
3 lžíce cukr
1 lžička skořice
50 g máslo`,
    instructions: `Jáhly propláchneme horkou vodou, aby nebyly hořké.
Dáme je do mléka se špetkou soli, přivedeme k varu a vaříme na mírném ohni asi 20 minut za občasného míchání.
Jablka nakrájíme na kostičky a podusíme na polovině másla s cukrem a skořicí asi 5 minut.
Kaši přendáme do talířů a navrch dáme jablka.
Přelijeme zbytkem rozpuštěného másla a posypeme skořicí.`,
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
3 vejce
50 g máslo
2 jablka
200 g meruňky (kompotované nebo čerstvé)
1 balíček vanilkový cukr
1 lžička skořice`,
    instructions: `Rýži propláchneme a vaříme v mléce se solí asi 20 minut, až je měkká a krémová. Necháme trochu zchladnout.
Vmícháme máslo, žloutky, polovinu cukru a vanilkový cukr.
Polovinu rýže rozprostřeme do vymazaného pekáčku, navrch dáme plátky jablek se skořicí a meruňky.
Zakryjeme zbytkem rýže a pečeme na 180 °C asi 25 minut.
Z bílků a zbytku cukru ušleháme tuhý sníh, rozetřeme ho navrch a pečeme ještě 10 minut dozlatova.`,
  },
  {
    title: "Povidlové taštičky",
    description: "Taštičky z bramborového těsta plněné povidly, s mákem nebo perníkem a máslem.",
    servings: 4,
    minutes: 70,
    tags: ["obed", "klasika", "bezmasa", "sladke"],
    ingredients: `800 g brambory
1 vejce
250 g hrubá mouka
1 špetka sůl
250 g švestková povidla
100 g mletý mák
60 g moučkový cukr
100 g máslo`,
    instructions: `Brambory uvaříme ve slupce, oloupeme a vychladlé nastrouháme najemno.
Přidáme vejce, sůl a mouku a vypracujeme těsto, které se nelepí.
Těsto rozválíme na plát silný asi 3 mm a vykrajujeme kolečka o průměru asi 7 cm.
Na každé dáme lžičku povidel, přeložíme napůl a okraje pevně přimáčkneme.
Vaříme v osolené vodě asi 5 minut od vyplavání.
Podáváme posypané mákem s cukrem a přelité rozpuštěným máslem.`,
  },
  {
    title: "Palačinky s marmeládou",
    description: "Tenké palačinky z mléčného těsta, marmeláda a moučkový cukr.",
    servings: 4,
    minutes: 30,
    tags: ["obed", "klasika", "bezmasa", "sladke", "rychle"],
    ingredients: `250 g hladká mouka
500 ml mléko
2 vejce
1 špetka sůl
1 lžíce cukr
olej na pečení
200 g meruňková marmeláda
moučkový cukr`,
    instructions: `Mouku, mléko, vejce, sůl a cukr rozšleháme na řídké hladké těsto bez hrudek.
Necháme ho 10 minut odpočinout.
Pánev potřeme tenkou vrstvou oleje a rozehřejeme.
Nalijeme naběračku těsta, kroužením rozlijeme po celém dně a pečeme asi minutu z každé strany.
Palačinky potřeme marmeládou, srolujeme a posypeme moučkovým cukrem.`,
  },
  {
    title: "Císařský trhanec",
    description: "Nadýchaná omeleta roztrhaná vidličkou, s rozinkami a moučkovým cukrem.",
    servings: 4,
    minutes: 25,
    tags: ["obed", "bezmasa", "sladke", "rychle"],
    ingredients: `4 vejce
200 g hladká mouka
300 ml mléko
2 lžíce cukr
1 špetka sůl
50 g rozinky
50 g máslo
moučkový cukr
jablečná přesnídávka nebo kompot`,
    instructions: `Žloutky rozmícháme s mlékem, cukrem, solí a moukou na hladké těsto.
Z bílků ušleháme tuhý sníh a lehce ho vmícháme do těsta, přidáme rozinky.
Na pánvi rozpustíme polovinu másla, vlijeme těsto a pečeme na mírném ohni asi 5 minut, až spodek zezlátne.
Obrátíme po částech, přidáme zbytek másla a dvěma vidličkami trhanec roztrháme na kousky.
Opékáme ještě 3 minuty, posypeme moučkovým cukrem a podáváme s kompotem.`,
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
2 žloutky
60 g cukr
60 g máslo
1 špetka sůl
1 citron (kůra)
olej na smažení
200 g švestková povidla
250 g tvaroh
moučkový cukr`,
    instructions: `Droždí rozmícháme v trošce vlažného mléka s lžičkou cukru a necháme vzejít.
Smícháme mouku, cukr, sůl, žloutky, rozpuštěné máslo, citronovou kůru, mléko a kvásek a vypracujeme vláčné těsto.
Necháme kynout asi hodinu, až zdvojnásobí objem.
Těsto rozválíme na 1,5 cm, vykrajujeme kolečka a necháme je 20 minut dokynout.
Uprostřed každého uděláme prsty důlek a smažíme vdolky v oleji na 170 °C asi 2 minuty z každé strany.
Do důlku dáme povidla a tvaroh rozmíchaný s cukrem.`,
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
    instructions: `Brambory uvaříme ve slupce, oloupeme a ještě teplé prolisujeme nebo nastrouháme. Necháme vychladnout.
Přidáme sůl, sádlo a mouku a vypracujeme hladké těsto.
Rozdělíme ho na kousky a vyválíme tenké placky velké jako talířek.
Pečeme je nasucho na rozpálené plotně nebo pánvi asi minutu z každé strany, až se objeví hnědé puchýřky.
Horké placky potřeme rozpuštěným máslem, namažeme povidly, posypeme mákem s cukrem a přeložíme napůl.`,
  },
  {
    title: "Třešňová bublanina",
    description: "Letní piškotové těsto s třešněmi, teplé k obědu s mlékem nebo kakaem.",
    servings: 6,
    minutes: 50,
    tags: ["klasika", "bezmasa", "sladke"],
    ingredients: `4 vejce
150 g cukr
150 g polohrubá mouka
100 ml mléko
100 g máslo
1 lžička kypřicí prášek
1 balíček vanilkový cukr
500 g třešně
moučkový cukr`,
    instructions: `Třešně omyjeme a vypeckujeme.
Vejce vyšleháme s cukrem a vanilkovým cukrem do husté pěny.
Přimícháme rozpuštěné vychladlé máslo a mléko, pak lehce vmícháme mouku s kypřicím práškem.
Těsto rozetřeme na plech vyložený pečicím papírem a poklademe třešněmi.
Pečeme na 180 °C asi 30 minut, až je bublanina zlatá a špejle vyjde suchá.
Posypeme moučkovým cukrem a podáváme teplou.`,
  },
];
