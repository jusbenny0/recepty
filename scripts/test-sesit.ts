/**
 * Skripty sešitu (stitky-sesit.ts, jednotky-sesit.ts): čisté funkce bez DB.
 *
 *   npx tsx scripts/test-sesit.ts
 */
import { TABULKA, stitkyPo } from "./stitky-sesit";
import { PRED, prevedRadek, otisk, zaseknute, type Radek } from "./jednotky-sesit";
import { scaleIngredient } from "../src/lib/ingredients";

let chyby = 0;
function eq<T>(got: T, expected: T, msg: string) {
  const a = JSON.stringify(got);
  const e = JSON.stringify(expected);
  if (a !== e) {
    chyby++;
    console.log(`✗ ${msg}\n  očekáváno: ${e}\n  dostali:   ${a}`);
  } else console.log(`✓ ${msg}`);
}
const po = (amount: string, name: string, unit?: string) => {
  const v = prevedRadek(unit === undefined ? { amount, name } : { amount, name, unit }).po;
  return [v.amount, v.unit, v.name];
};

// ── štítky ──
eq(stitkyPo([], ["sladke", "dezert", "peceni"]), ["sladke", "dezert", "peceni"], "prázdné štítky → nové");
eq(stitkyPo(["obed", "klasika"], ["maso"]), ["obed", "klasika", "maso"], "nové na konec, staré beze změny");
eq(stitkyPo(["bez-masa"], ["bezmasa", "vanoce"]), ["bez-masa", "vanoce"], "stejný klíč se nepřidá podruhé");
eq(stitkyPo(["obed", "vanoce"], ["vanoce"]), ["obed", "vanoce"], "druhý běh nic nepřidá");
eq(TABULKA.length, 67, "tabulka: 54 sešit + 8 ukázkových + 5 vánočních z importu");
eq(TABULKA.some(([, , , add]) => add.includes("obed")), false, "obed se nepřidává nikdy");
const pocty = new Map<string, number>();
for (const [, , , add] of TABULKA) for (const t of add) pocty.set(t, (pocty.get(t) ?? 0) + 1);
eq(
  ["sladke", "dezert", "snidane", "peceni", "vanoce", "maso", "bezmasa"].map((t) => pocty.get(t)),
  [51, 45, 7, 45, 13, 5, 6],
  "počty přidaných štítků (sladke, dezert, snidane, peceni, vanoce, maso, bezmasa)",
);
eq(TABULKA.find((r) => r[0] === 130), undefined, "#130 Přírodní řízek vanoce nedostane");

// ── jednotky: rozdělení ──
eq(po("400 g", "hladká mouka"), ["400", "g", "hladká mouka"], "400 g → 400 + g");
eq(po("0,5 kg", "hladká mouka"), ["0,5", "kg", "hladká mouka"], "0,5 kg zůstane kg");
eq(po("20 dkg", "moučkový cukr"), ["200", "g", "moučkový cukr"], "dkg → g ×10");
eq(po("0,5 dcl", "oleje (světlý korpus)"), ["50", "ml", "olej (světlý korpus)"], "dcl → ml ×100, název 1. pád, závorka zůstane");
eq(po("1 dl", "mléko"), ["1", "dl", "mléko"], "dl zůstane dl");
eq(po("2–3 lžíce", "mléko"), ["2–3", "lžíce", "mléko"], "rozsah s pomlčkou");
eq(po("250–300 g", "hladká mouka"), ["250–300", "g", "hladká mouka"], "rozsah gramů");
eq(po("1/2 hrnku", "moučkový cukr"), ["1/2", "hrnku", "moučkový cukr"], "hrnek zůstane hrnek (tvar podle čísla)");
eq(po("3 polévkové lžíce", "moučkový cukr"), ["3", "lžíce", "moučkový cukr"], "polévkové lžíce → lžíce");
eq(po("5 vrchovatých lžic", "cukru krupice (světlý korpus)"), ["5", "vrchovatých lžic", "cukr krupice (světlý korpus)"], "vrchovaté lžíce zůstanou celé");
eq(po("1 ks", "vejce"), ["1", "", "vejce"], "ks odpadne");
eq(po("špetka", "soli"), ["1", "špetka", "sůl"], "špetka → 1 špetka, sůl");
eq(po("1 špetka", "sůl"), ["1", "špetka", "sůl"], "1 špetka");
eq(po("3", "vejce"), ["3", "", "vejce"], "kusy bez jednotky");
eq(po("1/3", "světlého těsta (na skořicové těsto)"), ["1/3", "", "světlého těsta (na skořicové těsto)"], "zlomek bez jednotky: 2. pád zůstane");
eq(po("1/2", "kypřicího prášku"), ["1/2", "", "kypřicího prášku"], "½ kypřicího prášku zůstane");

