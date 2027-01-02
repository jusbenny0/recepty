/**
 * Nákupní seznam (src/lib/nakup.ts): formát textu jako v appce a „Mám doma“ přes klíče surovin.
 *
 *   npx tsx scripts/test-nakup.ts
 */
import { jeDoma, nakupPolozky, nakupText, prepniDoma, stejnaSurovina } from "../src/lib/nakup";
import { formatIngredientsToText, jeNadpis, nazevNadpisu, parseIngredientsText, pocetSurovin, scaleIngredients } from "../src/lib/ingredients";
import { recipeKeys } from "../src/lib/ingredient-match";
import { surovinyKroku } from "../src/lib/suroviny-kroku";

let chyby = 0;
function eq<T>(got: T, expected: T, msg: string) {
  const a = JSON.stringify(got);
  const e = JSON.stringify(expected);
  if (a !== e) {
    chyby++;
    console.log(`✗ ${msg}\n  očekáváno: ${e}\n  dostali:   ${a}`);
  } else console.log(`✓ ${msg}`);
}

// ── stejná surovina přes klíče ──
eq(stejnaSurovina("vejce", "vajíčka"), true, "„vajíčka“ = „vejce“ (skupina ze slovníku)");
eq(stejnaSurovina("Hladká mouka", "hladká mouka"), true, "velikost písmen nevadí");
eq(stejnaSurovina("hladká mouka", "polohrubá mouka"), false, "hladká není polohrubá");
eq(stejnaSurovina("cukr", "moučkový cukr"), false, "„cukr“ není „moučkový cukr“ (shoda oběma směry)");
eq(stejnaSurovina("cibule", "cibuli"), true, "skloňování (stemmer)");
eq(stejnaSurovina("čerstvé máslo", "máslo"), true, "obecné slovo „čerstvé“ se nepočítá");
eq(stejnaSurovina("", "máslo"), false, "prázdný název nic");
eq(stejnaSurovina("mléko", "mlékárna"), false, "jiné slovo se stejným začátkem (dřív porovnání začátku názvu)");

// ── přepínání ──
eq(prepniDoma("máslo", []), ["máslo"], "zaškrtnutí přidá název");
eq(jeDoma("7UP", ["7UP"]), true, "stejný neprázdný název bez klíčů je doma");
eq(prepniDoma("7UP", []), ["7UP"], "zaškrtnutí názvu bez klíčů přidá název");
eq(prepniDoma("7UP", ["7UP"]), [], "další stisk odebere název bez klíčů");
eq(prepniDoma("7up", ["7UP", "7UP"]), [], "odškrtnutí odstraní i staré duplicity názvu bez klíčů");
eq(jeDoma("7UP Zero", ["7UP"]), false, "rozdílné názvy bez klíčů se nespojí");
eq(prepniDoma("Máslo", ["máslo", "cukr"]), ["cukr"], "odškrtnutí odebere stejnou surovinu v jiném tvaru");
eq(jeDoma("smetana ke šlehání", ["smetana"]), false, "„smetana ke šlehání“ má víc klíčů než „smetana“");

// dvě suroviny se stejným klíčem: obě jsou doma, odškrtnutí jedné odškrtne obě (je to stejná věc)
const sul = [{ name: "sůl", amount: "", unit: "" }, { name: "Sůl", amount: "1", unit: "lžička" }];
eq(nakupPolozky({ title: "x", ingredients: sul, baseServings: 4 }, 4, ["sůl"]).map((p) => p.doma), [true, true], "dvě suroviny se stejným klíčem: obě doma");
eq(prepniDoma("Sůl", ["sůl"]), [], "odškrtnutí jedné odebere klíč pro obě");

