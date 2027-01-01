/**
 * S3: hledání podle surovin (src/lib/ingredient-match.ts), bez DB, nad daty seedu.
 *
 *   npx tsx scripts/test-ingredients.ts
 */
import { OBEDY } from "./data/obedy";
import { STARE_CESKE } from "./data/stare-ceske";
import { formatIngredientsToText, parseIngredientsText, scaleAmount, scaleIngredient, scaleIngredients } from "../src/lib/ingredients";
import {
  canon,
  commonIngredients,
  completions,
  indexRecipes,
  keyInRecipe,
  matchRecipes,
  parseHave,
  parseTerm,
  recipeKeys,
} from "../src/lib/ingredient-match";

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, detail = "") {
  if (cond) pass++;
  else {
    fail++;
    console.log(`  FAIL ${name}${detail ? `: ${detail}` : ""}`);
  }
}

// ── 1. zadání → klíč ──
const KEYS: [string, string][] = [
  ["hovězí", "hovezi"], ["hovězího", "hovezi"], ["hovězím", "hovezi"], ["HOVĚZÍ", "hovezi"], ["hovezi", "hovezi"],
  ["hovězí maso", "hovezi"], ["Hovězí maso", "hovezi"], ["500 g hovězí", "hovezi"], ["kližka", "hovezi"],
  ["kuře", "kure"], ["kuřecí", "kure"], ["kure", "kure"], ["kuřete", "kure"], ["kuřecí maso", "kure"],
  ["vejce", "vejce"], ["vajec", "vejce"], ["vajíčka", "vejce"], ["Vajíčka", "vejce"], ["vajicka", "vejce"],
  ["smetana", "smetana"], ["smetanu", "smetana"], ["smetanou", "smetana"], ["2 lžíce smetany", "smetana"], ["šlehačka", "smetana"],
  ["brambory", "brambory"], ["brambor", "brambory"], ["bramborami", "brambory"], ["Brambory", "brambory"],
  ["mrkev", "mrkev"], ["trochu mrkve", "mrkev"],
  ["houby", "houby"], ["žampiony", "houby"], ["hub", "houby"],
  ["rýže", "ryze"], ["ryze", "ryze"], ["zelí", "zeli"],
  ["vepřové", "veprove"], ["krkovice", "veprove"], ["bůček", "veprove"], ["vepřové maso", "veprove"],
  ["mleté maso", "mlete"], ["mletého masa", "mlete"],
  ["sýr", "syr"], ["eidam", "syr"], ["tvarohem", "tvaroh"], ["mléko", "mleko"],
  ["knedlíky", "knedlik"], ["nudle", "testoviny"], ["těstoviny", "testoviny"],
  ["čočku", "cocka"], ["hrášek", "hrach"], ["česneku", "cesnek"], ["slaninou", "slanina"],
  ["párky", "parek"], ["kapr", "ryba"], ["špenát", "spenat"], ["paprika", "paprika"], ["jablka", "jablka"],
  ["kyselá okurka", "kysel okurka"],
  // stemmer (plán 5.7)
  ["cibule", "cibul"], ["cibuli", "cibul"], ["cuketa", "cuket"], ["cukety", "cuket"], ["cuketou", "cuket"],
  ["rajče", "rajc"], ["rajčata", "rajcat"],
];
for (const [input, key] of KEYS) {
  const t = parseTerm(input);
  check(`klíč „${input}“`, t?.key === key, `čekáno ${key}, je ${t?.key}`);
}
const keyCases = KEYS.length;

check("rajc ⊂ rajcat (předpona)", keyInRecipe("rajc", new Set(["rajcat"])));
check("cibul ⊂ cibulk (předpona)", keyInRecipe("cibul", new Set([canon("cibulka")])));
check("krátký klíč se přes předponu nespojí (mas × maslo)", !keyInRecipe("mas", new Set(["maslo"])));

// ── 2. věta → suroviny ──
const sentence = parseHave("mám doma hovězí maso a smetanu");
check("„mám doma hovězí maso a smetanu“ → 2 suroviny", sentence.length === 2, JSON.stringify(sentence.map((t) => t.key)));
check("… klíče hovezi, smetana", sentence.map((t) => t.key).join(",") === "hovezi,smetana", sentence.map((t) => t.key).join(","));
check("pole z URL i čárky", parseHave(["hovězí, cibule", "smetanu; mrkev"]).length === 4);
check("duplicitní suroviny se sloučí", parseHave("hovězí, hovězího masa").length === 1);
check("prázdné a výplňová slova", parseHave(" , mám doma, ").length === 0);

