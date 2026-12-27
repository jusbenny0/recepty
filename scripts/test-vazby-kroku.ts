// Testy ručního přiřazení surovin ke krokům (lib/vazby-kroku.ts). Vymyšlené recepty.
// Spuštění: npx tsx scripts/test-vazby-kroku.ts
import {
  nastavVazbu, nesoulady, odkazNaSurovinu, prectiVazby, premapujVazby, surovinyProKroky, vazbyProVariantu,
  vypisSurovin, overVazby, srovnejSKroky, ztraceneOdkazy, type VazbyKroku,
} from '../src/lib/vazby-kroku';
import { parseIngredientsText } from '../src/lib/ingredients';
import { parseInstructionSteps, textKrokuEditoru, rozdelPostup, rozdelHodnotu, slozPostup, oddelovacVlozeneho } from '../src/lib/steps';

let chyby = 0;
function eq(got: unknown, expected: unknown, msg: string) {
  const a = JSON.stringify(got);
  const e = JSON.stringify(expected);
  if (a !== e) {
    chyby++;
    console.log(`✗ ${msg}\n  očekáváno: ${e}\n  dostali:   ${a}`);
  } else console.log(`✓ ${msg}`);
}

const suroviny = parseIngredientsText('200 g hladké mouky\n2 vejce\n300 ml mléka\n1 špetka soli\n50 g másla');
const kroky = ['Smíchej mouku s mlékem.', 'Přidej vejce a osol.', 'Peč na pánvi.'];
const jmena = (v: VazbyKroku | null, k = kroky, s = suroviny) =>
  surovinyProKroky(k, s, v).map((idx) => idx.map((i) => s[i].name));
const odkaz = (i: number, s = suroviny) => odkazNaSurovinu(s, i);
/** ke kroku „Peč na pánvi.“ přidá máslo, z prvního ubere mléko */
const rucne = () => {
  let v = nastavVazbu(null, kroky, 2, suroviny, [4]);
  v = nastavVazbu(v, kroky, 0, suroviny, [0]);
  return v;
};

eq(jmena(null), [['hladké mouky', 'mléka'], ['vejce', 'soli'], []], 'bez ruční volby platí odhad');
eq(jmena(rucne()), [['hladké mouky'], ['vejce', 'soli'], ['másla']], 'ruční volba přebíjí odhad');
eq(rucne()!.steps.map((s) => s.step).sort(), ['Peč na pánvi.', 'Smíchej mouku s mlékem.'], 'ukládají se jen upravené kroky');
eq(nastavVazbu(rucne(), kroky, 2, suroviny, []) && nastavVazbu(nastavVazbu(rucne(), kroky, 2, suroviny, []), kroky, 0, suroviny, [0, 2]), null, 'návrat k odhadu nic neukládá');

const prehazene = [kroky[2], kroky[0], kroky[1]];
eq(jmena(rucne(), prehazene), [['másla'], ['hladké mouky'], ['vejce', 'soli']], 'volba přežije přeskládání kroků');
eq(jmena(rucne(), kroky, [...suroviny].reverse()), [['hladké mouky'], ['soli', 'vejce'], ['másla']], 'a přeskládání surovin');
eq(jmena(rucne(), ['Peč na pánvi dozlatova.']), [[]], 'změněný text kroku (starší appka) se vrátí k odhadu');
eq(jmena(rucne(), ['  Peč na   pánvi. ']), [['másla']], 'bílé znaky v textu kroku nevadí');

const dvakrat = ['Počkej.', 'Počkej.'];
eq(jmena(nastavVazbu(null, dvakrat, 1, suroviny, [2]), dvakrat), [[], ['mléka']], 'stejný text dvakrát: volba patří druhému výskytu');

const skupiny = parseIngredientsText('Těsto:\n200 ml mléka\nKrém:\n500 ml mléka');
eq(surovinyProKroky(['Hotovo.'], skupiny, nastavVazbu(null, ['Hotovo.'], 0, skupiny, [3])), [[3]], 'stejný název: rozhodne skupina');

const prejmenovane = parseIngredientsText('200 g hladké mouky\n2 vejce\n300 ml mléka\n1 špetka soli\n50 g oleje');
eq(jmena(premapujVazby(rucne(), suroviny, prejmenovane), kroky, prejmenovane)[2], [], 'jiná surovina se stejným množstvím volbu nezdědí');
const upresnene = parseIngredientsText('50 g rozpuštěného másla\n200 g hladké mouky\n2 vejce\n300 ml mléka\n1 špetka soli');
eq(jmena(premapujVazby(rucne(), suroviny, upresnene), kroky, upresnene)[2], ['rozpuštěného másla'], 'přejmenovaná a přesunutá surovina');
const bez = suroviny.slice(0, 4);
eq(jmena(premapujVazby(rucne(), suroviny, bez), kroky, bez)[2], [], 'odebraná surovina z kroku zmizí');
eq(premapujVazby(rucne(), suroviny, bez)!.steps.map((s) => s.step), ['Smíchej mouku s mlékem.'], 'a její volba se neukládá');

