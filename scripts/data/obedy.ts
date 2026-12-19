/**
 * Klasické české obědy a polévky pro seed (scripts/seed-obedy.ts).
 * Texty psané vlastními slovy (19. 12. 2026), ne převzaté z webů.
 *
 * Formát jako ve formuláři Receptáře:
 * - ingredients: jeden řádek = jedna surovina, „množství jednotka název“
 *   (parsuje src/lib/ingredients.ts, jednotky g, kg, ml, l, lžíce, lžička, ks, stroužky…)
 * - instructions: jeden řádek = jeden krok (režim vaření je dělí po řádcích)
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
2 ks mrkev
1 ks petržel
1/4 ks celer
2 ks cibule
250 ml smetana ke šlehání
2 lžíce hladká mouka
1 lžička plnotučná hořčice
5 ks nové koření
2 ks bobkový list
10 ks celý pepř
1 lžíce cukr
2 lžíce ocet
1 ks citron
sůl
houskový knedlík, brusinky, šlehačka`,
    instructions: `Maso očisti, prošpikuj proužky slaniny, osol a opepři.
Zeleninu a cibuli nakrájej na kostky a orestuj na tuku dozlatova.
Maso ze všech stran zatáhni na pánvi, přendej na zeleninu do pekáče, přidej koření, cukr, ocet a zalij vodou asi do poloviny masa.
Peč přikryté na 160 °C asi 2 a půl hodiny, maso občas obrať a podlij.
Měkké maso vyndej, koření vylov a zeleninu s výpekem rozmixuj dohladka.
Smetanu rozmíchej s moukou, vlij do omáčky a 10 minut provař. Dochuť solí, cukrem, octem, citronem a hořčicí.
Maso nakrájej na plátky a podávej s knedlíkem, omáčkou, plátkem citronu, brusinkami a šlehačkou.`,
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
sůl, pepř
houskový knedlík`,
    instructions: `Cibuli nakrájej nadrobno a na sádle ji pomalu opékej aspoň 20 minut, až je hnědá a měkká.
Přidej maso nakrájené na kostky a nech ho zatáhnout.
Stáhni z plotny, vmíchej obě papriky a protlak, ať se papriky nespálí.
Zalij vodou, aby bylo maso skoro ponořené, přidej kmín, sůl a pepř.
Duš pod pokličkou na mírném ohni asi 2 hodiny, podlévej podle potřeby.
Na konci přidej prolisovaný česnek a majoránku. Když je guláš řídký, zahusti moukou rozmíchanou ve studené vodě a 10 minut provař.`,
  },
  {
    title: "Španělský ptáček",
    description: "Hovězí závitky s vejcem, okurkou, párkem a slaninou v cibulové omáčce.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "klasika", "maso"],
    ingredients: `600 g hovězí kýta (4 plátky)
4 plátky anglická slanina
2 ks vejce natvrdo
2 ks kyselá okurka
2 ks párek
2 ks cibule
2 lžíce plnotučná hořčice
1 lžíce hladká mouka
2 lžíce sádlo
sůl, pepř
rýže nebo houskový knedlík`,
    instructions: `Plátky masa naklepej, osol, opepři a potři hořčicí.
Na každý plátek polož slaninu, čtvrtku vejce, kousek okurky a půlku párku, zaviň a sepni párátkem.
Závitky opeč na sádle ze všech stran a vyndej.
Na výpeku orestuj nakrájenou cibuli, vrať maso a podlij vodou.
Duš pod pokličkou asi 1 a půl hodiny, až je maso měkké.
Závitky vyndej, omáčku zapraš moukou, provař 5 minut a případně propasíruj. Podávej s rýží nebo knedlíkem.`,
  },
  {
    title: "Rajská omáčka s hovězím",
    description: "Sladkokyselá rajská z vařeného hovězího, ke knedlíku nebo těstovinám.",
    servings: 4,
    minutes: 150,
    tags: ["obed", "klasika", "maso"],
    ingredients: `600 g hovězí plec
2 plechovky loupaná rajčata
2 lžíce rajský protlak
1 ks cibule
1 ks mrkev
2 lžíce máslo
2 lžíce hladká mouka
3 lžíce cukr
1 lžíce ocet
5 ks nové koření
1 ks bobkový list
1 ks skořice (kousek kůry)
sůl
houskový knedlík`,
    instructions: `Maso vař v osolené vodě s mrkví asi 2 hodiny doměkka, vývar si nech.
Na másle zpěň nakrájenou cibuli, přidej mouku a udělej světlou jíšku.
Přidej rajčata a protlak, zalij půl litrem vývaru a rozmíchej.
Vhoď nové koření, bobkový list a skořici a vař 20 minut.
Koření vylov a omáčku rozmixuj. Dochuť cukrem, octem a solí, má být zároveň sladká i kyselá.
Maso nakrájej na plátky, prohřej v omáčce a podávej s knedlíkem.`,
  },
  {
    title: "Znojemská pečeně",
    description: "Hovězí plátky v omáčce s kyselými okurkami. K tomu rýže.",
    servings: 4,
    minutes: 110,
    tags: ["obed", "klasika", "maso"],
    ingredients: `600 g hovězí kýta (4 plátky)
1 ks cibule
4 ks kyselá okurka
100 ml nálev z okurek
2 lžíce hladká mouka
2 lžíce olej
1 lžička plnotučná hořčice
sůl, pepř
rýže`,
    instructions: `Plátky naklepej, osol, opepři a jednu stranu obal v mouce.
Opeč na oleji z obou stran a vyndej.
Na výpeku orestuj cibuli, vrať maso, podlij vodou a duš asi hodinu a půl.
Maso vyndej, omáčku zahusti zbytkem mouky rozmíchané ve vodě a provař.
Přidej okurky nakrájené na nudličky, hořčici a trochu nálevu, ať je omáčka příjemně kyselá. Vrať maso a podávej s rýží.`,
  },
  {
    title: "Hovězí s křenovou omáčkou",
    description: "Vařené hovězí s jemnou smetanovou omáčkou s křenem.",
    servings: 4,
    minutes: 150,
    tags: ["obed", "klasika", "maso"],
    ingredients: `800 g hovězí hrudí
1 ks mrkev
1 ks petržel
1 ks cibule
2 lžíce máslo
2 lžíce hladká mouka
200 ml smetana ke šlehání
3 lžíce strouhaný křen
1 lžička cukr
sůl
houskový knedlík nebo brambory`,
    instructions: `Maso vař se zeleninou a cibulí v osolené vodě asi 2 hodiny doměkka.
Z másla a mouky udělej světlou jíšku a rozmíchej ji s půl litrem vývaru.
Vař 10 minut, pak přilij smetanu a znovu provař.
Odstav a vmíchej křen, dochuť solí a cukrem. Křen už nevař, ztratil by ostrost.
Podávej s plátky masa a knedlíkem nebo bramborem.`,
  },

  // ───────────── vepřové ─────────────
  {
    title: "Vepřo knedlo zelo",
    description: "Pečený vepřový bůček nebo plec s kmínem, dušené zelí a houskový knedlík.",
    servings: 6,
    minutes: 150,
    tags: ["obed", "klasika", "maso", "nedele"],
    ingredients: `1 kg vepřová plec nebo bůček
2 ks cibule
1 lžíce kmín
4 stroužky česnek
2 lžíce sádlo
800 g kysané zelí
1 lžíce cukr
2 lžíce hladká mouka
sůl
houskový nebo bramborový knedlík`,
    instructions: `Maso osol, posyp kmínem a potři prolisovaným česnekem.
Dej ho do pekáče na kolečka cibule, podlij trochou vody a peč přikryté na 170 °C asi hodinu a půl.
Odkryj a dopékej ještě 30 minut, ať kůrka zezlátne. Mezitím přelévej výpekem.
Na sádle zpěň zbytek cibule, přidej zelí, kmín, trochu vody a duš 30 minut.
Zelí dochuť cukrem a solí a zahusti moukou rozmíchanou ve vodě.
Maso nakrájej a podávej se zelím, knedlíkem a výpekem.`,
  },
  {
    title: "Vepřový řízek s bramborovým salátem",
    description: "Tenký smažený řízek a salát s majonézou, jak se dělá k Vánocům i v neděli.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "klasika", "maso"],
    ingredients: `600 g vepřová kotleta bez kosti
2 ks vejce
100 g hladká mouka
150 g strouhanka
sádlo nebo olej na smažení
1 kg brambory na salát
2 ks kyselá okurka
1 ks cibule
1 ks mrkev
150 g majonéza
1 lžíce plnotučná hořčice
sůl, pepř
citron`,
    instructions: `Brambory uvař ve slupce, vychladlé oloupej a nakrájej na kostky. Mrkev uvař a nakrájej taky.
Přidej nakrájenou okurku a cibuli, majonézu, hořčici, trochu okurkového nálevu, sůl a pepř. Nech salát odležet aspoň hodinu.
Maso nakrájej na plátky a naklepej hodně natenko, osol a opepři.
Obal v mouce, rozšlehaném vejci a strouhance.
Smaž na rozpáleném tuku asi 3 minuty z každé strany dozlatova, nech okapat na papíře.
Podávej se salátem a plátkem citronu.`,
  },
  {
    title: "Segedínský guláš",
    description: "Vepřové s kysaným zelím, paprikou a smetanou. K tomu knedlík.",
    servings: 4,
    minutes: 100,
    tags: ["obed", "klasika", "maso"],
    ingredients: `600 g vepřová plec
500 g kysané zelí
2 ks cibule
2 lžíce sádlo
1 lžíce sladká paprika
1 lžička kmín
200 ml zakysaná smetana
2 lžíce hladká mouka
sůl, pepř
houskový knedlík`,
    instructions: `Na sádle orestuj cibuli dozlatova, přidej maso na kostky a nech ho zatáhnout.
Odstav, vmíchej papriku, zalij vodou, přidej kmín, sůl a pepř a duš 40 minut.
Přidej zelí, podlij a duš dalších 40 minut, až je maso měkké.
Smetanu rozmíchej s moukou a trochou vody, vlij do guláše a 5 minut provař.
Podávej s knedlíkem.`,
  },
  {
    title: "Vepřová pečeně se špenátem a knedlíkem",
    description: "Pečená krkovice, krémový špenát a bramborový knedlík.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "klasika", "maso"],
    ingredients: `800 g vepřová krkovice
1 ks cibule
1 lžička kmín
450 g mražený listový špenát
3 stroužky česnek
2 lžíce máslo
2 lžíce hladká mouka
200 ml mléko
sůl, pepř
bramborový knedlík`,
    instructions: `Maso osol, opepři, posyp kmínem a peč v pekáči na cibuli s trochou vody na 170 °C asi hodinu a půl, občas přelij výpekem.
Na másle udělej světlou jíšku, zalij mlékem a rozmíchej dohladka.
Přidej rozmražený špenát a vař 10 minut.
Dochuť solí a prolisovaným česnekem.
Maso nakrájej a podávej se špenátem, knedlíkem a výpekem.`,
  },
  {
    title: "Krkovice na pivu",
    description: "Pečená krkovice s cibulí a tmavým pivem, k tomu brambory nebo chleba.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "maso"],
    ingredients: `1 kg vepřová krkovice v kuse
3 ks cibule
500 ml tmavé pivo
4 stroužky česnek
1 lžíce plnotučná hořčice
1 lžička kmín
sůl, pepř
vařené brambory`,
    instructions: `Maso potři hořčicí a česnekem, osol, opepři a posyp kmínem. Ideálně nech přes noc v lednici.
Cibuli nakrájej na měsíčky a rozlož do pekáče, maso polož navrch.
Zalij polovinou piva a peč přikryté na 170 °C hodinu.
Přilij zbytek piva, odkryj a peč ještě 40 minut, občas přelij.
Nakrájej na plátky a podávej s bramborem a cibulovou šťávou.`,
  },
  {
    title: "Vepřové na žampionech",
    description: "Rychlé vepřové nudličky se žampiony a smetanou. K rýži.",
    servings: 4,
    minutes: 30,
    tags: ["obed", "maso", "rychle"],
    ingredients: `500 g vepřová kýta
300 g žampiony
1 ks cibule
2 lžíce olej
150 ml smetana na vaření
1 lžíce hladká mouka
1 lžička sladká paprika
sůl, pepř
petrželka
rýže`,
    instructions: `Maso nakrájej na nudličky, osol a opepři.
Na rozpáleném oleji ho rychle opeč a vyndej.
Na stejné pánvi orestuj cibuli a nakrájené žampiony, až pustí vodu a zase ji odpaří.
Vrať maso, posyp moukou a paprikou, zalij trochou vody a 10 minut duš.
Přilij smetanu, provař a dochuť. Posyp petrželkou a podávej s rýží.`,
  },
  {
    title: "Sekaná s bramborovou kaší",
    description: "Pečená sekaná z mletého masa s vejcem uprostřed a máslová kaše.",
    servings: 6,
    minutes: 90,
    tags: ["obed", "klasika", "maso"],
    ingredients: `800 g mleté maso (půl vepřové, půl hovězí)
2 ks rohlík
100 ml mléko
2 ks vejce
3 ks vejce natvrdo
1 ks cibule
3 stroužky česnek
1 lžička majoránka
1 lžíce plnotučná hořčice
sůl, pepř
1 kg brambory
50 g máslo
200 ml mléko na kaši`,
    instructions: `Rohlíky nakrájej a namoč v mléce.
Smíchej maso, rohlíky, syrová vejce, nadrobno nakrájenou cibuli, česnek, majoránku, hořčici, sůl a pepř. Dobře propracuj rukama.
Na plech s pečicím papírem vytvaruj šišku a doprostřed zatlač vejce natvrdo.
Peč na 180 °C asi hodinu, v polovině podlij trochou vody.
Brambory uvař v osolené vodě, sceď, přidej máslo a teplé mléko a rozmačkej dohladka.
Sekanou nakrájej a podávej s kaší a okurkou.`,
  },
  {
    title: "Karbanátky s bramborovou kaší",
    description: "Smažené placičky z mletého masa. Teplé k obědu, studené na cestu.",
    servings: 4,
    minutes: 50,
    tags: ["obed", "klasika", "maso"],
    ingredients: `500 g mleté vepřové maso
1 ks rohlík
1 ks vejce
1 ks cibule
2 stroužky česnek
1 lžička majoránka
strouhanka na obalení
olej na smažení
sůl, pepř
1 kg brambory
50 g máslo
200 ml mléko`,
    instructions: `Rohlík namoč ve vodě a vymačkej.
Smíchej maso, rohlík, vejce, nastrouhanou cibuli, česnek, majoránku, sůl a pepř.
Mokrýma rukama vytvaruj placičky a obal je ve strouhance.
Smaž na oleji asi 4 minuty z každé strany, až jsou propečené.
Brambory uvař, sceď a rozmačkej s máslem a teplým mlékem. Podávej s okurkou.`,
  },
  {
    title: "Plněné papriky v rajské omáčce",
    description: "Papriky plněné masem s rýží, vařené v rajské. Ke knedlíku nebo brambor.",
    servings: 4,
    minutes: 90,
    tags: ["obed", "klasika", "maso"],
    ingredients: `8 ks zelená paprika
500 g mleté maso
100 g rýže
1 ks vejce
1 ks cibule
2 plechovky loupaná rajčata
2 lžíce rajský protlak
2 lžíce máslo
2 lžíce hladká mouka
3 lžíce cukr
1 lžíce ocet
sůl, pepř
houskový knedlík`,
    instructions: `Rýži uvař do poloviny a nech vychladnout.
Smíchej maso, rýži, vejce, nadrobno nakrájenou cibuli, sůl a pepř.
Paprikám odřízni vršky, vyber semínka a naplň je masem.
Z másla a mouky udělej jíšku, přidej rajčata, protlak a 700 ml vody a rozmixuj.
Papriky polož do omáčky, přikryj a vař na mírném ohni 50 minut.
Omáčku dochuť cukrem, octem a solí. Podávej s knedlíkem.`,
  },
  {
    title: "Šunkofleky",
    description: "Zapečené těstoviny s uzeným masem a vejci. Rychlý oběd ze spíže.",
    servings: 4,
    minutes: 45,
    tags: ["obed", "klasika", "maso"],
    ingredients: `400 g fleky nebo kolínka
300 g uzené maso nebo šunka
1 ks cibule
4 ks vejce
200 ml mléko
2 lžíce máslo
sůl, pepř
muškátový oříšek`,
    instructions: `Těstoviny uvař v osolené vodě o minutu kratší, než píše obal, a sceď.
Na másle orestuj cibuli a přidej maso nakrájené na kostičky.
Smíchej těstoviny s masem a dej do vymazaného pekáčku.
Vejce rozšlehej s mlékem, solí, pepřem a špetkou muškátu a zalij jimi těstoviny.
Peč na 190 °C asi 25 minut, až vejce ztuhnou a vršek zezlátne. Podávej s okurkou.`,
  },
  {
    title: "Francouzské brambory",
    description: "Vrstvy brambor, uzeného a vajec zapečené pod smetanou.",
    servings: 4,
    minutes: 75,
    tags: ["obed", "klasika", "maso"],
    ingredients: `1 kg brambory
300 g uzené maso
1 ks cibule
5 ks vejce natvrdo
250 ml mléko
2 ks vejce
100 g strouhaný sýr
máslo
sůl, pepř`,
    instructions: `Brambory uvař ve slupce, oloupej a nakrájej na kolečka.
Uzené nakrájej na kostičky a orestuj s cibulí, vejce natvrdo nakrájej na plátky.
Do vymazaného pekáče vrstvi brambory, maso a vejce, každou vrstvu lehce osol.
Mléko rozšlehej s vejci a zalij tím celý pekáč.
Posyp sýrem a peč na 190 °C asi 30 minut dozlatova. Podávej s kyselou okurkou.`,
  },
  {
    title: "Bramborový guláš s klobásou",
    description: "Hustý guláš z brambor s cibulí, paprikou a klobásou.",
    servings: 4,
    minutes: 40,
    tags: ["obed", "klasika", "maso"],
    ingredients: `1 kg brambory
2 ks cibule
200 g klobása
2 lžíce sádlo
2 lžíce sladká paprika
1 lžička kmín
1 lžička majoránka
3 stroužky česnek
sůl, pepř`,
    instructions: `Na sádle orestuj nakrájenou cibuli dozlatova.
Přidej klobásu na kolečka a chvíli opékej.
Odstav, vmíchej papriku a hned přidej brambory na kostky.
Zalij vodou, aby byly brambory skoro ponořené, přidej kmín a sůl a vař asi 25 minut.
Část brambor rozmačkej vařečkou, ať guláš zhoustne. Na konci přidej česnek a majoránku.`,
  },
  {
    title: "Játra na cibulce s rýží",
    description: "Rychlá vepřová játra na cibuli. Solí se až na konci, jinak ztvrdnou.",
    servings: 4,
    minutes: 25,
    tags: ["obed", "maso", "rychle"],
    ingredients: `500 g vepřová játra
2 ks cibule
2 lžíce sádlo
1 lžíce hladká mouka
1 lžička majoránka
sůl, pepř
rýže`,
    instructions: `Játra očisti a nakrájej na nudličky.
Na sádle orestuj cibuli dozlatova.
Přidej játra a za stálého míchání opékej asi 5 minut.
Posyp moukou, podlij trochou vody a provař 2 minuty.
Až na konci osol, opepři a přidej majoránku. Podávej s rýží.`,
  },

  // ───────────── drůbež ─────────────
  {
    title: "Kuře na paprice",
    description: "Kuřecí stehna v paprikové omáčce se smetanou. K tomu těstoviny nebo knedlík.",
    servings: 4,
    minutes: 70,
    tags: ["obed", "klasika", "maso"],
    ingredients: `4 ks kuřecí stehna
2 ks cibule
2 lžíce máslo
2 lžíce sladká paprika
200 ml zakysaná smetana
100 ml smetana ke šlehání
2 lžíce hladká mouka
sůl, pepř
těstoviny nebo houskový knedlík`,
    instructions: `Stehna osol a opeč na másle z obou stran, vyndej.
Na výpeku orestuj cibuli dozlatova, odstav a vmíchej papriku.
Vrať maso, podlij vodou a duš pod pokličkou asi 45 minut.
Maso vyndej, obě smetany rozmíchej s moukou, vlij do omáčky a 5 minut provař.
Omáčku dochuť a vrať do ní maso. Podávej s těstovinami nebo knedlíkem.`,
  },
  {
    title: "Pečené kuře s nádivkou",
    description: "Celé kuře s bylinkovou nádivkou z rohlíků, k tomu brambory.",
    servings: 4,
    minutes: 120,
    tags: ["obed", "klasika", "maso", "nedele"],
    ingredients: `1 ks kuře (asi 1,5 kg)
4 ks rohlík
200 ml mléko
2 ks vejce
50 g máslo
1 svazek petrželka
1 špetka muškátový oříšek
sůl, pepř
1 lžička kmín
vařené brambory`,
    instructions: `Kuře omyj, osol zevnitř i zvenku a posyp kmínem.
Rohlíky nakrájej na kostičky a zalij mlékem rozšlehaným s vejci.
Přidej rozpuštěné máslo, nasekanou petrželku, sůl a muškát a promíchej.
Nádivkou naplň kuře a zbytek dej do vymazané misky vedle.
Peč na 180 °C asi hodinu a půl, občas přelij výpekem a podlij vodou.
Kuře rozporcuj a podávej s nádivkou a bramborem.`,
  },
  {
    title: "Pečená kachna se zelím a knedlíkem",
    description: "Sváteční kachna s kmínem, červené zelí a knedlík.",
    servings: 6,
    minutes: 210,
    tags: ["obed", "klasika", "maso", "nedele"],
    ingredients: `1 ks kachna (asi 2,5 kg)
1 lžíce kmín
2 ks jablko
2 ks cibule
1 ks červené zelí
2 lžíce cukr
3 lžíce ocet
2 lžíce sádlo
sůl
houskový nebo bramborový knedlík`,
    instructions: `Kachnu osol zevnitř i zvenku, posyp kmínem a do břicha dej jablko na čtvrtky.
Polož ji prsy dolů do pekáče, podlij vodou a peč přikrytou na 160 °C asi 2 hodiny.
Obrať prsy nahoru, odkryj a peč ještě hodinu na 180 °C, přelévej výpekem, ať je kůže křupavá.
Zelí nakrouhej, na sádle orestuj cibuli, přidej zelí, druhé jablko, cukr, ocet a trochu vody.
Zelí duš asi 40 minut a dochuť, má být sladkokyselé.
Kachnu porcuj a podávej se zelím, knedlíkem a výpekem.`,
  },

  // ───────────── ryby ─────────────
  {
    title: "Smažený kapr s bramborovým salátem",
    description: "Kapr v trojobalu a bramborový salát. Nejen na Štědrý den.",
    servings: 4,
    minutes: 50,
    tags: ["obed", "klasika", "ryba"],
    ingredients: `4 ks porce kapra
2 ks vejce
100 g hladká mouka
150 g strouhanka
olej na smažení
1 ks citron
sůl
bramborový salát`,
    instructions: `Porce kapra omyj, osuš a nařízni kůži, ať se při smažení nekroutí.
Osol a nech 20 minut odpočinout.
Obal v mouce, rozšlehaném vejci a strouhance.
Smaž na oleji asi 5 minut z každé strany dozlatova.
Nech okapat na papíře a podávej s citronem a bramborovým salátem.`,
  },
  {
    title: "Pstruh na másle s bramborem",
    description: "Celý pstruh pečený s máslem a petrželkou. Hotovo do půl hodiny.",
    servings: 4,
    minutes: 30,
    tags: ["obed", "ryba", "rychle"],
    ingredients: `4 ks pstruh
80 g máslo
1 ks citron
1 svazek petrželka
2 stroužky česnek
sůl, pepř
800 g brambory`,
    instructions: `Brambory oloupej a uvař v osolené vodě.
Pstruhy omyj, osuš, osol zevnitř i zvenku a do břicha dej plátek citronu a petrželku.
Polož je do pekáče a rozlož na ně kousky másla s česnekem.
Peč na 200 °C asi 20 minut, v polovině přelij máslem.
Podávej s bramborem, přelité máslem z pekáče a posypané petrželkou.`,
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
500 ml mléko
3 lžíce hladká mouka
2 lžíce máslo
8 ks vejce
1 lžička cukr
1 lžíce ocet
sůl
brambory nebo houskový knedlík`,
    instructions: `Vejce uvař natvrdo, asi 10 minut, a oloupej.
Na másle udělej světlou jíšku a postupně zalij mlékem a 300 ml vody, stále míchej.
Vař 10 minut, až omáčka zhoustne a ztratí moučnou chuť.
Přilij smetanu, provař a dochuť solí, cukrem a octem.
Odstav a vmíchej nasekaný kopr.
Podávej s vejci rozpůlenými a brambory nebo knedlíkem.`,
  },
  {
    title: "Smažený sýr s hranolky",
    description: "Eidam v trojobalu, tatarka a hranolky nebo vařené brambory.",
    servings: 4,
    minutes: 30,
    tags: ["obed", "klasika", "bezmasa", "rychle"],
    ingredients: `4 plátky eidam (1,5 cm silné)
2 ks vejce
100 g hladká mouka
150 g strouhanka
olej na smažení
tatarská omáčka
hranolky nebo vařené brambory`,
    instructions: `Sýr obal v mouce, vejci a strouhance, pak ještě jednou ve vejci a strouhance. Dvojitý obal nepustí sýr ven.
Nech obalený sýr 15 minut v lednici.
Smaž na rozpáleném oleji asi minutu a půl z každé strany, jen dozlatova.
Nech okapat a podávej hned s tatarkou a hranolky.`,
  },
  {
    title: "Bramboráky",
    description: "Placky ze syrových brambor s česnekem a majoránkou, smažené na sádle.",
    servings: 4,
    minutes: 45,
    tags: ["obed", "klasika", "bezmasa"],
    ingredients: `1 kg brambory
2 ks vejce
4 stroužky česnek
4 lžíce hladká mouka
1 lžíce majoránka
1 lžička kmín
sůl, pepř
sádlo na smažení`,
    instructions: `Brambory oloupej, nastrouhej najemno a vymačkej z nich vodu.
Přidej vejce, prolisovaný česnek, majoránku, kmín, sůl, pepř a tolik mouky, aby těsto drželo.
Na rozpáleném sádle roztírej lžící tenké placky.
Smaž asi 3 minuty z každé strany, až jsou okraje křupavé.
Nech okapat na papíře a podávej hned, třeba s kysaným zelím.`,
  },
  {
    title: "Houbový kuba",
    description: "Kroupy se sušenými houbami, česnekem a majoránkou. Zapečené na sádle.",
    servings: 4,
    minutes: 90,
    tags: ["obed", "klasika", "bezmasa"],
    ingredients: `300 g kroupy
30 g sušené houby
2 ks cibule
4 stroužky česnek
3 lžíce sádlo
1 lžíce majoránka
1 lžička kmín
sůl, pepř`,
    instructions: `Kroupy přes noc namoč, nebo je aspoň propláchni. Houby namoč do vlažné vody na 30 minut.
Kroupy uvař v osolené vodě s kmínem doměkka, asi 40 minut, a sceď.
Na sádle orestuj cibuli, přidej houby i s trochou vody a 10 minut duš.
Smíchej s kroupami, česnekem, majoránkou, solí a pepřem.
Dej do vymazaného pekáčku a peč na 190 °C asi 20 minut, ať se vršek opeče. Podávej s okurkou.`,
  },
  {
    title: "Čočka na kyselo s vejcem",
    description: "Čočka s cibulí a octem, sázené vejce a kyselá okurka.",
    servings: 4,
    minutes: 45,
    tags: ["obed", "klasika", "bezmasa"],
    ingredients: `400 g hnědá čočka
1 ks cibule
2 lžíce máslo
2 lžíce hladká mouka
2 lžíce ocet
1 lžička cukr
1 ks bobkový list
4 ks vejce
sůl, pepř
kyselé okurky, chleba`,
    instructions: `Čočku propláchni a vař s bobkovým listem asi 30 minut doměkka. Solí se až na konci.
Na másle zpěň nadrobno nakrájenou cibuli, přidej mouku a udělej jíšku.
Jíšku vmíchej do čočky a 10 minut provař.
Dochuť octem, cukrem, solí a pepřem.
Na pánvi usmaž volská oka a podávej je na čočce s okurkou a chlebem.`,
  },
  {
    title: "Hrachová kaše s cibulkou",
    description: "Hustá kaše ze žlutého hrachu, osmažená cibulka a okurka.",
    servings: 4,
    minutes: 80,
    tags: ["obed", "klasika", "bezmasa"],
    ingredients: `500 g loupaný žlutý hrách
2 ks cibule
3 lžíce sádlo
2 stroužky česnek
1 lžička majoránka
sůl, pepř
kyselé okurky, chleba`,
    instructions: `Hrách přes noc namoč do studené vody.
Sceď ho, zalij čerstvou vodou a vař asi hodinu doměkka, až se rozpadá. Osol až na konci.
Rozšlehej nebo prolisuj na kaši a přidej česnek a majoránku.
Na sádle osmaž cibuli na kolečka dozlatova.
Kaši rozdej na talíře, přelij cibulkou se sádlem a podávej s okurkou a chlebem.`,
  },
  {
    title: "Lečo s vejci",
    description: "Paprika, rajčata a cibule podušené dohromady, na konci vejce.",
    servings: 4,
    minutes: 30,
    tags: ["obed", "bezmasa", "rychle"],
    ingredients: `6 ks paprika (barevná)
4 ks rajče
2 ks cibule
4 ks vejce
3 lžíce olej
1 lžička sladká paprika
sůl, pepř
chleba nebo brambory`,
    instructions: `Na oleji orestuj nakrájenou cibuli doměkka.
Přidej papriky na proužky a 10 minut duš.
Přidej rajčata na kostky, mletou papriku, sůl a pepř a duš dalších 10 minut.
Vlij rozšlehaná vejce a míchej, dokud nezatuhnou.
Podávej s chlebem nebo bramborem.`,
  },
  {
    title: "Kapustové karbanátky",
    description: "Placičky z kapusty a brambor s česnekem. Levné a dobré i druhý den.",
    servings: 4,
    minutes: 60,
    tags: ["obed", "bezmasa"],
    ingredients: `1/2 ks kapusta
500 g brambory
2 ks vejce
3 stroužky česnek
1 lžička majoránka
4 lžíce strouhanka
olej na smažení
sůl, pepř`,
    instructions: `Kapustu nakrájej nadrobno a 5 minut povař v osolené vodě, pak ji vymačkej.
Brambory uvař ve slupce, oloupej a nastrouhej.
Smíchej kapustu, brambory, vejce, česnek, majoránku, sůl, pepř a strouhanku.
Vytvaruj placičky a obal je ve strouhance.
Smaž na oleji asi 3 minuty z každé strany. Podávej s bramborovou kaší nebo salátem.`,
  },

  // ───────────── sladké obědy ─────────────
  {
    title: "Švestkové knedlíky",
    description: "Tvarohové těsto, celé švestky, tvaroh, cukr a rozpuštěné máslo.",
    servings: 4,
    minutes: 50,
    tags: ["obed", "klasika", "bezmasa", "sladke"],
    ingredients: `250 g tučný tvaroh
1 ks vejce
200 g polohrubá mouka
1 špetka sůl
500 g švestky
250 g tvaroh na posypání
moučkový cukr
100 g máslo`,
    instructions: `Smíchej tvaroh, vejce, sůl a mouku a vypracuj hladké těsto, které se nelepí.
Těsto rozválej na plát asi půl centimetru silný a nakrájej na čtverce.
Do každého čtverce zabal švestku a dobře uzavři.
Vař v osolené vodě asi 6 minut od chvíle, kdy vyplavou.
Podávej posypané tvarohem a cukrem a přelité rozpuštěným máslem.`,
  },
  {
    title: "Žemlovka s jablky",
    description: "Rohlíky namočené v mléce, jablka se skořicí, nahoře sníh.",
    servings: 4,
    minutes: 60,
    tags: ["obed", "klasika", "bezmasa", "sladke"],
    ingredients: `6 ks rohlík (starší)
500 ml mléko
3 ks vejce
4 ks jablko
100 g cukr
1 lžička skořice
50 g rozinky
50 g máslo`,
    instructions: `Rohlíky nakrájej na kolečka.
Mléko rozšlehej se dvěma žloutky, třetím celým vejcem a polovinou cukru a rohlíky v tom namoč.
Jablka nastrouhej a smíchej se skořicí, rozinkami a trochou cukru.
Do vymazaného pekáčku vrstvi rohlíky a jablka, nahoře rohlíky. Navrch dej kousky másla.
Peč na 180 °C asi 30 minut.
Z bílků a zbytku cukru ušlehej sníh, rozetři ho navrch a peč ještě 10 minut, až zezlátne.`,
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
1 ks vejce
80 g máslo
1 špetka sůl
500 ml mléko na krém
2 ks žloutek
1 balení vanilkový pudink
3 lžíce cukr na krém`,
    instructions: `Droždí rozmíchej v trošce vlažného mléka s lžičkou cukru a nech vzejít kvásek.
Smíchej mouku, cukr, sůl, vejce, rozpuštěné máslo, zbytek mléka a kvásek a vypracuj hladké těsto.
Nech ho hodinu kynout na teplém místě.
Vytvaruj malé kuličky, namoč je v rozpuštěném másle a naskládej těsně vedle sebe do pekáčku. Nech 20 minut dokynout.
Peč na 180 °C asi 25 minut dozlatova.
Na krém rozmíchej pudink, cukr a žloutky v části mléka, vlij do vařícího mléka a za stálého míchání provař. Podávej buchtičky přelité teplým krémem.`,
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
    instructions: `Brambory oloupej, nakrájej a uvař v osolené vodě doměkka. Vodu slij jen napůl, zbytek nech v hrnci.
Do brambor zapíchej vařečkou několik děr, zasyp je moukou a přikryté nech na mírném ohni 15 minut.
Pak vše rozmačkej a vyšlehej na hladké těsto.
Lžící namočenou v rozpuštěném másle vykrajuj škubánky a dávej je na talíř.
Posyp mákem s cukrem a přelij rozpuštěným máslem.`,
  },

  // ───────────── polévky ─────────────
  {
    title: "Bramboračka",
    description: "Hustá polévka z brambor, kořenové zeleniny a sušených hub s majoránkou.",
    servings: 6,
    minutes: 60,
    tags: ["polevka", "klasika", "bezmasa"],
    ingredients: `500 g brambory
2 ks mrkev
1 ks petržel
1/4 ks celer
1 ks cibule
20 g sušené houby
2 lžíce máslo
2 lžíce hladká mouka
3 stroužky česnek
1 lžíce majoránka
1 lžička kmín
sůl, pepř`,
    instructions: `Houby namoč na 30 minut do vlažné vody.
Na másle zpěň cibuli, přidej mouku a udělej světlou jíšku.
Zalij 1,5 litrem vody a rozšlehej, aby nebyly hrudky.
Přidej zeleninu a brambory na kostičky, houby, kmín a sůl a vař asi 25 minut doměkka.
Na konci přidej prolisovaný česnek a majoránku a dochuť pepřem.`,
  },
  {
    title: "Česnečka",
    description: "Rychlá česneková polévka s bramborem, sýrem a krutony.",
    servings: 4,
    minutes: 25,
    tags: ["polevka", "klasika", "bezmasa", "rychle"],
    ingredients: `4 ks brambory
8 stroužky česnek
1 lžička kmín
1 lžička majoránka
2 lžíce sádlo
100 g strouhaný eidam
4 plátky chleba
sůl`,
    instructions: `Brambory oloupej, nakrájej na kostičky a uvař v 1,2 litru osolené vody s kmínem asi 15 minut.
Chleba nakrájej na kostky a opeč na sádle dokřupava.
Polévku odstav a vmíchej prolisovaný česnek a majoránku. Česnek už nevař.
Do talířů dej sýr a krutony a zalij horkou polévkou.`,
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
1 ks bobkový list
1 svazek kopr
2 lžíce ocet
4 ks vejce
sůl, pepř`,
    instructions: `Brambory nakrájej na kostičky a vař v litru osolené vody s kmínem a bobkovým listem.
Po 10 minutách přidej houby a vař dalších 10 minut.
Smetanu rozmíchej s moukou, vlij do polévky a 5 minut provař.
Dochuť octem, solí a pepřem, má být jemně kyselá. Vmíchej nasekaný kopr.
Do vroucí vody s octem vyklepni vejce a vař 3 minuty. Do každého talíře dej jedno vejce.`,
  },
  {
    title: "Hovězí vývar s nudlemi",
    description: "Čistý vývar z hovězích kostí a masa se zeleninou a nudlemi.",
    servings: 6,
    minutes: 210,
    tags: ["polevka", "klasika", "maso"],
    ingredients: `500 g hovězí kosti
400 g hovězí hrudí
2 ks mrkev
1 ks petržel
1/4 ks celer
1 ks cibule
5 ks celý pepř
3 ks nové koření
200 g polévkové nudle
sůl
petrželka`,
    instructions: `Kosti a maso zalij 3 litry studené vody a pomalu přiveď k varu. Pěnu sbírej.
Přidej cibuli rozpůlenou a opečenou na plotně, pepř a nové koření a táhni na mírném ohni 3 hodiny. Nesmí bublat prudce, jinak se zakalí.
Poslední půlhodinu přidej očištěnou zeleninu vcelku.
Vývar přeceď, osol, maso a zeleninu nakrájej a vrať do něj.
Nudle uvař zvlášť a dej je do talířů, zalij vývarem a posyp petrželkou.`,
  },
  {
    title: "Gulášová polévka",
    description: "Hovězí na kostičky, brambory, cibule a paprika. Skoro jako guláš, jen řidší.",
    servings: 6,
    minutes: 100,
    tags: ["polevka", "klasika", "maso"],
    ingredients: `400 g hovězí plec
400 g brambory
3 ks cibule
2 lžíce sádlo
2 lžíce sladká paprika
1 lžíce rajský protlak
1 lžička kmín
1 lžička majoránka
3 stroužky česnek
sůl, pepř`,
    instructions: `Na sádle orestuj nadrobno nakrájenou cibuli dohněda.
Přidej maso na malé kostičky a opeč.
Odstav, vmíchej papriku a protlak a zalij 2 litry vody. Přidej kmín a sůl.
Vař asi hodinu, pak přidej brambory na kostičky a vař dalších 20 minut.
Na konci přidej česnek a majoránku a dochuť pepřem.`,
  },
  {
    title: "Čočková polévka",
    description: "Hustá polévka z čočky s mrkví a uzeným, s octem na konci.",
    servings: 6,
    minutes: 50,
    tags: ["polevka", "klasika", "maso"],
    ingredients: `250 g hnědá čočka
150 g uzené maso
2 ks mrkev
1 ks cibule
2 lžíce máslo
1 lžíce hladká mouka
2 stroužky česnek
1 lžička majoránka
1 lžíce ocet
sůl, pepř`,
    instructions: `Čočku propláchni a vař v 1,5 litru vody s uzeným asi 30 minut.
Na másle zpěň cibuli, přidej mouku a udělej jíšku.
Jíšku rozmíchej v polévce, přidej mrkev na kostičky a vař 15 minut.
Uzené vyndej, nakrájej a vrať.
Dochuť česnekem, majoránkou, octem, solí a pepřem.`,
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
1 ks cibule
2 lžíce sádlo
1 lžíce sladká paprika
1 lžička kmín
200 ml zakysaná smetana
1 lžíce hladká mouka
sůl, pepř`,
    instructions: `Na sádle orestuj cibuli a klobásu na kolečka.
Odstav, vmíchej papriku a zalij 1,5 litrem vody.
Přidej zelí, kmín a brambory na kostičky a vař asi 30 minut.
Smetanu rozmíchej s moukou a trochou polévky, vlij zpět a 5 minut provař.
Dochuť solí a pepřem.`,
  },
  {
    title: "Fazolová polévka",
    description: "Polévka z bílých fazolí s uzeným, majoránkou a česnekem.",
    servings: 6,
    minutes: 90,
    tags: ["polevka", "klasika", "maso"],
    ingredients: `250 g bílé fazole
150 g uzené maso
1 ks mrkev
1 ks cibule
2 lžíce sádlo
1 lžíce hladká mouka
1 lžička sladká paprika
3 stroužky česnek
1 lžička majoránka
sůl, pepř`,
    instructions: `Fazole namoč přes noc do studené vody.
Sceď je, zalij 1,5 litrem čerstvé vody, přidej uzené a vař asi hodinu doměkka.
Na sádle orestuj cibuli, přidej mouku a papriku a udělej jíšku.
Jíšku rozmíchej v polévce, přidej mrkev na kostičky a vař 15 minut.
Uzené nakrájej a vrať, dochuť česnekem, majoránkou, solí a pepřem.`,
  },
];