// ── 3. nad recepty seedu ──
const SEED = [...OBEDY, ...STARE_CESKE].map((r, i) => ({
  id: i + 1,
  title: r.title,
  tags: r.tags,
  ingredients: parseIngredientsText(r.ingredients),
}));
const IDX = indexRecipes(SEED);
const has = (id: number, key: string) => keyInRecipe(key, recipeKeys(SEED[id - 1]));
const ids = (m: { recipe: { id: number } }[]) => m.map((x) => x.recipe.id).sort((a, b) => a - b);

const hov = matchRecipes(parseHave("hovězí"), IDX);
const hovSm = matchRecipes(parseHave("hovězí, smetana"), IDX);
console.log(`  (seed: ${SEED.length} receptů; hovězí ${hov.matching.length}, hovězí+smetana ${hovSm.matching.length})`);
check("hovězí najde aspoň 3 recepty", hov.matching.length >= 3);
check("průnik hovězí+smetana je neprázdný a menší", hovSm.matching.length > 0 && hovSm.matching.length < hov.matching.length);
check("průnik vrací jen recepty s oběma", hovSm.matching.every((m) => has(m.recipe.id, "hovezi") && has(m.recipe.id, "smetana")));
check("průnik nevynechá recept s oběma", ids(hovSm.matching).length === SEED.filter((r) => has(r.id, "hovezi") && has(r.id, "smetana")).length);
check("Svíčková je v průniku hovězí+smetana", hovSm.matching.some((m) => m.recipe.title.startsWith("Svíčková")));
check("matched u průniku = oba klíče", hovSm.matching.every((m) => m.matched.join(",") === "hovezi,smetana" && m.missing.length === 0));

const unk = matchRecipes(parseHave("hovězí, xyzabc"), IDX);
check("neznámé slovo je known: false", unk.terms[1].known === false && unk.terms[0].known === true);
check("neznámé slovo nezmění průnik", JSON.stringify(ids(unk.matching)) === JSON.stringify(ids(hov.matching)));
const onlyUnk = matchRecipes(parseHave("pastinák"), IDX);
check("jen neznámá surovina → nic (no_match)", onlyUnk.matching.length === 0 && onlyUnk.nearest === null && !onlyUnk.terms[0].known);

const maso = matchRecipes(parseHave("maso"), IDX);
const masoTag = SEED.filter((r) => r.tags.includes("maso")).map((r) => r.id).sort((a, b) => a - b);
check("„maso“ samotné → přesně recepty se štítkem maso", JSON.stringify(ids(maso.matching)) === JSON.stringify(masoTag), `${maso.matching.length} vs ${masoTag.length}`);
check("„mám maso“ totéž", matchRecipes(parseHave("mám maso"), IDX).matching.length === masoTag.length);

// nejbližší shoda: najít dvojici známých surovin bez společného receptu
const probe = ["kapr", "švestky", "hovězí", "kuře", "čočka", "tvaroh", "špenát", "rýže"];
let nearestChecked = false;
for (const a of probe) {
  for (const b of probe) {
    if (a >= b || nearestChecked) continue;
    const r = matchRecipes(parseHave(`${a}, ${b}`), IDX);
    if (r.terms.every((t) => t.known) && r.matching.length === 0 && r.nearest) {
      nearestChecked = true;
      const [ta, tb] = r.terms;
      check(`nejbližší (${a} + ${b}): matched = 1`, r.nearest.matched === 1);
      check(
        `nejbližší (${a} + ${b}): missing = ta druhá`,
        r.nearest.recipes.length > 0 &&
          r.nearest.recipes.every((m) =>
            m.matched.length === 1 && m.missing.length === 1 &&
            ((m.matched[0] === ta.key && m.missing[0] === tb.label) || (m.matched[0] === tb.key && m.missing[0] === ta.label))
          )
      );
    }
  }
}
check("našla se dvojice pro test nejbližší shody", nearestChecked);
// nejbližší s neznámou surovinou: neznámá se v missing neobjeví
const nu = matchRecipes(parseHave("kapr, hovězí, xyzabc"), IDX);
check("nejbližší ignoruje neznámou surovinu", !nu.nearest || nu.nearest.recipes.every((m) => !m.missing.includes("xyzabc")));