// kontrola PR 5, nález 2: podobná surovina nesmí zaskočit za smazanou
const H = ['Hotovo.'];
const u = (s: ReturnType<typeof parseIngredientsText>, i: number) => nastavVazbu(null, H, 0, s, [i]);
const dve = parseIngredientsText('100 ml mléka\n500 ml mléka');
const jen100 = dve.slice(0, 1);
eq(surovinyProKroky(H, jen100, u(dve, 1)), [[]], '500 ml smazáno: 100 ml se nerozsvítí');
eq(premapujVazby(u(dve, 1), dve, jen100), null, 'a vazba se zruší');
eq(ztraceneOdkazy(u(dve, 1)!.steps[0].add, dve, jen100), ['mléka'], 'zrušená vazba se ohlásí');
eq(jmena(premapujVazby(u(dve, 1), dve, parseIngredientsText('100 ml mléka\n400 ml mléka')), H, parseIngredientsText('100 ml mléka\n400 ml mléka')), [['mléka']], 'jen změněné množství vazbu drží');
const stejne = parseIngredientsText('1 lžíce másla\n1 lžíce másla');
eq(surovinyProKroky(H, stejne, u(stejne, 1)), [[1]], 'dva stejné řádky: vybraný druhý svítí druhý');
eq(premapujVazby(u(stejne, 1), stejne, stejne.slice(0, 1)), null, 'po smazání jednoho ze stejných řádků se vazba zruší');
const pazitka = parseIngredientsText('pažitka');
eq(premapujVazby(u(pazitka, 0), pazitka, parseIngredientsText('petržel')), null, 'jiný název bez množství: vazba se zruší');

// nález 5: varianta nahrazuje první řádek, volba druhého zůstává
const smetana = [{ type: 'replace' as const, name: 'mléka', ingredient: { name: 'smetany', amount: '100', unit: 'ml' } }];
const poVariante = [{ name: 'smetany', amount: '100', unit: 'ml' }, dve[1]];
eq(surovinyProKroky(H, poVariante, vazbyProVariantu(u(dve, 1), dve, smetana)), [[1]], 'varianta nepřepíše volbu druhého mléka');
eq(surovinyProKroky(H, poVariante, vazbyProVariantu(u(dve, 0), dve, smetana)), [[0]], 'volbu nahrazeného mléka převezme náhrada');

// nález 1: starší appka mění postup bez pole
const vmichej = ['Vmíchej.', 'Vmíchej.'];
eq(srovnejSKroky(nastavVazbu(null, vmichej, 0, suroviny, [4]), vmichej, ['Vmíchej.']), null, 'smazaný stejný krok: volba nepřeskočí na druhý');
eq(srovnejSKroky(nastavVazbu(null, vmichej, 1, suroviny, [4]), vmichej, ['Vmíchej.']), null, 'ani volba druhého z dvojice');
eq(srovnejSKroky(rucne(), kroky, ['Peč na pánvi dozlatova.', kroky[0]])!.steps.map((s) => s.step), [kroky[0]], 'po změně textu nic nezbyde');
eq(srovnejSKroky(rucne(), kroky, prehazene), rucne(), 'přeskládání volby drží');

// nález 5 a 6: neplatný vstup
const jedna = (step: string, extra: object = {}) => ({ version: 1 as const, steps: [{ step, add: [{ name: 'másla', amount: '50 g' }], remove: [], ...extra }] });
const hazi = (fn: () => unknown) => { try { fn(); return false; } catch { return true; } };
for (const nth of [-1, 1.5, '1', null]) eq(hazi(() => prectiVazby(jedna('A', { nth }))), true, `odmítne pořadí kroku ${JSON.stringify(nth)}`);
eq(hazi(() => overVazby(jedna('Není.'), kroky, suroviny)), true, 'odmítne krok, který v receptu není');
eq(hazi(() => overVazby(jedna(kroky[2], { nth: 1 }), kroky, suroviny)), true, 'odmítne pořadí mimo rozsah');
eq(overVazby(jedna(kroky[2]), kroky, suroviny)!.steps.length, 1, 'platná volba projde');
eq(overVazby(jedna(kroky[2], { add: [{ name: 'kaviáru' }] }), kroky, suroviny), null, 'neznámá surovina se neuloží');
const obri = { version: 1, steps: Array(30).fill({ step: 'x'.repeat(9000), add: [{ name: 'a' }] }) };
eq(hazi(() => prectiVazby(obri)), true, 'limit 200 000 znaků platí i pro objekt');

