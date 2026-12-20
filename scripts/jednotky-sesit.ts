/**
 * Suroviny Lenčina sešitu pečení (54 receptů, id 30–83): rozdělí množství a jednotku, aby šel
 * přepočet porcí (Adam schválil 20. 12. 2026, rešerše 2 obsah.md bod 1).
 *
 *   {"amount": "400 g", "name": "hladká mouka"}  →  {"amount": "400", "unit": "g", "name": "hladká mouka"}
 *
 * Pravidla:
 *   - čísla množství se nemění; výjimkou je jen sjednocení jednotek dkg → g (×10) a dcl → ml (×100);
 *   - jednotka se přenese tak, jak je napsaná (lžíce/lžic, lžička/lžičky, hrnek/hrnku/hrnky, balíček/balíčky,
 *     kelímek, g, kg, ml, l, dl); „polévkové lžíce“ → „lžíce“; „vrchovaté lžíce/vrchovatých lžic“ zůstanou celé;
 *   - „ks“ odpadne (kusy jsou bez jednotky jako u importovaných receptů: „1 ks vejce“ → „1“ + „vejce“);
 *   - „špetka“ bez čísla → 1 špetka (jako importované recepty);
 *   - název z 2. pádu do 1. pádu jen podle slovníku NAZVY (přesná shoda celého názvu před závorkou),
 *     a ne tam, kde je zlomek bez jednotky („1/3 světlého těsta“ je česky správně);
 *   - řádky se značkou [?], s „cca“, poznámkou v závorce, „z 1 citronu“, „1 vanička“, „neuvedeno“,
 *     „podle chuti/potřeby“ zůstanou beze změny a vypíšou se jako zbytek.
 * Počet a pořadí řádků se nemění. Ostatní sloupce receptu se nemění (jen ingredients a updated_at).
 *
 *   DATABASE_URL=postgres://… node --import tsx scripts/jednotky-sesit.ts                 # suchý běh: změněné řádky před → po, přepočet ×2
 *   DATABASE_URL=postgres://… node --import tsx scripts/jednotky-sesit.ts --md nahled.md  # totéž i do souboru (Markdown)
 *   DATABASE_URL=postgres://… node --import tsx scripts/jednotky-sesit.ts --zapsat        # zápis v jedné transakci
 *
 * Zapisuje jen u receptů, jejichž název i suroviny jsou pořád stejné jako při náhledu (otisk ve
 * skriptu). Jinak recept přeskočí a vypíše proč. Druhý běh hlásí „už hotovo“. Do ostré databáze jen s Adamovým OK.
 */
import { createHash } from "crypto";
import { writeFileSync } from "fs";
import { Pool } from "pg";
import type { Ingredient } from "../src/db/schema";
import { formatIngredientsToText, parseIngredientsText, scaleIngredient } from "../src/lib/ingredients";

/** Surovina, jak je v DB (u sešitu chybí klíč unit). */
export type Radek = { name: string; amount: string; unit?: string };

/** Napsaná jednotka → uložená jednotka a násobek čísla. */
const JEDNOTKY: Record<string, [string, number]> = {
  g: ["g", 1],
  kg: ["kg", 1],
  ml: ["ml", 1],
  l: ["l", 1],
  dl: ["dl", 1],
  dkg: ["g", 10],
  dcl: ["ml", 100],
  lžíce: ["lžíce", 1],
  lžic: ["lžic", 1],
  "polévkové lžíce": ["lžíce", 1],
  "vrchovaté lžíce": ["vrchovaté lžíce", 1],
  "vrchovatých lžic": ["vrchovatých lžic", 1],
  lžička: ["lžička", 1],
  lžičky: ["lžičky", 1],
  hrnek: ["hrnek", 1],
  hrnku: ["hrnku", 1],
  hrnky: ["hrnky", 1],
  balíček: ["balíček", 1],
  balíčky: ["balíčky", 1],
  kelímek: ["kelímek", 1],
  špetka: ["špetka", 1],
  ks: ["", 1],
};