// ── 4. známé nepřesnosti a hraniční případy (syntetické recepty) ──
const syn = indexRecipes([
  { id: 1001, tags: ["obed"], ingredients: [{ name: "hovězí vývar" }, { name: "nudle" }] },
  { id: 1002, tags: ["obed"], ingredients: [{ name: "kuřecí vývar" }, { name: "mrkev" }] },
  { id: 1003, tags: ["obed"], ingredients: [{ name: "mletý kmín" }, { name: "brambory" }] },
  { id: 1004, tags: ["obed", "ryba"], ingredients: [{ name: "filé" }] },
]);
check("ZNÁMÁ NEPŘESNOST: „hovězí“ najde i recept jen s hovězím vývarem", ids(matchRecipes(parseHave("mám hovězí"), syn).matching).includes(1001));
check("ZNÁMÁ NEPŘESNOST: „kuře“ najde i recept jen s kuřecím vývarem", ids(matchRecipes(parseHave("kuře"), syn).matching).includes(1002));
check("„mleté maso“ nenajde „mletý kmín“", matchRecipes(parseHave("mleté maso"), syn).terms[0].known === false);
check("„kopr“ nenajde kopřivy", !matchRecipes(parseHave("kopr"), IDX).matching.some((m) => m.recipe.title.startsWith("Kopřiv")));
check("„kopřivy“ najde kopřivovou polévku", matchRecipes(parseHave("kopřivy"), IDX).matching.some((m) => m.recipe.title.startsWith("Kopřiv")));
check("ZNÁMÁ NEPŘESNOST: „list“ (bobkový) se spojí s „listový“ přes předponu", keyInRecipe(canon("list"), new Set([canon("listovy")])));
check("„ryba“ najde recept se štítkem ryba / filé", ids(matchRecipes(parseHave("ryba"), syn).matching).includes(1004));
check("název receptu se nepočítá", matchRecipes(parseHave("ptáček"), indexRecipes([{ id: 1, title: "Španělský ptáček", tags: ["obed"], ingredients: [{ name: "hovězí" }] }])).matching.length === 0);

