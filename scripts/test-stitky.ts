/**
 * Štítky (src/lib/tag-labels.ts, normalizeTags v src/lib/recipe-input.ts): klíč, aliasy,
 * popisky a deduplikace. Zapojení do POST/PATCH ověřuje test-api.sh.
 *
 *   npx tsx scripts/test-stitky.ts
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Tile, type Choice } from "../src/app/stitky/RecipeSelection";
import { sharingNotice, tagKey, tagKeys, tagLabel } from "../src/lib/tag-labels";
import { normalizeTags } from "../src/lib/recipe-input";
import { placeholderLabel } from "../src/lib/placeholder-photo";

let chyby = 0;
function eq<T>(got: T, expected: T, msg: string) {
  const a = JSON.stringify(got);
  const e = JSON.stringify(expected);
  if (a !== e) {
    chyby++;
    console.log(`✗ ${msg}\n  očekáváno: ${e}\n  dostali:   ${a}`);
  } else console.log(`✓ ${msg}`);
}

eq(sharingNotice({name:"Vánoce",guests:3}), "Uvidí ho i 3 lidé se sekcí Vánoce.", "varování před sdílením");
eq(sharingNotice({name:"Vánoce",guests:0}), "", "bez hostů");

eq(tagKeys(["# #Vánoce"]), ["vanoce"], "střídání mřížek a mezer");
eq(tagKeys(tagKeys(["# #Vánoce"])), tagKeys(["# #Vánoce"]), "opakovaný průchod");

// ── bez masa ve všech zápisech ──
for (const t of ["bezmasa", "Bez masa", "bez-masa", "Bez-masa", "BEZ MASA", "bezmase", "Bezmasé", "bez masé", " #bezmasa ", "bez_masa", "bez – masa"])
  eq(tagKey(t), "bezmasa", `„${t}“ → bezmasa`);

// ── aliasy ──
eq(tagKey("polivka"), "polevka", "polivka → polevka");
eq(tagKey("Polívka"), "polevka", "Polívka → polevka");
eq(tagKey("Polévka"), "polevka", "Polévka → polevka");
eq(tagKey("s masem"), "maso", "s masem → maso");
eq(tagKey("S-masem"), "maso", "S-masem → maso");
eq(tagKey("Maso"), "maso", "Maso → maso");
eq(tagKey("nedelni"), "nedele", "nedelni → nedele");
eq(tagKey("Nedělní"), "nedele", "Nedělní → nedele");
eq(tagKey("Oběd"), "obed", "Oběd → obed");
eq(tagKey("Rychlé"), "rychle", "Rychlé → rychle");
eq(tagKey("Večeře"), "vecere", "Večeře → vecere");

// ── snídaně, příloha, dezert zůstávají samostatné ──
eq(tagKey("Snídaně"), "snidane", "Snídaně → snidane");
eq(tagKey("Příloha"), "priloha", "Příloha → priloha");
eq(tagKey("Dezert"), "dezert", "Dezert → dezert (žádný alias na sladke)");
eq(tagKey("sladké"), "sladke", "sladké → sladke");
eq(normalizeTags(["Dezert", "Sladké", "dezert"]), ["dezert", "sladke"], "dezert a sladké jsou dva štítky, jen stejné klíče se slučují");

// ── vlastní štítky: jen trim + malá písmena ──
eq(tagKey("  Grilování "), "grilování", "vlastní štítek si nechá diakritiku");
eq(tagKey("Pro Děti"), "pro děti", "vlastní štítek si nechá mezeru");
eq(tagKey("low-carb"), "low-carb", "vlastní štítek si nechá pomlčku");
eq(tagKey("Bez lepku"), "bez lepku", "podobný, ale neznámý štítek se neslučuje");
eq(tagKey(""), "", "prázdný štítek");
eq(tagKey("  # "), "", "jen mřížka je prázdný štítek");

// ── normalizeTags: deduplikace po normalizaci, pořadí prvního výskytu ──
eq(
  normalizeTags(["Bez-masa", "bezmasé", "Bez masa", "Polivka", "polévka", "Oběd", "", "  ", null, "Grilování", "grilování "]),
  ["bezmasa", "polevka", "obed", "grilování"],
  "normalizeTags sloučí aliasy a duplicity"
);
eq(normalizeTags([]), [], "prázdný seznam");
eq(normalizeTags([42]), ["42"], "neřetězcová hodnota se převede na text");
eq(tagKeys(["bez-masa", "Bezmasé", "obed"]), ["bezmasa", "obed"], "tagKeys pro stará data ve výpisu");
eq(tagKeys(null), [], "tagKeys(null)");

// ── popisky ──
eq(tagLabel("bezmasa"), "Bez masa", "popisek bezmasa");
eq(tagLabel("bez-masa"), "Bez masa", "popisek starého zápisu bez-masa");
eq(tagLabel("Bezmasé"), "Bez masa", "popisek starého zápisu Bezmasé");
eq(tagLabel("snidane"), "Snídaně", "popisek snidane");
eq(tagLabel("priloha"), "Příloha", "popisek priloha");
eq(tagLabel("dezert"), "Dezert", "popisek dezert");
eq(tagLabel("maso"), "S masem", "popisek maso");
eq(tagLabel("grilování"), "Grilování", "vlastní štítek s velkým písmenem");

// ── pečení a Vánoce (sešit, 20. 12.) ──
for (const t of ["peceni", "Pečení", "pečení", "#pečení", "PEČENÍ"]) eq(tagKey(t), "peceni", `„${t}“ → peceni`);
for (const t of ["vanoce", "Vánoce", "vánoce", " #Vánoce "]) eq(tagKey(t), "vanoce", `„${t}“ → vanoce`);
eq(tagLabel("peceni"), "Pečení", "popisek peceni");
eq(tagLabel("vanoce"), "Vánoce", "popisek vanoce");
eq(normalizeTags(["Pečení", "sladke", "peceni", "Vánoce"]), ["peceni", "sladke", "vanoce"], "pečení a Vánoce se ukládají jako klíč");

// ── zástupná fotka podle klíče ──
eq(placeholderLabel(["Polivka"]), "RECEPTÁŘ · POLÉVKA", "zástupná fotka pozná polivka");
eq(placeholderLabel(["Oběd"]), "RECEPTÁŘ · OBĚD", "zástupná fotka pozná Oběd");

// ── fotka v dlaždici štítku jde přímo z /api/photos (přes /_next/image vrací 400) ──
const dlazdice = renderToStaticMarkup(createElement(Tile, {
  recipe: { id: 1, title: "Guláš", photo_key: "a.webp", photo_placeholder: false, eligible: true } as Choice,
  onClick: () => {},
}));
eq(dlazdice.match(/<img[^>]* src="([^"]*)"/)?.[1], "/api/photos/a.webp?thumb=1", "fotka dlaždice bez optimalizace Nextu");

console.log(chyby === 0 ? "\nVšechny testy štítků prošly." : `\n${chyby} chyb.`);
process.exit(chyby === 0 ? 0 : 1);