// ── text jako v appce ──
const r = {
  title: "Svíčková",
  baseServings: 4,
  ingredients: [
    { name: "hovězí zadní", amount: "800", unit: "g" },
    { name: "vejce", amount: "4", unit: "" },
    { name: "sůl", amount: "", unit: "" },
    { name: "smetana ke šlehání", amount: "250", unit: "ml" },
  ],
};
eq(
  nakupText(r, 4),
  ["Nákup na: Svíčková (4 porce)", "- 800 g hovězí zadní", "- 4 vejce", "- sůl", "- 250 ml smetana ke šlehání"].join("\n"),
  "bez „Mám doma“: jen seznam"
);
const t6 = nakupText(r, 6, ["vajíčka", "Sůl"]);
eq(
  t6,
  ["Nákup na: Svíčková (6 porcí)", "- 1,2 kg hovězí zadní", "- 400 ml smetana ke šlehání", "", "Mám doma:", "- 6 vajec", "- sůl"].join("\n"),
  "přepočet na 6 porcí, „Mám doma“ podle klíčů (vajíčka → vejce i po skloňování „vajec“)"
);
eq(t6.includes("- 6 vajec"), true, "přepočtený a skloňovaný název v „Mám doma“");
eq(t6.split("\n")[0], "Nákup na: Svíčková (6 porcí)", "nadpis s porcemi");
eq(nakupText({ ...r, ingredients: [] }, 1), "Nákup na: Svíčková (1 porce)", "recept bez surovin");

// ── skupiny surovin (Těsto:, Krém:), Adam 21. 12. ──
const textSk = ["Těsto:", "250 g hladké mouky", "150 g másla", "2 žloutky", "Na krém:", "250 ml mléka", "200 g másla", "Poleva:"].join("\n");
const sk = parseIngredientsText(textSk);
eq(sk.map(jeNadpis), [true, false, false, false, true, false, false, true], "řádky s dvojtečkou bez množství jsou nadpisy");
eq(formatIngredientsToText(sk), textSk, "text → suroviny → text zachová nadpisy (úprava receptu je nesmaže)");
eq(nazevNadpisu(sk[4]), "Na krém", "nadpis se zobrazuje bez dvojtečky");
eq(pocetSurovin(sk), 5, "nadpisy se nepočítají mezi suroviny");
eq(pocetSurovin(parseIngredientsText("Těsto:\nKrém:")), 0, "recept jen z nadpisů nemá suroviny (server ho odmítne)");
eq(jeNadpis({ name: "2 vejce na potření:", amount: "", unit: "" }), true, "jen podle tvaru: bez množství a s dvojtečkou");
eq(jeNadpis(parseIngredientsText("2 vejce na potření:")[0]), false, "s množstvím to nadpis není");
eq(jeNadpis({ name: "sůl", amount: "", unit: "" }), false, "surovina bez množství a bez dvojtečky není nadpis");
eq(scaleIngredients(sk, 8, 4).filter(jeNadpis).map((i) => i.name), ["Těsto:", "Na krém:", "Poleva:"], "přepočet porcí nadpisy nemění");
eq(recipeKeys({ ingredients: [{ name: "Krém:" }, { name: "mléko" }] }).has("krem"), false, "nadpis „Krém:“ není klíč pro hledání „Co máte doma“");
eq(surovinyKroku("Na krém uvaříme mléko.", sk), [5], "krok „Na krém…“ neoznačí nadpis, jen mléko (index 5)");
const rSk = { title: "Řezy", ingredients: sk, baseServings: 4 };
eq(nakupPolozky(rSk, 4).map((p) => [p.index, p.skupina]), [[1, "Těsto"], [2, "Těsto"], [3, "Těsto"], [5, "Na krém"], [6, "Na krém"]], "položky nákupu mají skupinu a původní index, nadpisy nejsou položky");
eq(
  nakupText(rSk, 4, ["mléko"]),
  ["Nákup na: Řezy (4 porce)", "", "Těsto:", "- 250 g hladké mouky", "- 150 g másla", "- 2 žloutky", "", "Na krém:", "- 200 g másla", "", "Mám doma:", "- 250 ml mléka"].join("\n"),
  "nákup po skupinách, prázdná skupina „Poleva“ vynechaná, „Mám doma“ na konci bez skupin"
);
const bez = [{ name: "mouka", amount: "500", unit: "g" }, { name: "vejce", amount: "2", unit: "" }];
eq(nakupText({ title: "X", ingredients: bez, baseServings: 4 }, 4), "Nákup na: X (4 porce)\n- 500 g mouka\n- 2 vejce", "recept bez skupin beze změny");
eq(nakupPolozky({ title: "X", ingredients: bez, baseServings: 4 }, 4).every((p) => p.skupina === null), true, "bez skupin je skupina null");

if (chyby) {
  console.log(`\n${chyby} chyb`);
  process.exit(1);
}
console.log("\nVšechny testy nákupního seznamu prošly.");