// ── 4b. F9: koření paprika a vnitřnosti (syntetické recepty) ──
for (const input of ["sladká paprika", "uzená paprika", "pálivá paprika", "mletá paprika", "2 lžíce sladké papriky"]) {
  const t = parseTerm(input);
  check(`klíč „${input}“ = koření`, t?.key === "_paprika_koreni" && t?.label === "paprika (koření)", `je ${t?.key} / ${t?.label}`);
}
check("„paprika“ (zelenina) se přes předponu nespojí s kořením", !keyInRecipe("paprika", new Set(["_paprika_koreni"])));
check("koření paprika se přes předponu nespojí s „koření“", !keyInRecipe("_paprika_koreni", new Set([canon("koreni")])) && !keyInRecipe(canon("koreni"), new Set(["_paprika_koreni"])));
check("recept se sladkou paprikou nemá klíč paprika ani sladk", (() => { const k = recipeKeys({ ingredients: [{ name: "2 lžíce sladká paprika" }] }); return !k.has("paprika") && !k.has("sladk") && k.has("_paprika_koreni"); })());
check("uzená paprika nedá klíč uzené maso", !recipeKeys({ ingredients: [{ name: "1 lžička uzená paprika" }] }).has("uzene"));
check("mletá paprika nedá klíč mletý", !recipeKeys({ ingredients: [{ name: "1 lžička mletá paprika" }] }).has("mlety"));
check("hovězí játra nedají klíč hovězí", (() => { const k = recipeKeys({ ingredients: [{ name: "300 g hovězí játra" }] }); return !k.has("hovezi") && k.has("jatra"); })());
check("„bez kosti“ maso nechá (kotleta, kuřecí prsa)", recipeKeys({ ingredients: [{ name: "4 ks vepřová kotleta bez kosti" }] }).has("veprove") && recipeKeys({ ingredients: [{ name: "500 g kuřecí prsa nebo stehna bez kosti" }] }).has("kure"));
const f9 = indexRecipes([
  { id: 2001, tags: ["obed"], ingredients: [{ name: "800 g hovězí plec" }, { name: "2 lžíce sladká paprika" }] },
  { id: 2002, tags: ["obed"], ingredients: [{ name: "4 ks zelená paprika" }, { name: "vejce" }] },
  { id: 2003, tags: ["polevka"], ingredients: [{ name: "500 g hovězí dršťky (předvařené)" }, { name: "1 lžíce pálivá paprika" }] },
  { id: 2004, tags: ["obed"], ingredients: [{ name: "400 g hovězí játra" }, { name: "cibule" }] },
  { id: 2005, tags: ["polevka"], ingredients: [{ name: "1 kg hovězí kosti" }, { name: "mrkev" }] },
  { id: 2006, tags: ["obed"], ingredients: [{ name: "500 g vepřové plíce" }, { name: "200 g vepřové srdce" }] },
  { id: 2007, tags: ["obed"], ingredients: [{ name: "4 ks vepřová kotleta bez kosti" }] },
  { id: 2008, tags: ["obed"], ingredients: [{ name: "500 g kuřecí prsa nebo stehna bez kosti" }, { name: "200 g kuřecí játra" }] },
  { id: 2009, tags: ["obed"], ingredients: [{ name: "1 kg brambory" }, { name: "1 lžička uzená paprika" }] },
  { id: 2010, tags: ["obed"], ingredients: [{ name: "300 g vepřový mozeček" }, { name: "4 ks vejce" }] },
  { id: 2011, tags: ["obed"], ingredients: [{ name: "5 kuliček nové koření" }, { name: "1 ks bobkový list" }] },
]);
const f9ids = (have: string) => ids(matchRecipes(parseHave(have), f9).matching).join(",");
check("„paprika“ najde jen zeleninu, ne koření", f9ids("paprika") === "2002", f9ids("paprika"));
check("„sladká paprika“ najde recepty s kořením", f9ids("sladká paprika") === "2001,2003,2009", f9ids("sladká paprika"));
check("„hovězí“ nenajde dršťky, játra ani kosti", f9ids("hovězí") === "2001", f9ids("hovězí"));
check("„vepřové“ nenajde plíce, srdce ani mozeček; kotletu bez kosti ano", f9ids("vepřové") === "2007", f9ids("vepřové"));
check("„kuře“ najde prsa bez kosti", f9ids("kuře") === "2008", f9ids("kuře"));
check("„dršťky“ najde dršťky", f9ids("dršťky") === "2003", f9ids("dršťky"));
check("„játra“ najde hovězí i kuřecí játra", f9ids("játra") === "2004,2008", f9ids("játra"));
check("„hovězí játra“ najde játra", f9ids("hovězí játra") === "2004,2008", f9ids("hovězí játra"));
check("„uzené maso“ nenajde uzenou papriku", f9ids("uzené maso") === "", f9ids("uzené maso"));
check("„mozeček“ najde mozeček", f9ids("mozeček") === "2010", f9ids("mozeček"));
const seedHov = matchRecipes(parseHave("hovězí"), IDX).matching.map((m) => m.recipe.title);
check("seed: „hovězí“ nenajde Dršťkovou", !seedHov.some((t) => /Dršťk/i.test(t)), seedHov.join(" | "));
const seedPap = matchRecipes(parseHave("paprika"), IDX).matching.map((m) => m.recipe.title);
check("seed: „paprika“ nenajde guláš jen se sladkou paprikou", seedPap.length > 0 && !seedPap.some((t) => /guláš/i.test(t)), seedPap.join(" | "));

// ── 5. často používané a dokončování ──
const obedy = IDX.filter((r) => r.tags.has("obed"));
const common = commonIngredients(obedy);
check("common: nejvýš 6", common.length > 0 && common.length <= 6, JSON.stringify(common));
check("common: bez běžných zásob", !common.some((c) => ["sul", "pepr", "maslo", "mouk", "cukr", "sadl", "olej", "ocet"].includes(c.key)));
check("common: bez vybraných", !commonIngredients(obedy, ["brambory"]).some((c) => c.key === "brambory"));
const comp = completions("bra", IDX);
check("completions „bra“ → brambory první", comp[0]?.key === "brambory", JSON.stringify(comp));
check("completions „sme“ → smetana", completions("sme", IDX).some((c) => c.key === "smetana"));
check("completions „ci“ → cibule (klíč cibul)", completions("ci", IDX).some((c) => c.key === "cibul" && c.label === "cibule"), JSON.stringify(completions("ci", IDX)));
check("completions „kmi“ → kmín (stemmer, popisek původní tvar)", completions("kmi", IDX).some((c) => c.key === "kmin" && c.label === "kmín"), JSON.stringify(completions("kmi", IDX)));
check("completions z 1 znaku → nic", completions("b", IDX).length === 0);
console.log(`  common: ${common.map((c) => `${c.label} ${c.count}`).join(", ")}`);

