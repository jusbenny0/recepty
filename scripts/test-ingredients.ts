/**
 * S3: hledání podle surovin (src/lib/ingredient-match.ts), bez DB, nad daty seedu.
 *
 *   npx tsx scripts/test-ingredients.ts
 */
import { OBEDY } from "./data/obedy";
import { STARE_CESKE } from "./data/stare-ceske";
import { parseIngredientsText } from "../src/lib/ingredients";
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

console.log(`\nDvojic „zadání → klíč“: ${keyCases}`);
console.log(`Výsledek: ${pass} ok, ${fail} chyb`);
process.exit(fail === 0 ? 0 : 1);