// ── jednotky: zbytek beze změny ──
for (const a of ["1 lžička [?]", "cca 0,5 l", "700 g (6–7 středně velkých)", "1/2 prášku (6 g)", "1 lžička (klidně méně)", "z 1 citronu", "1/2 citronu", "1 vanička", "podle potřeby", "neuvedeno"]) {
  const v = prevedRadek({ amount: a, name: "x" });
  eq([v.po.amount, v.po.unit], [a, ""], `„${a}“ zůstane`);
}
eq(prevedRadek({ amount: "150 g [?]", name: "cukr krupice" }).zbytek, "značka [?]", "[?] se hlásí jako zbytek");

// ── 1. pád jen podle slovníku ──
eq(po("125", "másla", "g"), ["125", "g", "máslo"], "už rozdělený řádek (#49): jen název");
eq(po("", "neuvedeno čokoládová poleva", ""), ["", "", "neuvedeno čokoládová poleva"], "neuvedeno čokoládová poleva zůstane");
eq(po("80 g", "šťávy z citronů, cca 2 větší citrony (lemon curd)"), ["80", "g", "šťáva z citronů, cca 2 větší citrony (lemon curd)"], "šťávy → šťáva");
eq(po("1 lžička", "skořice"), ["1", "lžička", "skořice"], "skořice beze změny");
eq(po("100 g", "mandlové plátky"), ["100", "g", "mandlové plátky"], "neznámý název beze změny");

// ── invariant: číslo + jednotka = původní množství (kromě dkg, dcl, polévkové, ks, špetka) ──
const vzorky = ["400 g", "1 balíček", "2 balíčky", "4 lžíce", "6 lžic", "1/2 lžičky", "3/4 lžičky", "1,5 lžičky", "1 hrnek", "2 hrnky", "1 kelímek", "668 ml", "1000 g"];
for (const a of vzorky) {
  const v = prevedRadek({ amount: a, name: "x" }).po;
  eq(`${v.amount} ${v.unit}`, a, `„${a}“ = množství + jednotka`);
}

// ── idempotence a otisk ──
const radky: Radek[] = [
  { amount: "400 g", name: "hladké mouky" },
  { amount: "3", name: "vejce" },
  { amount: "špetka", name: "soli" },
];
const jednou = radky.map((r) => prevedRadek(r).po);
eq(jednou.map((r) => prevedRadek(r).zmena), [false, false, false], "druhý převod nic nemění");
eq(otisk([{ name: "a", amount: "1" }]), otisk([{ amount: "1", name: "a" }]), "otisk nezávisí na pořadí klíčů");
eq(PRED.length, 54, "otisky pro 54 receptů sešitu");

// ── přepočet ×2 po úpravě ──
eq(zaseknute(radky).length, 1, "před: 400 g hladké mouky se nepřepočte (špetka se nepočítá)");
eq(zaseknute(jednou).length, 0, "po: nic zaseknuté");
eq(scaleIngredient(jednou[0], 2), { name: "hladká mouka", amount: "800", unit: "g" }, "400 g ×2 → 800 g");
eq(scaleIngredient(prevedRadek({ amount: "1/2 hrnku", name: "oleje" }).po, 2), { name: "olej", amount: "1", unit: "hrnek" }, "½ hrnku ×2 → 1 hrnek");

console.log(chyby === 0 ? "\nVšechny testy skriptů sešitu prošly." : `\n${chyby} chyb.`);
process.exit(chyby === 0 ? 0 : 1);