// nález 3: odsazený starý krok a řádek jen z mezer
for (const text of ['1. Připrav.\n  2. Promíchej.', 'Uvař.\n   \nZalij.']) {
  eq(rozdelPostup(text).kroky.map(textKrokuEditoru), parseInstructionSteps(text), `stejný klíč v editoru i detailu: ${JSON.stringify(text)}`);
}
eq(parseInstructionSteps('1. Připrav.\n  2. Promíchej.'), ['Připrav.', 'Promíchej.'], 'odsazené číslování se odřízne');

eq(prectiVazby(null), null, 'prázdný vstup');
eq(prectiVazby(JSON.stringify(rucne())), rucne(), 'vstup jako JSON text');
eq(prectiVazby({ version: 1, steps: [{ step: 'A', add: [], remove: [] }] }), null, 'krok bez úprav se zahodí');
for (const [spatne, popis] of [
  ['{', 'rozbitý JSON'], [{ version: 2, steps: [] }, 'cizí verze'], [{ version: 1, steps: [{ step: 1 }] }, 'krok bez textu'],
  [{ version: 1, steps: Array(101).fill({ step: 'A', add: [{ name: 'x' }], remove: [] }) }, 'moc kroků'],
  [{ version: 1, steps: [{ step: 'A', add: [{ name: 'x'.repeat(301) }], remove: [] }] }, 'dlouhý název'],
] as const) {
  let hozeno = false;
  try { prectiVazby(spatne); } catch { hozeno = true; }
  eq(hozeno, true, `odmítne: ${popis}`);
}

eq(vypisSurovin(suroviny, [0, 1]), '200 g hladké mouky, 2 vejce', 'výpis „Přidáme“');

const nes = (k: string[], s: string, puvodni: string, v: VazbyKroku | null = null) =>
  nesoulady(k, parseIngredientsText(s), v, parseIngredientsText(puvodni));
const vse = '200 g hladké mouky\n2 vejce';
eq(nes(['Smíchej mouku a vejce.'], vse, vse), [], 'vše sedí');
eq(nes(['Smíchej mouku.'], vse, vse), [{ typ: 'nepouzita', surovina: 1 }], 'surovina v žádném kroku');
eq(nes(['Smíchej mouku a vejce.', 'Přidej mléko.'], vse, `${vse}\n300 ml mléka`), [{ typ: 'odebrana', krok: 1, nazev: 'mléka' }], 'krok zmiňuje odebranou surovinu');
eq(nes(['Přidej 250 g mouky a vejce.'], vse, vse), [{ typ: 'mnozstvi', krok: 0, veVete: '250 g mouky', vSurovinach: '200 g hladké mouky' }], 'jiné množství ve větě');
eq(nes(['Přidej 0,2 kg hladké mouky a 2 vejce.'], vse, vse), [], 'stejné množství v jiné jednotce');
eq(nes(['Peč 30 minut na 180 °C mouku a vejce, 1-2 vejce nech.'], vse, vse), [], 'čas, teplota a rozsah nevadí');
eq(nes(['Přidej 3 vejce a mouku.'], vse, vse), [{ typ: 'mnozstvi', krok: 0, veVete: '3 vejce', vSurovinach: '2 vejce' }], 'kusy bez jednotky');
eq(nes([], vse, vse), [], 'bez postupu nic nehlásí');

