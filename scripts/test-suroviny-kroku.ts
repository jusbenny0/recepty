// Testy surovin u kroku (režim vaření): které suroviny receptu text kroku zmiňuje.
// Kroky a suroviny jsou opsané z receptů v testovací DB (čísla receptů v popisku).
// Přeneseno z appky (app/scripts/test-suroviny-kroku.ts).
// Spuštění: npx tsx scripts/test-suroviny-kroku.ts
import { surovinyKroku } from '../src/lib/suroviny-kroku';

let chyby = 0;
function eq(krok: string, suroviny: string[], expected: string[], msg: string) {
  const got = surovinyKroku(krok, suroviny.map((name) => ({ name }))).map((i) => suroviny[i]);
  const a = JSON.stringify(got);
  const e = JSON.stringify(expected);
  if (a !== e) {
    chyby++;
    console.log(`✗ ${msg}\n  očekáváno: ${e}\n  dostali:   ${a}`);
  } else console.log(`✓ ${msg}`);
}

// 43 Vepřová pečeně se špenátem a knedlíkem
const pecene = [
  'vepřová krkovice', 'cibule', 'kmín', 'mražený listový špenát', 'česnek', 'máslo', 'hladká mouka', 'mléko', 'sůl, pepř',
  'bramborový knedlík',
];
eq(
  'Maso osol, opepři, posyp kmínem a peč v pekáči na cibuli s trochou vody na 170 °C asi hodinu a půl, občas přelij výpekem.',
  pecene,
  ['vepřová krkovice', 'cibule', 'kmín', 'sůl, pepř'],
  '43/1: „maso“ najde krkovici, „osol, opepři“ sůl a pepř, skloňované kmín a cibule',
);
eq(
  'Na másle udělej světlou jíšku, zalij mlékem a rozmíchej dohladka.',
  pecene,
  ['máslo', 'hladká mouka', 'mléko'],
  '43/2: jíška = mouka; „dohladka“ nenajde „hladkou“ mouku přes přídavné jméno',
);
eq('Přidej rozmražený špenát a vař 10 minut.', pecene, ['mražený listový špenát'], '43/3: špenát, ne „mražený“');
eq('Dochuť solí a prolisovaným česnekem.', pecene, ['česnek', 'sůl, pepř'], '43/4: „solí“');
eq(
  'Maso nakrájej a podávej se špenátem, knedlíkem a výpekem.',
  pecene,
  ['vepřová krkovice', 'mražený listový špenát', 'bramborový knedlík'],
  '43/5: maso, špenát, knedlík',
);

// 34 Svíčková: smetana i šlehačka v jednom receptu
const svickova = ['hovězí zadní (válec nebo svíčková)', 'slanina', 'smetana ke šlehání', 'hladká mouka', 'houskový knedlík, brusinky, šlehačka'];
eq(
  'Smetanu rozmíchej s moukou, vlij do omáčky a 10 minut provař.',
  svickova,
  ['smetana ke šlehání', 'hladká mouka'],
  '34/6: „smetanu“ najde smetanu, ne šlehačku (synonymum jen když chybí stejné slovo)',
);
eq(
  'Maso nakrájej na plátky a podávej s knedlíkem, brusinkami a šlehačkou.',
  svickova,
  ['hovězí zadní (válec nebo svíčková)', 'houskový knedlík, brusinky, šlehačka'],
  '34/7: „šlehačkou“ najde šlehačku, ne smetanu ke šlehání; závorka se nepočítá',
);

// Synonymum ze slovníku, když stejné slovo v receptu není
eq(
  'Těstoviny uvař v osolené vodě a sceď.',
  ['fleky nebo kolínka', 'uzené maso nebo šunka', 'vejce'],
  ['fleky nebo kolínka'],
  '49/1: „těstoviny“ najdou fleky (skupina těstoviny)',
);
eq(
  'Sýr obal v mouce, vejci a strouhance.',
  ['eidam (1,5 cm silné)', 'vejce', 'hladká mouka', 'strouhanka', 'olej na smažení'],
  ['eidam (1,5 cm silné)', 'vejce', 'hladká mouka', 'strouhanka'],
  '59/1: „sýr“ najde eidam, „mouce“ mouku, „vejci“ vejce',
);

// Slova za předložkou se u suroviny nepočítají
eq(
  'Sekanou nakrájej a podávej s kaší a okurkou.',
  ['mleté maso', 'mléko', 'brambory', 'mléko na kaši'],
  [],
  '46/6: „kaší“ nenajde „mléko na kaši“; krok bez suroviny nic neukáže',
);
eq(
  'Smaž na rozpáleném tuku asi 3 minuty z každé strany dozlatova.',
  ['vepřová kotleta bez kosti', 'vejce', 'sádlo nebo olej na smažení'],
  [],
  '41/5: „smaž“ ani „každé“ nic nenajdou',
);

// Pohyblivé „e“ a tvary z postupu
eq('Dochuť cukrem, octem a solí.', ['cukr', 'ocet', 'sůl'], ['cukr', 'ocet', 'sůl'], '37/5: „octem“ najde ocet');
eq(
  'Smetanu rozmíchej se žloutkem a vlij do omáčky.',
  ['smetana ke šlehání', 'žloutek', 'citron'],
  ['smetana ke šlehání', 'žloutek'],
  '82/4: „žloutkem“ najde žloutek',
);
eq('Dochuť muškátem, solí a pepřem.', ['muškátový oříšek', 'sůl, pepř'], ['muškátový oříšek', 'sůl, pepř'], '93/5: „muškátem“ najde muškátový oříšek');
eq('Přidej hrst borůvek.', ['borůvky', 'cukr'], ['borůvky'], '„borůvek“ najde borůvky');
eq(
  'Na krém rozmíchej pudink, cukr a žloutky v části mléka.',
  ['vejce', 'žloutek', 'cukr'],
  ['žloutek', 'cukr'],
  '68/6: „žloutky“ najdou žloutek, ne vejce (stejné slovo má přednost před skupinou)',
);

// Negativní: obecná slova a přídavná jména
eq('Peč na 180 °C asi hodinu, často přelévej výpekem.', pecene, [], 'krok bez suroviny → nic');
eq('Přidej cukr.', ['moučkový cukr', 'vanilkový cukr', 'hladká mouka'], ['moučkový cukr', 'vanilkový cukr'], '„cukr“ najde oba cukry, ne mouku');
eq('Nech vychladnout.', ['čerstvé máslo'], [], '„čerstvé“ (obecné) samo nic nenajde');
eq('Vmíchej hovězí vývar.', ['hovězí'], ['hovězí'], 'jediné přídavné jméno se použije („hovězí“)');
eq('Maso nakrájej.', ['cibule', 'kuřecí prsa'], ['kuřecí prsa'], '„maso“ najde kuřecí');
eq('Maso nakrájej.', ['cibule', 'mrkev'], [], '„maso“ bez masité suroviny nic');
eq('', pecene, [], 'prázdný krok');
eq('Přidej cibuli.', [], [], 'recept bez surovin');

if (chyby) {
  console.log(`\n${chyby} chyb`);
  process.exit(1);
}
console.log('\nVšechny testy surovin u kroku prošly.');
