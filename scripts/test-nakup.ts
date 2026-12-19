/**
 * Nákupní seznam (src/lib/nakup.ts): formát textu jako v appce a „Mám doma“ přes klíče surovin.
 *
 *   npx tsx scripts/test-nakup.ts
 */
import { jeDoma, nakupPolozky, nakupText, prepniDoma, stejnaSurovina } from "../src/lib/nakup";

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

if (chyby) {
  console.log(`\n${chyby} chyb`);
  process.exit(1);
}
console.log("\nVšechny testy nákupního seznamu prošly.");