/** 2. pád → 1. pád; klíč je celý název před závorkou (přesná shoda). */
export const NAZVY: Record<string, string> = {
  "33% smetany": "33% smetana",
  "bílého cukru": "bílý cukr",
  "bílého/řeckého jogurtu": "bílý/řecký jogurt",
  bílků: "bílky",
  borůvek: "borůvky",
  "cukru krupice": "cukr krupice",
  "cukru krystal": "cukr krystal",
  "cukru moučka": "cukr moučka",
  "cukru moučka, přesít": "cukr moučka, přesít",
  "cukru na vysypání": "cukr na vysypání",
  "cukru třtinového": "cukr třtinový",
  cukru: "cukr",
  čokopeciček: "čokopecičky",
  "čokolády na vaření": "čokoláda na vaření",
  Goldessy: "Goldessa",
  "hladké chlebové mouky": "hladká chlebová mouka",
  "hladké mouky": "hladká mouka",
  "holandského kakaa": "holandské kakao",
  "hořké čokolády": "hořká čokoláda",
  "hořké čokolády 52 %": "hořká čokoláda 52 %",
  jablek: "jablka",
  "jedlé sody": "jedlá soda",
  kakaa: "kakao",
  "kandovaného ovoce": "kandované ovoce",
  kefíru: "kefír",
  "kukuřičného škrobu": "kukuřičný škrob",
  "kypřicího prášku": "kypřicí prášek",
  "Lotus sušenek": "Lotus sušenky",
  másla: "máslo",
  mléka: "mléko",
  "mixu ořechů": "mix ořechů",
  "moučkového cukru": "moučkový cukr",
  "muškátového oříšku": "muškátový oříšek",
  oleje: "olej",
  "perníkového koření": "perníkové koření",
  "polohrubé mouky": "polohrubá mouka",
  "rozpuštěného másla": "rozpuštěné máslo",
  rumu: "rum",
  slaniny: "slanina",
  "smetany 33 %": "smetana 33 %",
  "smetany ke šlehání": "smetana ke šlehání",
  soli: "sůl",
  "strouhaného kokosu": "strouhaný kokos",
  "strouhaného sýra": "strouhaný sýr",
  "strouhaných vařených brambor": "strouhané vařené brambory",
  "šťávy z citronů, cca 2 větší citrony": "šťáva z citronů, cca 2 větší citrony",
  "třtinového cukru": "třtinový cukr",
  vanilky: "vanilka",
  "vanilkového extraktu": "vanilkový extrakt",
  vody: "voda",
  "zahřáté smetany": "zahřátá smetana",
  "zakysané smetany": "zakysaná smetana",
  "změklého másla": "změklé máslo",
};

const CISLO = String.raw`\d+(?:[.,]\d+)?(?:\/\d+)?(?:\s*[–-]\s*\d+(?:[.,]\d+)?)?`;
const MNOZSTVI = new RegExp(`^(${CISLO})(?:\\s+(.+))?$`);
const JEN_CISLO = new RegExp(`^${CISLO}$`);

/** „20“ × 10 → „200“, „0,5“ × 100 → „50“; rozsah po částech. */
function vynasob(amount: string, k: number): string {
  if (k === 1) return amount;
  return amount.replace(/\d+(?:[.,]\d+)?/g, (n) => {
    const v = Math.round(parseFloat(n.replace(",", ".")) * k * 1000) / 1000;
    return String(v).replace(".", ",");
  });
}