// ── 6. přepočet porcí (F1): nikdy méně, hezká čísla, čárka, skloňování ──
const mixedFraction = parseIngredientsText("1 1/2 lžičky soli");
check("smíšený zlomek: správně rozdělená množství, jednotka a název", mixedFraction[0]?.amount === "1 1/2" && mixedFraction[0]?.unit === "lžičky" && mixedFraction[0]?.name === "soli", JSON.stringify(mixedFraction[0]));
check("smíšený zlomek: roundtrip textu", formatIngredientsToText(mixedFraction) === "1 1/2 lžičky soli", formatIngredientsToText(mixedFraction));
check("smíšený zlomek: dvojnásobné množství", formatIngredientsToText(scaleIngredients(mixedFraction, 4, 2)) === "3 lžičky soli", formatIngredientsToText(scaleIngredients(mixedFraction, 4, 2)));
const attachedUnit = parseIngredientsText("500g mouky")[0];
check("připojená jednotka zůstává rozpoznaná", attachedUnit?.amount === "500" && attachedUnit?.unit === "g" && attachedUnit?.name === "mouky", JSON.stringify(attachedUnit));
const sc = (line: string, from: number, to: number) => {
  const ing = parseIngredientsText(line)[0];
  const out = scaleIngredients([ing], to, from)[0];
  return [out.amount, out.unit, out.name].filter(Boolean).join(" ");
};
const F1: [string, number, number, string][] = [
  // g / ml / kg / l: nahoru na 1 / 5 / 10 / 50, kg pod 1 → g, od 1000 zpět na kg
  ["300 g mouka", 6, 4, "200 g mouka"], // 300·4/6 = 200,00000000000003 → ne 210
  ["100 g slanina", 6, 4, "70 g slanina"],
  ["250 ml smetana", 6, 4, "170 ml smetana"],
  ["1 kg hovězí", 6, 4, "700 g hovězí"],
  ["1 kg hovězí", 6, 9, "1,5 kg hovězí"],
  ["1 l mléko", 4, 7, "1,75 l mléko"],
  ["1,2 l voda", 6, 3, "600 ml voda"],
  ["30 g droždí", 4, 3, "25 g droždí"],
  ["7 g sůl", 4, 3, "6 g sůl"],
  ["800 g cibule", 4, 7, "1,4 kg cibule"],
  ["800 g cibule", 4, 3, "600 g cibule"],
  // lžíce, lžičky: na půlky, tvar jednotky podle čísla
  ["2 lžíce hladká mouka", 6, 4, "1½ lžíce hladká mouka"],
  ["1 lžička kmín", 6, 2, "½ lžičky kmín"],
  ["1 lžička kmín", 6, 4, "1 lžička kmín"],
  ["3 lžíce sádlo", 4, 7, "5½ lžíce sádlo"],
  ["4 lžíce olej", 4, 6, "6 lžic olej"],
  ["3 PL sladká paprika", 4, 3, "2½ PL sladká paprika"],
  // kusy: nahoru na celé, velký skok jako rozsah, skloňování
  ["8 vajec", 6, 4, "5–6 vajec"],
  ["4 vejce", 4, 7, "7 vajec"],
  ["4 vejce", 4, 3, "3 vejce"],
  ["2 vejce", 4, 1, "1 vejce"],
  ["2 vejce", 4, 2, "1 vejce"],
  ["3 vejce", 4, 2, "2 vejce"], // 1,5 → 2 (půl kusu a víc nahoru bez rozsahu)
  ["3 vejce", 4, 3, "2–3 vejce"], // 2,25
  ["500 g mouka", 4, 8, "1 kg mouka"],
  ["5 kuliček nového koření", 6, 4, "3–4 kuličky nového koření"],
  ["10 kuliček celého pepře", 6, 4, "7 kuliček celého pepře"],
  ["2 bobkové listy", 6, 2, "1 bobkový list"],
  ["1 bobkový list", 4, 7, "2 bobkové listy"],
  ["4 stroužky česnek", 6, 3, "2 stroužky česnek"],
  ["2 stroužky česneku", 4, 3, "2 stroužky česneku"],
  ["8 stroužků česnek", 4, 2, "4 stroužky česnek"],
  ["1 stroužek česnek", 4, 8, "2 stroužky česnek"],
  ["4 rohlíky", 4, 7, "7 rohlíků"],
  // dělitelné kusy: půlky, pod 1 čtvrtky
  ["2 cibule", 6, 4, "1½ cibule"],
  ["2 cibule", 6, 2, "1 cibule"], // ¾ cibule ne: čtvrtky jen u velké zeleniny
  ["1/2 bílého zelí", 4, 2, "¼ bílého zelí"],
  ["1 citron", 6, 2, "½ citronu"],
  ["1/2 citronu", 4, 8, "1 citron"],
  ["1/4 celeru", 6, 4, "¼ celeru"],
  ["1/4 celeru", 6, 9, "½ celeru"],
  ["2 mrkve", 6, 4, "1½ mrkve"],
  ["4 ks cibule", 4, 3, "3 ks cibule"],
  ["2 ks mrkev", 4, 3, "1½ ks mrkev"],
  ["2 ks vejce", 4, 3, "2 ks vejce"],
  ["2 ks vejce", 6, 4, "1–2 ks vejce"],
  // beze změny
  ["sůl", 4, 8, "sůl"],
  ["1 špetka muškátový oříšek", 4, 8, "1 špetka muškátový oříšek"],
  ["podle chuti cukr", 4, 8, "podle chuti cukr"],
  // rozsah na vstupu
  ["1-2 lžíce cukr", 4, 8, "2–4 lžíce cukr"],
];
for (const [line, from, to, want] of F1) {
  const got = sc(line, from, to);
  check(`F1 ${line} (${from}→${to})`, got === want, `čekáno „${want}“, je „${got}“`);
}
check("F1 stejné porce → beze změny", scaleIngredients(parseIngredientsText("1,5 kg maso"), 4, 4)[0].amount === "1,5");
check("F1 scaleAmount bez jednotky: čárka, půlky", scaleAmount("3/4", 1.5) === "1½" && scaleAmount("1,5", 1 / 3) === "½" && scaleAmount("dle chuti", 2) === "dle chuti");
check("F1 nečíselné množství beze změny", scaleIngredient({ amount: "trochu", unit: "", name: "petrželka" }, 2).amount === "trochu");
// nikdy méně: každé číselné množství seedu po přepočtu ≥ přesná hodnota (horní mez rozsahu)
const num = (a: string) => {
  const t = a.replace("½", ".5").replace("¼", ".25").replace("¾", ".75").replace(",", ".");
  const m = t.match(/^(\d*\.?\d+)(?:–(\d*\.?\d+))?$/);
  return m ? Number(m[2] ?? m[1]) : NaN;
};
const toBase = (amount: number, unit: string) => ({ kg: 1000, l: 1000, dl: 100 } as Record<string, number>)[unit] ? amount * ({ kg: 1000, l: 1000, dl: 100 } as Record<string, number>)[unit] : amount;
let less = 0;
let checked = 0;
for (const r of [...OBEDY, ...STARE_CESKE]) {
  const ings = parseIngredientsText(r.ingredients);
  for (const to of [1, 2, 3, 4, 5, 7, 8, 10]) {
    if (to === r.servings) continue;
    const out = scaleIngredients(ings, to, r.servings);
    ings.forEach((ing, k) => {
      const src = Number(ing.amount.replace(",", ".").replace(/^(\d+)\/(\d+)$/, (_, a, b) => String(Number(a) / Number(b))));
      if (!ing.amount || Number.isNaN(src) || /špet/i.test(ing.unit)) return;
      const got = num(out[k].amount);
      if (Number.isNaN(got)) { less++; console.log(`  nečíselný výsledek: ${ing.amount} ${ing.unit} → ${out[k].amount}`); return; }
      checked++;
      const exact = toBase(src, ing.unit) * to / r.servings;
      if (toBase(got, out[k].unit) + 1e-9 < exact) { less++; console.log(`  méně: ${r.title}: ${ing.amount} ${ing.unit} ${ing.name} → ${out[k].amount} ${out[k].unit} (${to} porcí)`); }
      if (out[k].amount.includes(".")) { less++; console.log(`  tečka: ${out[k].amount}`); }
    });
  }
}
check(`F1 seed: horní mez nikdy pod přesnou hodnotou, bez tečky (${checked} přepočtů)`, less === 0, `${less} chyb`);

console.log(`\nDvojic „zadání → klíč“: ${keyCases}`);
console.log(`Výsledek: ${pass} ok, ${fail} chyb`);
process.exit(fail === 0 ? 0 : 1);
