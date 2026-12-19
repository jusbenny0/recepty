/**
 * Klasické české obědy a polévky pro seed (scripts/seed-obedy.ts).
 * Texty psané vlastními slovy (19. 12. 2026), ne převzaté z webů.
 *
 * Formát jako ve formuláři Receptáře:
 * - ingredients: jeden řádek = jedna surovina, „množství jednotka název“
 *   (parsuje src/lib/ingredients.ts, jednotky g, kg, ml, l, lžíce, lžička, stroužky…;
 *   kusy bez „ks“, skloňované podle počtu: „2 mrkve“, „8 vajec“)
 * - instructions: jeden řádek = jeden krok (režim vaření je dělí po řádcích), v 1. os. mn. č.
 * - tags bez diakritiky: obed, polevka, klasika, maso, bezmasa, ryba, sladke, nedele, rychle
 */
export interface SeedRecipe {
  title: string;
  description: string;
  servings: number;
  /** Celkový čas přípravy v minutách včetně kynutí a pečení, bez namáčení přes noc. */
  minutes?: number;
  tags: string[];
  ingredients: string;
  instructions: string;
}

export const OBEDY: SeedRecipe[] = [
  // ───────────── hovězí ─────────────
  {
    title: "Svíčková na smetaně",
    description: "Nedělní hovězí v zeleninové omáčce se smetanou, k tomu knedlík, brusinky a šlehačka.",
    servings: 6,
    minutes: 210,
    tags: ["obed", "klasika", "maso", "nedele"],
    ingredients: `1 kg hovězí zadní (válec nebo svíčková)
100 g slanina
2 mrkve
1 petržel
1/4 celeru
2 cibule
sádlo nebo olej na opečení
250 ml smetana ke šlehání
2 lžíce hladká mouka
1 lžička plnotučná hořčice
5 kuliček nového koření
2 bobkové listy
10 kuliček celého pepře
1 lžíce cukr
2 lžíce ocet
1 citron
sůl
pepř
houskový knedlík
brusinky
šlehačka`,
    instructions: `Maso očistíme, prošpikujeme proužky slaniny, osolíme a opepříme.
Zeleninu a cibuli nakrájíme na kostky a orestujeme na tuku dozlatova.
Maso ze všech stran zatáhneme na pánvi, přendáme na zeleninu do pekáče, přidáme koření, cukr, ocet a zalijeme vodou asi do poloviny masa.
Pečeme přikryté na 160 °C asi 2 a půl hodiny, maso občas obrátíme a podlijeme.
Měkké maso vyndáme, koření vylovíme a zeleninu s výpekem rozmixujeme dohladka.
Smetanu rozmícháme s moukou, vlijeme do omáčky a 10 minut provaříme. Dochutíme solí, cukrem, octem, citronem a hořčicí.
Maso nakrájíme na plátky a podáváme s knedlíkem, omáčkou, plátkem citronu, brusinkami a šlehačkou.`,
  },
  {
    title: "Hovězí guláš",
    description: "Hodně cibule, sladká paprika a čas. K tomu knedlík nebo chleba.",
    servings: 6,
    minutes: 150,
    tags: ["obed", "klasika", "maso"],
    ingredients: `1 kg hovězí kližka
800 g cibule
3 lžíce sádlo
3 lžíce sladká paprika
1 lžička pálivá paprika
2 lžíce rajský protlak
4 stroužky česnek
1 lžička mletý kmín
1 lžička majoránka
2 lžíce hladká mouka
sůl
pepř
houskový knedlík`,
    instructions: `Cibuli nakrájíme nadrobno a na sádle ji pomalu opékáme aspoň 20 minut, až je hnědá a měkká.
Přidáme maso nakrájené na kostky a necháme ho zatáhnout.
Stáhneme z plotny a vmícháme obě papriky a protlak, ať se papriky nespálí.
Zalijeme vodou, aby bylo maso skoro ponořené, přidáme kmín, sůl a pepř.
Dusíme pod pokličkou na mírném ohni asi 2 hodiny, podle potřeby podléváme.
Na konci přidáme prolisovaný česnek a majoránku. Když je guláš řídký, zahustíme ho moukou rozmíchanou ve studené vodě a 10 minut provaříme.`,
  },
  {
    title: "Španělský ptáček",
    description: "Hovězí závitky s vejcem, okurkou, párkem a slaninou v cibulové omáčce.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "klasika", "maso"],
    ingredients: `600 g hovězí kýta (4 plátky)
4 plátky anglická slanina
2 vejce natvrdo
2 kyselé okurky
2 párky
2 cibule
2 lžíce plnotučná hořčice
1 lžíce hladká mouka
2 lžíce sádlo
sůl
pepř
rýže nebo houskový knedlík`,
    instructions: `Plátky masa naklepeme, osolíme, opepříme a potřeme hořčicí.
Na každý plátek položíme slaninu, čtvrtku vejce, kousek okurky a půlku párku, zavineme a sepneme párátkem.
Závitky opečeme na sádle ze všech stran a vyndáme.
Na výpeku orestujeme nakrájenou cibuli, vrátíme maso a podlijeme vodou.
Dusíme pod pokličkou asi 1 a půl hodiny, až je maso měkké.
Závitky vyndáme, omáčku zaprášíme moukou, provaříme 5 minut a případně propasírujeme. Podáváme s rýží nebo knedlíkem.`,
  },
  {
    title: "Rajská omáčka s hovězím",
    description: "Sladkokyselá rajská z vařeného hovězího, ke knedlíku nebo těstovinám.",
    servings: 4,
    minutes: 150,
    tags: ["obed", "klasika", "maso"],
    ingredients: `600 g hovězí plec
800 g loupaná rajčata
2 lžíce rajský protlak
1 cibule
1 mrkev
2 lžíce máslo
2 lžíce hladká mouka
3 lžíce cukr
1 lžíce ocet
5 kuliček nového koření
1 bobkový list
skořice (kousek kůry)
sůl
houskový knedlík`,
    instructions: `Maso vaříme v osolené vodě s mrkví asi 2 hodiny doměkka, vývar si necháme.
Na másle zpěníme nakrájenou cibuli, přidáme mouku a uděláme světlou jíšku.
Přidáme rajčata a protlak, zalijeme půl litrem vývaru a rozmícháme.
Vhodíme nové koření, bobkový list a skořici a vaříme 20 minut.
Koření vylovíme a omáčku rozmixujeme. Dochutíme cukrem, octem a solí, má být zároveň sladká i kyselá.
Maso nakrájíme na plátky, prohřejeme v omáčce a podáváme s knedlíkem.`,
  },
  {
    title: "Znojemská pečeně",
    description: "Hovězí plátky v omáčce s kyselými okurkami. K tomu rýže.",
    servings: 4,
    minutes: 110,
    tags: ["obed", "klasika", "maso"],
    ingredients: `600 g hovězí kýta (4 plátky)
1 cibule
4 kyselé okurky
100 ml nálev z okurek
2 lžíce hladká mouka
2 lžíce olej
1 lžička plnotučná hořčice
sůl
pepř
rýže`,
    instructions: `Plátky naklepeme, osolíme, opepříme a jednu stranu obalíme v mouce.
Opečeme je na oleji z obou stran a vyndáme.
Na výpeku orestujeme cibuli, vrátíme maso, podlijeme vodou a dusíme asi hodinu a půl.
Maso vyndáme, omáčku zahustíme zbytkem mouky rozmíchané ve vodě a provaříme.
Přidáme okurky nakrájené na nudličky, hořčici a trochu nálevu, ať je omáčka příjemně kyselá. Vrátíme maso a podáváme s rýží.`,
  },
  {
    title: "Hovězí s křenovou omáčkou",
    description: "Vařené hovězí s jemnou smetanovou omáčkou s křenem.",
    servings: 4,
    minutes: 150,
    tags: ["obed", "klasika", "maso"],
    ingredients: `800 g hovězí hrudí
1 mrkev
1 petržel
1 cibule
2 lžíce máslo
2 lžíce hladká mouka
200 ml smetana ke šlehání
3 lžíce strouhaný křen
1 lžička cukr
sůl
houskový knedlík nebo brambory`,
    instructions: `Maso vaříme se zeleninou a cibulí v osolené vodě asi 2 hodiny doměkka.
Z másla a mouky uděláme světlou jíšku a rozmícháme ji s půl litrem vývaru.
Vaříme 10 minut, pak přilijeme smetanu a znovu provaříme.
Odstavíme a vmícháme křen, dochutíme solí a cukrem. Křen už nevaříme, ztratil by ostrost.
Podáváme s plátky masa a knedlíkem nebo bramborem.`,
  },

  // ───────────── vepřové ─────────────
  {
    title: "Vepřo knedlo zelo",
    description: "Pečený vepřový bůček nebo plec s kmínem, dušené zelí a houskový knedlík.",
    servings: 6,
    minutes: 150,
    tags: ["obed", "klasika", "maso", "nedele"],
    ingredients: `1 kg vepřová plec nebo bůček
2 cibule
1 lžíce kmín
4 stroužky česnek
2 lžíce sádlo
800 g kysané zelí
1 lžíce cukr
2 lžíce hladká mouka
sůl
houskový nebo bramborový knedlík`,
    instructions: `Maso osolíme, posypeme kmínem a potřeme prolisovaným česnekem.
Dáme ho do pekáče na kolečka cibule, podlijeme trochou vody a pečeme přikryté na 170 °C asi hodinu a půl.
Odkryjeme a dopékáme ještě 30 minut, ať kůrka zezlátne. Mezitím přeléváme výpekem.
Na sádle zpěníme zbytek cibule, přidáme zelí, kmín, trochu vody a dusíme 30 minut.
Zelí dochutíme cukrem a solí a zahustíme moukou rozmíchanou ve vodě.
Maso nakrájíme a podáváme se zelím, knedlíkem a výpekem.`,
  },
  {
    title: "Vepřový řízek s bramborovým salátem",
    description: "Tenký smažený řízek a salát s majonézou, jak se dělá k Vánocům i v neděli.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "klasika", "maso"],
    ingredients: `600 g vepřová kotleta bez kosti
2 vejce
100 g hladká mouka
150 g strouhanka
sádlo nebo olej na smažení
1 kg brambory na salát
2 kyselé okurky
1 cibule
1 mrkev
150 g majonéza
1 lžíce plnotučná hořčice
sůl
pepř
citron`,
    instructions: `Brambory uvaříme ve slupce, vychladlé oloupeme a nakrájíme na kostky. Mrkev uvaříme a nakrájíme taky.
Přidáme nakrájenou okurku a cibuli, majonézu, hořčici, trochu okurkového nálevu, sůl a pepř. Salát necháme odležet aspoň hodinu.
Maso nakrájíme na plátky a naklepeme hodně natenko, osolíme a opepříme.
Obalíme ho v mouce, rozšlehaném vejci a strouhance.
Smažíme na rozpáleném tuku asi 3 minuty z každé strany dozlatova a necháme okapat na papíře.
Podáváme se salátem a plátkem citronu.`,
  },
  {
    title: "Segedínský guláš",
    description: "Vepřové s kysaným zelím, paprikou a smetanou. K tomu knedlík.",
    servings: 4,
    minutes: 100,
    tags: ["obed", "klasika", "maso"],
    ingredients: `600 g vepřová plec
500 g kysané zelí
2 cibule
2 lžíce sádlo
1 lžíce sladká paprika
1 lžička kmín
200 ml zakysaná smetana
2 lžíce hladká mouka
sůl
pepř
houskový knedlík`,
    instructions: `Na sádle orestujeme cibuli dozlatova, přidáme maso na kostky a necháme ho zatáhnout.
Odstavíme, vmícháme papriku, zalijeme vodou, přidáme kmín, sůl a pepř a dusíme 40 minut.
Přidáme zelí, podlijeme a dusíme dalších 40 minut, až je maso měkké.
Smetanu rozmícháme s moukou a trochou vody, vlijeme do guláše a 5 minut provaříme.
Podáváme s knedlíkem.`,
  },
  {
    title: "Vepřová pečeně se špenátem a knedlíkem",
    description: "Pečená krkovice, krémový špenát a bramborový knedlík.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "klasika", "maso"],
    ingredients: `800 g vepřová krkovice
1 cibule
1 lžička kmín
450 g mražený listový špenát
3 stroužky česnek
2 lžíce máslo
2 lžíce hladká mouka
200 ml mléko
sůl
pepř
bramborový knedlík`,
    instructions: `Maso osolíme, opepříme, posypeme kmínem a pečeme v pekáči na cibuli s trochou vody na 170 °C asi hodinu a půl, občas ho přelijeme výpekem.
Na másle uděláme světlou jíšku, zalijeme mlékem a rozmícháme dohladka.
Přidáme rozmražený špenát a vaříme 10 minut.
Dochutíme solí a prolisovaným česnekem.
Maso nakrájíme a podáváme se špenátem, knedlíkem a výpekem.`,
  },
  {
    title: "Krkovice na pivu",
    description: "Pečená krkovice s cibulí a tmavým pivem, k tomu brambory nebo chleba.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "maso"],
    ingredients: `1 kg vepřová krkovice v kuse
3 cibule
500 ml tmavé pivo
4 stroužky česnek
1 lžíce plnotučná hořčice
1 lžička kmín
sůl
pepř
vařené brambory`,
    instructions: `Maso potřeme hořčicí a česnekem, osolíme, opepříme a posypeme kmínem. Ideálně ho necháme přes noc v lednici.
Cibuli nakrájíme na měsíčky a rozložíme do pekáče, maso položíme navrch.
Zalijeme polovinou piva a pečeme přikryté na 170 °C hodinu.
Přilijeme zbytek piva, odkryjeme a pečeme ještě 40 minut, občas přelijeme.
Nakrájíme na plátky a podáváme s bramborem a cibulovou šťávou.`,
  },
  {
    title: "Vepřové na žampionech",
    description: "Rychlé vepřové nudličky se žampiony a smetanou. K rýži.",
    servings: 4,
    minutes: 30,
    tags: ["obed", "maso", "rychle"],
    ingredients: `500 g vepřová kýta
300 g žampiony
1 cibule
2 lžíce olej
150 ml smetana na vaření
1 lžíce hladká mouka
1 lžička sladká paprika
sůl
pepř
petrželka
rýže`,
    instructions: `Maso nakrájíme na nudličky, osolíme a opepříme.
Na rozpáleném oleji ho rychle opečeme a vyndáme.
Na stejné pánvi orestujeme cibuli a nakrájené žampiony, až pustí vodu a zase ji odpaří.
Vrátíme maso, posypeme moukou a paprikou, zalijeme trochou vody a 10 minut dusíme.
Přilijeme smetanu, provaříme a dochutíme. Posypeme petrželkou a podáváme s rýží.`,
  },
  {
    title: "Sekaná s bramborovou kaší",
    description: "Pečená sekaná z mletého masa s vejcem uprostřed a máslová kaše.",
    servings: 6,
    minutes: 90,
    tags: ["obed", "klasika", "maso"],
    ingredients: `800 g mleté maso (půl vepřové, půl hovězí)
2 rohlíky
100 ml mléko
2 vejce
3 vejce natvrdo
1 cibule
3 stroužky česnek
1 lžička majoránka
1 lžíce plnotučná hořčice
sůl
pepř
1 kg brambory
50 g máslo
200 ml mléko na kaši
kyselé okurky k podávání`,
    instructions: `Rohlíky nakrájíme a namočíme v mléce.
Smícháme maso, rohlíky, syrová vejce, nadrobno nakrájenou cibuli, česnek, majoránku, hořčici, sůl a pepř. Dobře to propracujeme rukama.
Na plechu s pečicím papírem vytvarujeme šišku a doprostřed zatlačíme vejce natvrdo.
Pečeme na 180 °C asi hodinu, v polovině podlijeme trochou vody.
Brambory uvaříme v osolené vodě, scedíme, přidáme máslo a teplé mléko a rozmačkáme dohladka.
Sekanou nakrájíme a podáváme s kaší a okurkou.`,
  },
  {
    title: "Karbanátky s bramborovou kaší",
    description: "Smažené placičky z mletého masa. Teplé k obědu, studené na cestu.",
    servings: 4,
    minutes: 50,
    tags: ["obed", "klasika", "maso"],
    ingredients: `500 g mleté vepřové maso
1 rohlík
1 vejce
1 cibule
2 stroužky česnek
1 lžička majoránka
strouhanka na obalení
olej na smažení
sůl
pepř
1 kg brambory
50 g máslo
200 ml mléko
kyselé okurky k podávání`,
    instructions: `Rohlík namočíme ve vodě a vymačkáme.
Smícháme maso, rohlík, vejce, nastrouhanou cibuli, česnek, majoránku, sůl a pepř.
Mokrýma rukama vytvarujeme placičky a obalíme je ve strouhance.
Smažíme je na oleji asi 4 minuty z každé strany, až jsou propečené.
Brambory uvaříme, scedíme a rozmačkáme s máslem a teplým mlékem. Podáváme s okurkou.`,
  },
  {
    title: "Plněné papriky v rajské omáčce",
    description: "Papriky plněné masem s rýží, vařené v rajské. Ke knedlíku nebo brambor.",
    servings: 4,
    minutes: 90,
    tags: ["obed", "klasika", "maso"],
    ingredients: `8 zelených paprik
500 g mleté maso
100 g rýže
1 vejce
1 cibule
800 g loupaná rajčata
2 lžíce rajský protlak
2 lžíce máslo
2 lžíce hladká mouka
3 lžíce cukr
1 lžíce ocet
sůl
pepř
houskový knedlík`,
    instructions: `Rýži uvaříme do poloviny a necháme vychladnout.
Smícháme maso, rýži, vejce, nadrobno nakrájenou cibuli, sůl a pepř.
Paprikám odřízneme vršky, vybereme semínka a naplníme je masem.
Z másla a mouky uděláme jíšku, přidáme rajčata, protlak a 700 ml vody a rozmixujeme.
Papriky položíme do omáčky, přikryjeme a vaříme na mírném ohni 50 minut.
Omáčku dochutíme cukrem, octem a solí. Podáváme s knedlíkem.`,
  },
  {
    title: "Šunkofleky",
    description: "Zapečené těstoviny s uzeným masem a vejci. Rychlý oběd ze spíže.",
    servings: 4,
    minutes: 45,
    tags: ["obed", "klasika", "maso"],
    ingredients: `400 g fleky nebo kolínka
300 g uzené maso nebo šunka
1 cibule
4 vejce
200 ml mléko
2 lžíce máslo
sůl
pepř
muškátový oříšek
kyselé okurky k podávání`,
    instructions: `Těstoviny uvaříme v osolené vodě o minutu kratší, než píše obal, a scedíme.
Na másle orestujeme cibuli a přidáme maso nakrájené na kostičky.
Smícháme těstoviny s masem a dáme je do vymazaného pekáčku.
Vejce rozšleháme s mlékem, solí, pepřem a špetkou muškátu a zalijeme jimi těstoviny.
Pečeme na 190 °C asi 25 minut, až vejce ztuhnou a vršek zezlátne. Podáváme s okurkou.`,
  },
  {
    title: "Francouzské brambory",
    description: "Vrstvy brambor, uzeného a vajec zapečené pod smetanou.",
    servings: 4,
    minutes: 75,
    tags: ["obed", "klasika", "maso"],
    ingredients: `1 kg brambory
300 g uzené maso
1 cibule
5 vajec natvrdo
250 ml mléko
2 vejce
100 g strouhaný sýr
máslo
sůl
pepř
kyselé okurky k podávání`,
    instructions: `Brambory uvaříme ve slupce, oloupeme a nakrájíme na kolečka.
Uzené nakrájíme na kostičky a orestujeme s cibulí, vejce natvrdo nakrájíme na plátky.
Do vymazaného pekáče vrstvíme brambory, maso a vejce, každou vrstvu lehce osolíme.
Mléko rozšleháme s vejci a zalijeme tím celý pekáč.
Posypeme sýrem a pečeme na 190 °C asi 30 minut dozlatova. Podáváme s kyselou okurkou.`,
  },
  {
    title: "Bramborový guláš s klobásou",
    description: "Hustý guláš z brambor s cibulí, paprikou a klobásou.",
    servings: 4,
    minutes: 40,
    tags: ["obed", "klasika", "maso"],
    ingredients: `1 kg brambory
2 cibule
200 g klobása
2 lžíce sádlo
2 lžíce sladká paprika
1 lžička kmín
1 lžička majoránka
3 stroužky česnek
sůl
pepř`,
    instructions: `Na sádle orestujeme nakrájenou cibuli dozlatova.
Přidáme klobásu na kolečka a chvíli opékáme.
Odstavíme, vmícháme papriku a hned přidáme brambory na kostky.
Zalijeme vodou, aby byly brambory skoro ponořené, přidáme kmín a sůl a vaříme asi 25 minut.
Část brambor rozmačkáme vařečkou, ať guláš zhoustne. Na konci přidáme česnek a majoránku.`,
  },
  {
    title: "Játra na cibulce s rýží",
    description: "Rychlá vepřová játra na cibuli. Solí se až na konci, jinak ztvrdnou.",
    servings: 4,
    minutes: 25,
    tags: ["obed", "maso", "rychle"],
    ingredients: `500 g vepřová játra
2 cibule
2 lžíce sádlo
1 lžíce hladká mouka
1 lžička majoránka
sůl
pepř
rýže`,
    instructions: `Játra očistíme a nakrájíme na nudličky.
Na sádle orestujeme cibuli dozlatova.
Přidáme játra a za stálého míchání je opékáme asi 5 minut.
Posypeme moukou, podlijeme trochou vody a provaříme 2 minuty.
Až na konci osolíme, opepříme a přidáme majoránku. Podáváme s rýží.`,
  },

  // ───────────── drůbež ─────────────
  {
    title: "Kuře na paprice",
    description: "Kuřecí stehna v paprikové omáčce se smetanou. K tomu těstoviny nebo knedlík.",
    servings: 4,
    minutes: 70,
    tags: ["obed", "klasika", "maso"],
    ingredients: `4 kuřecí stehna
2 cibule
2 lžíce máslo
2 lžíce sladká paprika
200 ml zakysaná smetana
100 ml smetana ke šlehání
2 lžíce hladká mouka
sůl
pepř
těstoviny nebo houskový knedlík`,
    instructions: `Stehna osolíme, opečeme na másle z obou stran a vyndáme.
Na výpeku orestujeme cibuli dozlatova, odstavíme a vmícháme papriku.
Vrátíme maso, podlijeme vodou a dusíme pod pokličkou asi 45 minut.
Maso vyndáme, obě smetany rozmícháme s moukou, vlijeme do omáčky a 5 minut provaříme.
Omáčku dochutíme a vrátíme do ní maso. Podáváme s těstovinami nebo knedlíkem.`,
  },
  {
    title: "Pečené kuře s nádivkou",
    description: "Celé kuře s bylinkovou nádivkou z rohlíků, k tomu brambory.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "klasika", "maso", "nedele"],
    ingredients: `1 kuře (asi 1,5 kg)
4 rohlíky
200 ml mléko
2 vejce
50 g máslo
1 svazek petrželka
1 špetka muškátový oříšek
sůl
pepř
1 lžička kmín
vařené brambory`,
    instructions: `Kuře omyjeme, osolíme zevnitř i zvenku a posypeme kmínem.
Rohlíky nakrájíme na kostičky a zalijeme mlékem rozšlehaným s vejci.
Přidáme rozpuštěné máslo, nasekanou petrželku, sůl a muškát a promícháme.
Nádivkou naplníme kuře a zbytek dáme do vymazané misky vedle.
Pečeme na 180 °C asi hodinu a půl, občas přelijeme výpekem a podlijeme vodou.
Kuře rozporcujeme a podáváme s nádivkou a bramborem.`,
  },
  {
    title: "Pečená kachna se zelím a knedlíkem",
    description: "Sváteční kachna s kmínem, červené zelí a knedlík.",
    servings: 6,
    minutes: 210,
    tags: ["obed", "klasika", "maso", "nedele"],
    ingredients: `1 kachna (asi 2,5 kg)
1 lžíce kmín
2 jablka
2 cibule
1 červené zelí
2 lžíce cukr
3 lžíce ocet
2 lžíce sádlo
sůl
houskový nebo bramborový knedlík`,
    instructions: `Kachnu osolíme zevnitř i zvenku, posypeme kmínem a do břicha dáme jablko na čtvrtky.
Položíme ji prsy dolů do pekáče, podlijeme vodou a pečeme přikrytou na 160 °C asi 2 hodiny.
Obrátíme ji prsy nahoru, odkryjeme a pečeme ještě hodinu na 180 °C, přeléváme výpekem, ať je kůže křupavá.
Zelí nakrouháme, na sádle orestujeme cibuli, přidáme zelí, druhé jablko, cukr, ocet a trochu vody.
Zelí dusíme asi 40 minut a dochutíme, má být sladkokyselé.
Kachnu porcujeme a podáváme se zelím, knedlíkem a výpekem.`,
  },

  // ───────────── ryby ─────────────
  {
    title: "Smažený kapr s bramborovým salátem",
    description: "Kapr v trojobalu a bramborový salát. Nejen na Štědrý den.",
    servings: 4,
    minutes: 50,
    tags: ["obed", "klasika", "ryba"],
    ingredients: `4 porce kapra
2 vejce
100 g hladká mouka
150 g strouhanka
olej na smažení
1 citron
sůl
bramborový salát`,
    instructions: `Porce kapra omyjeme, osušíme a nařízneme kůži, ať se při smažení nekroutí.
Osolíme a necháme 20 minut odpočinout.
Obalíme v mouce, rozšlehaném vejci a strouhance.
Smažíme na oleji asi 5 minut z každé strany dozlatova.
Necháme okapat na papíře a podáváme s citronem a bramborovým salátem.`,
  },
  {
    title: "Pstruh na másle s bramborem",
    description: "Celý pstruh pečený s máslem a petrželkou. Hotovo do půl hodiny.",
    servings: 4,
    minutes: 30,
    tags: ["obed", "ryba", "rychle"],
    ingredients: `4 pstruhy
80 g máslo
1 citron
1 svazek petrželka
2 stroužky česnek
sůl
pepř
800 g brambory`,
    instructions: `Brambory oloupeme a uvaříme v osolené vodě.
Pstruhy omyjeme, osušíme, osolíme zevnitř i zvenku a do břicha dáme plátek citronu a petrželku.
Položíme je do pekáče a rozložíme na ně kousky másla s česnekem.
Pečeme na 200 °C asi 20 minut, v polovině je přelijeme máslem.
Podáváme s bramborem, přelité máslem z pekáče a posypané petrželkou.`,
  },

  // ───────────── bez masa ─────────────
  {
    title: "Koprová omáčka s vejcem",
    description: "Hustá smetanová omáčka s čerstvým koprem, k ní vejce natvrdo a knedlík nebo brambory.",
    servings: 4,
    minutes: 30,
    tags: ["obed", "klasika", "bezmasa", "rychle"],
    ingredients: `1 svazek čerstvý kopr
250 ml smetana ke šlehání
400 ml mléko
3 lžíce hladká mouka
2 lžíce máslo
8 vajec
1 lžička cukr
1 lžíce ocet
sůl
brambory nebo houskový knedlík`,
    instructions: `Vejce uvaříme natvrdo, asi 10 minut, a oloupeme.
Na másle uděláme světlou jíšku a za stálého míchání ji postupně zalijeme mlékem.
Vaříme 10 minut, až omáčka zhoustne a ztratí moučnou chuť.
Přilijeme smetanu, provaříme a dochutíme solí, cukrem a octem.
Odstavíme a vmícháme nasekaný kopr.
Podáváme s rozpůlenými vejci a s bramborem nebo knedlíkem.`,
  },
  {
    title: "Smažený sýr s hranolky",
    description: "Eidam v trojobalu, tatarka a hranolky nebo vařené brambory.",
    servings: 4,
    minutes: 30,
    tags: ["obed", "klasika", "bezmasa", "rychle"],
    ingredients: `4 plátky eidam (asi 500 g, 1,5 cm silné)
2 vejce
100 g hladká mouka
150 g strouhanka
olej na smažení
tatarská omáčka
hranolky nebo vařené brambory`,
    instructions: `Sýr obalíme v mouce, vejci a strouhance, pak ještě jednou ve vejci a strouhance. Dvojitý obal nepustí sýr ven.
Obalený sýr necháme 15 minut v lednici.
Smažíme ho na rozpáleném oleji asi minutu a půl z každé strany, jen dozlatova.
Necháme okapat a hned podáváme s tatarkou a hranolky.`,
  },
  {
    title: "Bramboráky",
    description: "Placky ze syrových brambor s česnekem a majoránkou, smažené na sádle.",
    servings: 4,
    minutes: 45,
    tags: ["obed", "klasika", "bezmasa"],
    ingredients: `1 kg brambory
2 vejce
4 stroužky česnek
4 lžíce hladká mouka
1 lžíce majoránka
1 lžička kmín
sůl
pepř
sádlo na smažení`,
    instructions: `Brambory oloupeme, nastrouháme najemno a vymačkáme z nich vodu.
Přidáme vejce, prolisovaný česnek, majoránku, kmín, sůl, pepř a tolik mouky, aby těsto drželo.
Na rozpáleném sádle roztíráme lžící tenké placky.
Smažíme je asi 3 minuty z každé strany, až jsou okraje křupavé.
Necháme okapat na papíře a podáváme hned, třeba s kysaným zelím.`,
  },
  {
    title: "Houbový kuba",
    description: "Kroupy se sušenými houbami, česnekem a majoránkou. Zapečené na sádle.",
    servings: 4,
    minutes: 90,
    tags: ["obed", "klasika", "bezmasa"],
    ingredients: `300 g kroupy
30 g sušené houby
2 cibule
4 stroužky česnek
3 lžíce sádlo
1 lžíce majoránka
1 lžička kmín
sůl
pepř
kyselé okurky k podávání`,
    instructions: `Kroupy přes noc namočíme. Houby namočíme do vlažné vody na 30 minut.
Kroupy uvaříme v osolené vodě s kmínem doměkka, asi 40 minut, a scedíme.
Na sádle orestujeme cibuli, přidáme houby i s trochou vody a 10 minut dusíme.
Smícháme s kroupami, česnekem, majoránkou, solí a pepřem.
Dáme do vymazaného pekáčku a pečeme na 190 °C asi 20 minut, ať se vršek opeče. Podáváme s okurkou.`,
  },
  {
    title: "Čočka na kyselo s vejcem",
    description: "Čočka s cibulí a octem, sázené vejce a kyselá okurka.",
    servings: 4,
    minutes: 45,
    tags: ["obed", "klasika", "bezmasa"],
    ingredients: `300 g hnědá čočka
1 cibule
2 lžíce máslo
2 lžíce hladká mouka
2 lžíce ocet
1 lžička cukr
1 bobkový list
4 vejce
olej na smažení vajec
sůl
pepř
kyselé okurky
chleba`,
    instructions: `Čočku propláchneme a vaříme s bobkovým listem asi 30 minut doměkka. Solí se až na konci.
Na másle zpěníme nadrobno nakrájenou cibuli, přidáme mouku a uděláme jíšku.
Jíšku vmícháme do čočky a 10 minut provaříme.
Dochutíme octem, cukrem, solí a pepřem.
Na pánvi usmažíme volská oka a podáváme je na čočce s okurkou a chlebem.`,
  },
  {
    title: "Hrachová kaše s cibulkou",
    description: "Hustá kaše ze žlutého hrachu, osmažená cibulka a okurka.",
    servings: 4,
    minutes: 80,
    tags: ["obed", "klasika", "bezmasa"],
    ingredients: `400 g loupaný žlutý hrách
2 cibule
3 lžíce sádlo
2 stroužky česnek
1 lžička majoránka
sůl
pepř
kyselé okurky
chleba`,
    instructions: `Hrách přes noc namočíme do studené vody.
Scedíme ho, zalijeme čerstvou vodou a vaříme asi hodinu doměkka, až se rozpadá. Osolíme až na konci.
Rozšleháme nebo prolisujeme ho na kaši a přidáme česnek a majoránku.
Na sádle osmažíme cibuli na kolečka dozlatova.
Kaši rozdělíme na talíře, přelijeme cibulkou se sádlem a podáváme s okurkou a chlebem.`,
  },
  {
    title: "Lečo s vejci",
    description: "Paprika, rajčata a cibule podušené dohromady, na konci vejce.",
    servings: 4,
    minutes: 30,
    tags: ["obed", "bezmasa", "rychle"],
    ingredients: `6 barevných paprik
4 rajčata
2 cibule
4 vejce
3 lžíce olej
1 lžička sladká paprika
sůl
pepř
chleba nebo brambory`,
    instructions: `Na oleji orestujeme nakrájenou cibuli doměkka.
Přidáme papriky na proužky a 10 minut dusíme.
Přidáme rajčata na kostky, mletou papriku, sůl a pepř a dusíme dalších 10 minut.
Vlijeme rozšlehaná vejce a mícháme, dokud nezatuhnou.
Podáváme s chlebem nebo bramborem.`,
  },
  {
    title: "Kapustové karbanátky",
    description: "Placičky z kapusty a brambor s česnekem. Levné a dobré i druhý den.",
    servings: 4,
    minutes: 60,
    tags: ["obed", "bezmasa"],
    ingredients: `1/2 kapusty
500 g brambory
2 vejce
3 stroužky česnek
1 lžička majoránka
4 lžíce strouhanka
strouhanka na obalení
olej na smažení
sůl
pepř
bramborová kaše nebo salát k podávání`,
    instructions: `Kapustu nakrájíme nadrobno a 5 minut povaříme v osolené vodě, pak ji vymačkáme.
Brambory uvaříme ve slupce, oloupeme a nastrouháme.
Smícháme kapustu, brambory, vejce, česnek, majoránku, sůl, pepř a strouhanku.
Vytvarujeme placičky a obalíme je ve strouhance.
Smažíme je na oleji asi 3 minuty z každé strany. Podáváme s bramborovou kaší nebo salátem.`,
  },

  // ───────────── sladké obědy ─────────────
  {
    title: "Švestkové knedlíky",
    description: "Tvarohové těsto, celé švestky, tvaroh, cukr a rozpuštěné máslo.",
    servings: 4,
    minutes: 50,
    tags: ["obed", "klasika", "bezmasa", "sladke"],
    ingredients: `250 g tučný tvaroh
1 vejce
200 g polohrubá mouka
1 špetka sůl
500 g švestky
250 g tvaroh na posypání
moučkový cukr
100 g máslo`,
    instructions: `Smícháme tvaroh, vejce, sůl a mouku a vypracujeme hladké těsto, které se nelepí.
Těsto rozválíme na plát asi půl centimetru silný a nakrájíme na čtverce.
Do každého čtverce zabalíme švestku a dobře ho uzavřeme.
Vaříme v osolené vodě asi 6 minut od chvíle, kdy vyplavou.
Podáváme posypané tvarohem a cukrem a přelité rozpuštěným máslem.`,
  },
  {
    title: "Žemlovka s jablky",
    description: "Rohlíky namočené v mléce, jablka se skořicí, nahoře sníh.",
    servings: 4,
    minutes: 60,
    tags: ["obed", "klasika", "bezmasa", "sladke"],
    ingredients: `6 rohlíků (starších)
500 ml mléko
3 vejce (2 žloutky a 1 celé vejce do mléka, 2 bílky na sníh)
4 jablka
100 g cukr
1 lžička skořice
50 g rozinky
50 g máslo`,
    instructions: `Rohlíky nakrájíme na kolečka.
Mléko rozšleháme se 2 žloutky, 1 celým vejcem a polovinou cukru a rohlíky v tom namočíme.
Jablka nastrouháme a smícháme se skořicí, rozinkami a trochou cukru.
Do vymazaného pekáčku vrstvíme rohlíky a jablka, nahoře rohlíky. Navrch dáme kousky másla.
Pečeme na 180 °C asi 30 minut.
Ze 2 bílků a zbytku cukru ušleháme sníh, rozetřeme ho navrch a pečeme ještě 10 minut, až zezlátne.`,
  },
  {
    title: "Buchtičky se šodó",
    description: "Malé kynuté buchtičky zalité vanilkovým krémem. Jako ve školní jídelně.",
    servings: 4,
    minutes: 150,
    tags: ["obed", "klasika", "bezmasa", "sladke"],
    ingredients: `500 g polohrubá mouka
250 ml mléko
20 g droždí
80 g cukr
1 vejce
80 g máslo
rozpuštěné máslo na namáčení
1 špetka sůl
500 ml mléko na krém
2 žloutky
1 balení vanilkový pudink
3 lžíce cukr na krém`,
    instructions: `Droždí rozmícháme v trošce vlažného mléka s lžičkou cukru a necháme vzejít kvásek.
Smícháme mouku, cukr, sůl, vejce, rozpuštěné máslo, zbytek mléka a kvásek a vypracujeme hladké těsto.
Necháme ho hodinu kynout na teplém místě.
Vytvarujeme malé kuličky, namočíme je v rozpuštěném másle a naskládáme těsně vedle sebe do pekáčku. Necháme 20 minut dokynout.
Pečeme na 180 °C asi 25 minut dozlatova.
Na krém rozmícháme pudink, cukr a žloutky v části mléka, vlijeme do vařícího mléka a za stálého míchání provaříme. Buchtičky podáváme přelité teplým krémem.`,
  },
  {
    title: "Škubánky s mákem",
    description: "Bramborové těsto s moukou, mák, cukr a rozpuštěné máslo.",
    servings: 4,
    minutes: 50,
    tags: ["obed", "klasika", "bezmasa", "sladke"],
    ingredients: `1 kg brambory
250 g hrubá mouka
100 g mletý mák
80 g moučkový cukr
100 g máslo
sůl`,
    instructions: `Brambory oloupeme, nakrájíme a uvaříme v osolené vodě doměkka. Vodu slijeme jen napůl, zbytek necháme v hrnci.
Do brambor vařečkou zapícháme několik děr, zasypeme je moukou a přikryté necháme na mírném ohni 15 minut.
Pak vše rozmačkáme a vyšleháme na hladké těsto.
Lžící namočenou v rozpuštěném másle vykrajujeme škubánky a dáváme je na talíř.
Posypeme je mákem s cukrem a přelijeme rozpuštěným máslem.`,
  },

  // ───────────── polévky ─────────────
  {
    title: "Bramboračka",
    description: "Hustá polévka z brambor, kořenové zeleniny a sušených hub s majoránkou.",
    servings: 6,
    minutes: 60,
    tags: ["polevka", "klasika", "bezmasa"],
    ingredients: `500 g brambory
2 mrkve
1 petržel
1/4 celeru
1 cibule
20 g sušené houby
2 lžíce máslo
2 lžíce hladká mouka
3 stroužky česnek
1 lžíce majoránka
1 lžička kmín
sůl
pepř`,
    instructions: `Houby namočíme na 30 minut do vlažné vody.
Na másle zpěníme cibuli, přidáme mouku a uděláme světlou jíšku.
Zalijeme 1,5 litrem vody a rozšleháme, aby nebyly hrudky.
Přidáme zeleninu a brambory na kostičky, houby, kmín a sůl a vaříme asi 25 minut doměkka.
Na konci přidáme prolisovaný česnek a majoránku a dochutíme pepřem.`,
  },
  {
    title: "Česnečka",
    description: "Rychlá česneková polévka s bramborem, sýrem a krutony.",
    servings: 4,
    minutes: 25,
    tags: ["polevka", "klasika", "bezmasa", "rychle"],
    ingredients: `4 brambory
8 stroužků česnek
1 lžička kmín
1 lžička majoránka
2 lžíce sádlo
100 g strouhaný eidam
4 plátky chleba
sůl`,
    instructions: `Brambory oloupeme, nakrájíme na kostičky a uvaříme v 1,2 litru osolené vody s kmínem asi 15 minut.
Chleba nakrájíme na kostky a opečeme na sádle dokřupava.
Polévku odstavíme a vmícháme prolisovaný česnek a majoránku. Česnek už nevaříme.
Do talířů dáme sýr a krutony a zalijeme je horkou polévkou.`,
  },
  {
    title: "Kulajda",
    description: "Smetanová polévka s houbami, brambory, koprem a ztraceným vejcem.",
    servings: 4,
    minutes: 40,
    tags: ["polevka", "klasika", "bezmasa"],
    ingredients: `400 g brambory
200 g houby (čerstvé nebo 20 g sušených)
250 ml smetana ke šlehání
2 lžíce hladká mouka
1 lžička kmín
1 bobkový list
1 svazek kopr
2 lžíce ocet
4 vejce
sůl
pepř`,
    instructions: `Brambory nakrájíme na kostičky a vaříme v litru osolené vody s kmínem a bobkovým listem.
Po 10 minutách přidáme houby a vaříme dalších 10 minut.
Smetanu rozmícháme s moukou, vlijeme do polévky a 5 minut provaříme.
Dochutíme octem, solí a pepřem, má být jemně kyselá. Vmícháme nasekaný kopr.
Do vroucí vody s octem vyklepneme vejce a vaříme 3 minuty. Do každého talíře dáme jedno vejce.`,
  },
  {
    title: "Hovězí vývar s nudlemi",
    description: "Čistý vývar z hovězích kostí a masa se zeleninou a nudlemi.",
    servings: 6,
    minutes: 240,
    tags: ["polevka", "klasika", "maso"],
    ingredients: `500 g hovězí kosti
400 g hovězí hrudí
2 mrkve
1 petržel
1/4 celeru
1 cibule
5 kuliček celého pepře
3 kuličky nového koření
200 g polévkové nudle
sůl
petrželka`,
    instructions: `Kosti a maso zalijeme 3 litry studené vody a pomalu přivedeme k varu. Pěnu sbíráme.
Přidáme cibuli rozpůlenou a opečenou na plotně, pepř a nové koření a necháme táhnout na mírném ohni 3 hodiny. Nesmí bublat prudce, jinak se zakalí.
Poslední půlhodinu přidáme očištěnou zeleninu vcelku.
Vývar přecedíme a osolíme, maso a zeleninu nakrájíme a vrátíme do něj.
Nudle uvaříme zvlášť a dáme je do talířů, zalijeme vývarem a posypeme petrželkou.`,
  },
  {
    title: "Gulášová polévka",
    description: "Hovězí na kostičky, brambory, cibule a paprika. Skoro jako guláš, jen řidší.",
    servings: 6,
    minutes: 100,
    tags: ["polevka", "klasika", "maso"],
    ingredients: `400 g hovězí plec
400 g brambory
3 cibule
2 lžíce sádlo
2 lžíce sladká paprika
1 lžíce rajský protlak
1 lžička kmín
1 lžička majoránka
3 stroužky česnek
sůl
pepř`,
    instructions: `Na sádle orestujeme nadrobno nakrájenou cibuli dohněda.
Přidáme maso na malé kostičky a opečeme.
Odstavíme, vmícháme papriku a protlak a zalijeme 2 litry vody. Přidáme kmín a sůl.
Vaříme asi hodinu, pak přidáme brambory na kostičky a vaříme dalších 20 minut.
Na konci přidáme česnek a majoránku a dochutíme pepřem.`,
  },
  {
    title: "Čočková polévka",
    description: "Hustá polévka z čočky s mrkví a uzeným, s octem na konci.",
    servings: 6,
    minutes: 50,
    tags: ["polevka", "klasika", "maso"],
    ingredients: `250 g hnědá čočka
150 g uzené maso
2 mrkve
1 cibule
2 lžíce máslo
1 lžíce hladká mouka
2 stroužky česnek
1 lžička majoránka
1 lžíce ocet
sůl
pepř`,
    instructions: `Čočku propláchneme a vaříme v 1,5 litru vody s uzeným asi 30 minut.
Na másle zpěníme cibuli, přidáme mouku a uděláme jíšku.
Jíšku rozmícháme v polévce, přidáme mrkev na kostičky a vaříme 15 minut.
Uzené vyndáme, nakrájíme a vrátíme.
Dochutíme česnekem, majoránkou, octem, solí a pepřem.`,
  },
  {
    title: "Zelňačka",
    description: "Kyselá polévka z kysaného zelí s bramborem, klobásou a smetanou.",
    servings: 6,
    minutes: 45,
    tags: ["polevka", "klasika", "maso"],
    ingredients: `400 g kysané zelí
300 g brambory
150 g klobása
1 cibule
2 lžíce sádlo
1 lžíce sladká paprika
1 lžička kmín
200 ml zakysaná smetana
1 lžíce hladká mouka
sůl
pepř`,
    instructions: `Na sádle orestujeme cibuli a klobásu na kolečka.
Odstavíme, vmícháme papriku a zalijeme 1,5 litrem vody.
Přidáme zelí, kmín a brambory na kostičky a vaříme asi 30 minut.
Smetanu rozmícháme s moukou a trochou polévky, vlijeme zpět a 5 minut provaříme.
Dochutíme solí a pepřem.`,
  },
  {
    title: "Fazolová polévka",
    description: "Polévka z bílých fazolí s uzeným, majoránkou a česnekem.",
    servings: 6,
    minutes: 90,
    tags: ["polevka", "klasika", "maso"],
    ingredients: `250 g bílé fazole
150 g uzené maso
1 mrkev
1 cibule
2 lžíce sádlo
1 lžíce hladká mouka
1 lžička sladká paprika
3 stroužky česnek
1 lžička majoránka
sůl
pepř`,
    instructions: `Fazole namočíme přes noc do studené vody.
Scedíme je, zalijeme 1,5 litrem čerstvé vody, přidáme uzené a vaříme asi hodinu doměkka.
Na sádle orestujeme cibuli, přidáme mouku a papriku a uděláme jíšku.
Jíšku rozmícháme v polévce, přidáme mrkev na kostičky a vaříme 15 minut.
Uzené nakrájíme a vrátíme, dochutíme česnekem, majoránkou, solí a pepřem.`,
  },
];