function prevedNazev(name: string): string {
  const m = name.match(/^(.*?)(\s+\(.*)?$/);
  const hlava = m ? m[1] : name;
  const zbytek = m?.[2] ?? "";
  const nove = NAZVY[hlava];
  return nove ? nove + zbytek : name;
}

export type Vysledek = { po: Ingredient; zmena: boolean; zbytek: string | null };

/**
 * Převede jeden řádek. `zbytek` je důvod, proč množství zůstalo, jak bylo (jen u řádků, které
 * obsahují číslo nebo špetku a nešly rozdělit).
 */
export function prevedRadek(r: Radek): Vysledek {
  const amount0 = r.amount ?? "";
  let amount = amount0.trim();
  let unit = (r.unit ?? "").trim();
  let zbytek: string | null = null;

  if (!unit) {
    const m = amount.match(MNOZSTVI);
    if (amount === "špetka") {
      amount = "1";
      unit = "špetka";
    } else if (m && m[2] === undefined) {
      // jen číslo, kusy bez jednotky
    } else if (m && m[2] !== undefined && JEDNOTKY[m[2]]) {
      const [u, k] = JEDNOTKY[m[2]];
      amount = vynasob(m[1], k);
      unit = u;
    } else if (/\d|špetk/.test(amount)) {
      zbytek = amount.includes("[?]") ? "značka [?]" : "nejde rozdělit";
      amount = amount0;
    } else {
      amount = amount0;
    }
  }

  const bezJednotkyZlomek = !unit && JEN_CISLO.test(amount) && /\//.test(amount);
  const name = bezJednotkyZlomek ? r.name : prevedNazev(r.name);
  const po: Ingredient = { name, amount, unit };
  const zmena = po.name !== r.name || po.amount !== amount0 || (r.unit ?? "") !== unit;
  return { po, zmena, zbytek };
}

/** Kanonický JSON (seřazené klíče) a jeho otisk; jsonb pořadí klíčů nedrží. */
export function otisk(ings: Radek[]): string {
  const kan = ings.map((i) => Object.fromEntries(Object.entries(i).sort(([a], [b]) => a.localeCompare(b))));
  return createHash("sha256").update(JSON.stringify(kan)).digest("hex").slice(0, 16);
}

const text = (i: Radek) => [i.amount, i.unit, i.name].filter((x) => x && x.trim()).join(" ");

/**
 * Přepočet ×2: řádek s číslem v množství, který scaleIngredient nechá beze změny, je „zaseknutý“.
 * Špetka se nepřepočítává záměrně (pravidla F1), proto se nepočítá. Recept je správně, když
 * nemá žádný zaseknutý řádek.
 */
export const sCislem = (i: Radek) => /\d/.test(i.amount ?? "") && !/špetk/.test(`${i.amount} ${i.unit ?? ""}`);
export function zaseknute(ings: Radek[]): Radek[] {
  return ings.filter((i) => {
    if (!sCislem(i)) return false;
    const ing: Ingredient = { name: i.name, amount: i.amount, unit: i.unit ?? "" };
    return JSON.stringify(scaleIngredient(ing, 2)) === JSON.stringify(ing);
  });
}

/** Formulář úprav receptu převádí suroviny přes text: co se po cestě tam a zpět změní. */
export function rozbitePoFormulari(ings: Ingredient[]): [Ingredient, Ingredient][] {
  const zpet = parseIngredientsText(formatIngredientsToText(ings));
  const out: [Ingredient, Ingredient][] = [];
  ings.forEach((i, k) => {
    const z = zpet[k];
    if (!z || z.amount !== i.amount || z.unit !== i.unit || z.name !== i.name) out.push([i, z]);
  });
  return out;
}

/** [id, název, otisk surovin před] – stav produkce 20. 12. 2026. */
export const PRED: [number, string, string][] = [
  [30, "Kokosky", "fe64c4653c5be38c"],
  [31, "Vánočka z 6 pramenů", "236a5b600e90fd74"],
  [32, "Perníčky", "85c2c38ebb7da940"],
  [33, "Linecké", "668e5d3d477f195f"],
  [34, "Vosí hnízda", "8531ec64bdb05859"],
  [35, "Svatební koláčky", "3f4f87d448175da1"],
  [36, "Kakaový drobenkový koláč s tvarohem", "07c8c24418facd00"],
  [37, "Krém na cupcakes (vanilkový)", "92b0d2dd56b64cfb"],
  [38, "Tvarohový koláč", "0f7bb326ffa8ecd6"],
  [39, "Tartaletky (a čokoládová ganache)", "a0145a2c34550352"],
  [40, "Žloutkový krém", "b981043b44f7448d"],
  [41, "Palačinky z kokosového mléka s mákem", "c4e098e47b6bd830"],
  [42, "Anglické rohlíky", "a1406c73423db9fe"],
  [43, "Brownies", "88c193ce42b08ca1"],
  [44, "Gâteau invisible aux pommes (Neviditelný jablečný koláč)", "d9b00c5e99da7769"],
  [45, "Ořechové řezy", "be55e9c6bada2604"],
  [46, "Jablečné muffiny (bezlepkové)", "efba7be79918dec2"],
  [47, "Bábovka ala skořicové šneky", "a101e65032833792"],
  [48, "Perníkové crinkles", "dce28bd09348ac34"],
  [49, "Biskupský chlebíček", "63334d217a604598"],
  [50, "Buchty", "59ae18a6946b4e03"],
  [51, "Bábovka ala „šalamounovy řezy“", "1a90c97451501edc"],
  [52, "Hrníčkový koláč s ovocem a drobenkou", "a7df75d626e0f9f8"],
  [53, "Perníkový cheesecake", "0dd611c1f1d4ee29"],
  [54, "Tarte tatin", "331a58445ad1a99d"],
  [55, "Bakery style cookies", "2729a2b9ec90f3a6"],
  [56, "Domácí housky", "96be21010dd0a519"],
  [57, "American brownies", "b1bb7cf4d88dbea0"],
  [58, "Slané kynuté koláče", "0e1f90d867c2e088"],
  [59, "Mokrá kokosová buchta", "3421bf0ccb97b6d7"],
  [60, "Brown butter cookies", "01978fcd9cdd0190"],
  [61, "Kefírové čokoládové řezy", "9ed80704efd64aea"],
  [62, "Kynutý koláč na plech s ovocem a drobenkou", "9f823df6420d3214"],
  [63, "Bílkový krém (Meringue) + Lemon curd (Citronový krém)", "07bb2c878ac97fb8"],
  [64, "Linecké těsto, křehké těsto (Sweet pastry) + Žloutkový krém (Custard, Creme Patisserie, Creme Pat)", "d80709ed226fa1b6"],
  [65, "Čokoládová ganache + Základní ženevský pěnový korpus světlý a kakaový", "b2c75e258d65af7b"],
  [66, "Krém z mascarpone", "53aafa07171b868e"],
  [67, "Tvarohová buchta", "61c1da95967574c6"],
  [68, "Koka sušenky", "cb5fa470ec2566ec"],
  [69, "Bezlepkové muffiny", "756cc8f5ce0fde6d"],
  [70, "Tvarohové šátečky", "b41b0e9401e46aac"],
  [71, "Domácí sušenky", "bb98f9d86e1c6399"],
  [72, "BeBe řezy", "97e714acf0ac398f"],
  [73, "Zebra bábovka", "987ed27e6c392e54"],
  [74, "Míša řezy", "66cc226504b44863"],
  [75, "Skořicové sušenky", "949ac6b4658d70cf"],
  [76, "Papouščí řezy", "086db243c292d11b"],
  [77, "Skořicové vruty", "f3ca4269c539ff20"],
  [78, "Řezy z Koka sušenek", "aa333bb6ae548b5e"],
  [79, "Vdolky", "e2f4d98ee8889c63"],
  [80, "Koláče", "01fdc0a5affa3d97"],
  [81, "Mřížák", "db4c1f7bb6d44cb2"],
  [82, "Banana bread", "3c98d338de116330"],
  [83, "Tvarohové kuličky", "cf54c1ca2eaf0c41"],
];

type Stav = "zmeni" | "hotovo" | "beze-zmeny" | "zmeneno" | "nenalezeno";

async function main() {
  const args = process.argv.slice(2);
  const zapsat = args.includes("--zapsat");
  const vypisOtisky = args.includes("--vypis-otisky");
  const mdIdx = args.indexOf("--md");
  const mdFile = mdIdx >= 0 ? args[mdIdx + 1] : undefined;
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("Chybí DATABASE_URL.");
    process.exit(1);
  }
  const u = new URL(url);
  console.log(`Databáze: ${u.hostname}:${u.port || 5432}/${u.pathname.slice(1)} · ${zapsat ? "ZÁPIS" : "suchý běh"}`);

  const pool = new Pool({ connectionString: url });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (vypisOtisky) {
      const res = await client.query(`SELECT id, title, ingredients FROM recipes WHERE id BETWEEN 30 AND 83 ORDER BY id`);
      for (const r of res.rows) console.log(`  [${r.id}, ${JSON.stringify(r.title)}, "${otisk(r.ingredients)}"],`);
      await client.query("ROLLBACK");
      return;
    }
    const ids = PRED.map((r) => r[0]);
    const res = await client.query(`SELECT id, title, ingredients FROM recipes WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE`, [ids]);
    const db = new Map<number, { title: string; ingredients: Radek[] }>(res.rows.map((r) => [r.id, { title: r.title, ingredients: r.ingredients }]));

    const md: string[] = [];
    const zapis: { id: number; title: string; po: Ingredient[]; otiskPred: string }[] = [];
    const stavy: Record<Stav, number> = { zmeni: 0, hotovo: 0, "beze-zmeny": 0, zmeneno: 0, nenalezeno: 0 };
    let radkuZmen = 0;
    let radkuCelkem = 0;
    let dkgDcl = 0;
    let jenNazev = 0;
    const zbytky: string[] = [];
    let spravnePred = 0;
    let spravnePo = 0;
    let zasekPred = 0;
    let zasekPo = 0;
    let cislenychPred = 0;
    let cislenychPo = 0;
    const formular: string[] = [];
    const prepocet: string[] = [];

    for (const [id, title, otiskPred] of PRED) {
      const cur = db.get(id);
      if (!cur || cur.title !== title) {
        stavy.nenalezeno++;
        md.push(`\n### #${id} ${title}: PŘESKOČÍ (${cur ? `v DB je „${cur.title}“` : "v DB není"})`);
        continue;
      }
      const vysl = cur.ingredients.map(prevedRadek);
      const po = vysl.map((v) => v.po);
      if (otisk(cur.ingredients) !== otiskPred) {
        // už zapsáno (převod je idempotentní), nebo recept mezitím někdo upravil
        if (vysl.every((v) => !v.zmena) && cur.ingredients.every((i) => i.unit !== undefined)) {
          stavy.hotovo++;
        } else {
          stavy.zmeneno++;
          md.push(`\n### #${id} ${title}: PŘESKOČÍ (suroviny se od náhledu změnily)`);
        }
        continue;
      }
      const zmen = vysl.filter((v) => v.zmena).length;
      const chybiUnit = cur.ingredients.some((i) => i.unit === undefined);
      if (zmen === 0 && !chybiUnit) {
        stavy["beze-zmeny"]++;
        continue;
      }
      stavy.zmeni++;
      zapis.push({ id, title, po, otiskPred });

      const zPred = zaseknute(cur.ingredients);
      const zPo = zaseknute(po);
      cislenychPred += cur.ingredients.filter(sCislem).length;
      cislenychPo += po.filter(sCislem).length;
      zasekPred += zPred.length;
      zasekPo += zPo.length;
      if (zPred.length === 0) spravnePred++;
      if (zPo.length === 0) spravnePo++;
      radkuCelkem += cur.ingredients.length;

      md.push(`\n### #${id} ${title} (${zmen} z ${cur.ingredients.length} řádků; ×2 před: ${zPred.length ? `${zPred.length} zaseknutých` : "správně"}, po: ${zPo.length ? `${zPo.length} zaseknutých` : "správně"})`);
      md.push("", "| před | po | ×2 po |", "|---|---|---|");
      vysl.forEach((v, k) => {
        const p = cur.ingredients[k];
        if (v.zbytek) zbytky.push(`#${id} ${title}: „${text(p)}“ (${v.zbytek})`);
        if (!v.zmena) return;
        radkuZmen++;
        if (/\b(dkg|dcl)\b/.test(p.amount)) dkgDcl++;
        if (p.amount === v.po.amount && v.po.unit === (p.unit ?? "")) jenNazev++;
        const s = scaleIngredient(v.po, 2);
        md.push(`| ${text(p)} | **${v.po.amount}** · ${v.po.unit || "–"} · ${v.po.name} | ${text(s)} |`);
      });
      for (const z of zPo) prepocet.push(`#${id} ${title}: „${text(z)}“`);
      for (const [a, b] of rozbitePoFormulari(po).filter(([a]) => /\d/.test(a.amount))) formular.push(`#${id} ${title}: „${text(a)}“ → po uložení formuláře amount „${b?.amount}“, unit „${b?.unit}“, name „${b?.name}“`);
    }

    const souhrn = [
      `Receptů: ${PRED.length} · změní se: ${stavy.zmeni} · už hotovo: ${stavy.hotovo} · beze změny: ${stavy["beze-zmeny"]} · přeskočí: ${stavy.zmeneno + stavy.nenalezeno}`,
      `Řádků surovin v měněných receptech: ${radkuCelkem} · změněných řádků: ${radkuZmen} (z toho jen název 1. pád: ${jenNazev}, převod dkg/dcl: ${dkgDcl}) · u ostatních se doplní jen prázdné pole unit`,
      `Přepočet ×2 (scaleIngredient), recepty bez zaseknutého řádku: před ${spravnePred} z ${stavy.zmeni}, po ${spravnePo} z ${stavy.zmeni}`,
      `Zaseknuté řádky s číslem (bez špetky): před ${zasekPred} z ${cislenychPred}, po ${zasekPo} z ${cislenychPo}`,
      `Řádky beze změny množství (zbytek): ${zbytky.length} · zbylé zaseknuté po úpravě: ${prepocet.length} · změna po uložení formulářem úprav: ${formular.length}`,
    ];
    const vystup = [
      ...souhrn.map((s) => `- ${s}`),
      "\n## Změněné řádky (před → po: množství · jednotka · název, a výsledek přepočtu ×2)",
      ...md,
      "\n## Zbytek: množství zůstalo, jak bylo",
      ...zbytky.map((z) => `- ${z}`),
      "\n## Po úpravě se při ×2 nezmění (zaseknuté)",
      ...prepocet.map((z) => `- ${z}`),
      "\n## Formulář úprav (text tam a zpět) změní řádek s číslem",
      "Text řádku je stejný jako před úpravou, formulář by ho tedy rozložil stejně i dnes. Řádky „podle chuti/potřeby“ a „neuvedeno“ formulář přesune do názvu taky už dnes; nejsou tu.",
      ...(formular.length ? formular.map((z) => `- ${z}`) : ["- nic"]),
    ];
    console.log(vystup.join("\n"));
    if (mdFile) {
      writeFileSync(mdFile, `# Jednotky sešitu: náhled (suchý běh)\n\nDatabáze ${u.hostname}:${u.port || 5432}/${u.pathname.slice(1)}, skript scripts/jednotky-sesit.ts.\n\n${vystup.join("\n")}\n`);
      console.log(`\nNáhled uložen: ${mdFile}`);
    }

    if (!zapsat) {
      await client.query("ROLLBACK");
      console.log("\nSuchý běh, nic nezapsáno. Zápis: --zapsat");
      return;
    }
    for (const z of zapis) {
      const upd = await client.query(`UPDATE recipes SET ingredients = $2::jsonb, updated_at = now() WHERE id = $1`, [z.id, JSON.stringify(z.po)]);
      if (upd.rowCount !== 1) throw new Error(`#${z.id} ${z.title} se nepodařilo zapsat, nic nezapsáno.`);
    }
    await client.query("COMMIT");
    console.log(`\nZapsáno: ${zapis.length} receptů v jedné transakci.`);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

if (process.argv[1]?.endsWith("jednotky-sesit.ts")) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