// úprava postupu po krocích zachová tvar uloženého textu
for (const [text, popis] of [
  ['Uvař vodu.\nZalij čaj.', 'po řádcích'],
  ['1. Uvař vodu.\n2. Zalij čaj.', 'číslované'],
  ['Krok 1: Uvař vodu.\n\nKrok 2: Zalij\nčaj.', 'bloky s prázdným řádkem'],
] as const) {
  const r = rozdelPostup(text);
  eq(slozPostup(r.kroky, r.oddelovac), text, `rozdělit a složit beze změny: ${popis}`);
  eq(r.kroky.map((k) => k.text), parseInstructionSteps(text), `stejné kroky jako v detailu: ${popis}`);
}
const c = rozdelPostup('1. A\n2. B\n3. C');
eq(slozPostup([c.kroky[2], c.kroky[0]], c.oddelovac), '1. C\n2. A', 'po přesunu se čísla přepíšou');
eq(slozPostup([{ prefix: '', text: 'A\nještě A' }], '\n\n'), 'A ještě A', 'jediný blok se po uložení nerozpadne');
eq(slozPostup([{ prefix: '', text: 'A' }, { prefix: '', text: '  ' }], '\n'), 'A', 'prázdný krok se neukládá');
eq(rozdelHodnotu('Uvař vodu.\n', '\n'), [{ prefix: '', text: 'Uvař vodu.' }, { prefix: '', text: '' }], 'Enter založí další krok');
eq(rozdelHodnotu('1) A\n\n2) B', '\n'), [{ prefix: '1) ', text: 'A' }, { prefix: '2) ', text: 'B' }], 'vložený celý postup');
eq(rozdelHodnotu('A\nB', '\n\n'), null, 'v blocích jeden Enter krok nedělí');
eq(rozdelHodnotu('jeden řádek', '\n'), null, 'bez Enteru se nedělí');
eq(oddelovacVlozeneho('A\nještě A\n\nB'), '\n\n', 'vložené odstavce');
eq(oddelovacVlozeneho('1. A\n2. B\n\n3. C'), '\n', 'vložený číslovaný seznam s mezerou navíc');
eq(oddelovacVlozeneho('A\nB'), '\n', 'vložené řádky');

// 2. kontrola, nález 1: desetinné číslo a záporná teplota nejsou číslování
for (const [radek, cekam] of [
  ['0.5 l vody.', '0.5 l vody.'], ['  1.5 hodiny peč.', '1.5 hodiny peč.'], ['180.5 °C.', '180.5 °C.'], ['-18 °C mraz.', '-18 °C mraz.'],
  ['Krok 1.5 litru.', 'Krok 1.5 litru.'], ['1) Uvař.', 'Uvař.'], ['- 18 minut peč.', '18 minut peč.'], ['Krok 2: Peč.', 'Peč.'], ['2.Peč.', 'Peč.'],
] as const) eq(parseInstructionSteps(`Začni.\n${radek}`)[1], cekam, `předpona: ${JSON.stringify(radek)}`);

// tabulka: po rozdělení, úpravě a složení čte detail stejné kroky jako editor
const bile = (l: string[]) => l.map((x) => x.replace(/\s+/g, ' ').trim());
for (const text of [
  '1. A.\n2. B.\n3. C.', '1) A.\n2) B.\n3) C.', 'Krok 1: A.\nKrok 2: B.\nKrok 3: C.', '- A.\n- B.\n- C.',
  '1.\n- Promíchej.\n\n2. Peč.', 'Připrav.\n  0.5 l vody.\n  -18 °C.\n1.5 hodiny.', '1. 0.5 l vody.\n2. 180.5 °C.\n3. C.',
  'Příprava:\nPromíchej.\n\nPečení:\nPeč.\n\nHotovo.', '1.A.\r\n2.B.\r\n3.C.', '  1. A.\r\n\r\n    2. B.\r\n\r\n  3. C.',
  '1.\nA.\n\n2.\nB.\n\n3.\nC.',
]) {
  const { kroky: k, oddelovac } = rozdelPostup(text);
  const upravy: [string, typeof k][] = [
    ['beze změny', k],
    ['úprava', k.map((x, i) => (i === k.length - 1 ? { ...x, text: '5 minut.' } : x))],
    ['přidání', [...k, { prefix: k[k.length - 1].prefix, text: '2 vejce.' }]],
    ['smazání posledního', k.slice(0, -1)],
    ['smazání prvního', k.slice(1)],
    ['posun', [...k.slice(1), k[0]]],
  ];
  eq(bile(k.map(textKrokuEditoru)), bile(parseInstructionSteps(text)), `editor čte jako detail: ${JSON.stringify(text)}`);
  for (const [popis, nove] of upravy) {
    if (!nove.length) continue;
    eq(bile(parseInstructionSteps(slozPostup(nove, oddelovac))), bile(nove.map(textKrokuEditoru)), `${popis}: ${JSON.stringify(text)}`);
  }
}

// nález 3: starší appka přesune jeden ze stejných kroků
const vua = ['Vmíchej.', 'Upeč.', 'Vmíchej.'];
const volbaVua = nastavVazbu(null, vua, 0, suroviny, [4]);
eq(srovnejSKroky(volbaVua, vua, ['Upeč.', 'Vmíchej.', 'Vmíchej.']), null, 'přesunutý stejný krok: volba se zruší');
eq(srovnejSKroky(volbaVua, vua, vua), volbaVua, 'beze změny kroků volba zůstane');

if (chyby) { console.log(`\n${chyby} chyb`); process.exit(1); }
console.log('\nVše v pořádku.');
