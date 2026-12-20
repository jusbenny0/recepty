/**
 * Štítky pro recepty z Lenčina sešitu pečení (id 30–83), doplnění 8 ukázkových receptů
 * (id 9–27 bez maso/bezmasa) a štítek `vanoce` na 5 vánočních receptů z importu
 * (Adam schválil 20. 12. 2026, rešerše 2 obsah.md body 2 a 6).
 *
 * Pravidla (jen stávající štítky + nové `peceni` a `vanoce`, `obed` se nepřidává nikdy):
 *   - sešit: `sladke` kromě slaných (#42 Anglické rohlíky, #56 Domácí housky, #58 Slané kynuté koláče);
 *     `dezert` = sladké, které nejsou polotovar (krémy a těsta #37, 40, 63, 64, 65, 66);
 *     `snidane` = housky, rohlíky, vánočka, banana bread, muffiny, palačinky;
 *     `peceni` = všechno, co se peče v troubě (ne krémy #37, 40, 63, 66, palačinky #41,
 *     smažené #79 Vdolky a #83 Tvarohové kuličky, nepečené #34 Vosí hnízda a #72 BeBe řezy);
 *     slané se slaninou → `maso` (#42, #58), #56 → `bezmasa`;
 *   - ukázkové: Svíčková, Guláš, Kuřecí rizoto → `maso`; Smažený sýr, Lívance, Rajská,
 *     Česneková, Hermelín → `bezmasa`;
 *   - `vanoce`: 8 ze sešitu + Vepřový řízek s bramborovým salátem, Smažený kapr, Houbový kuba,
 *     Kapr na černo, Vánoční rybí polévka.
 * Nové štítky se přidávají na konec, stávající zůstávají beze změny (i v pořadí).
 *
 *   DATABASE_URL=postgres://… node --import tsx scripts/stitky-sesit.ts                 # suchý běh: tabulka id | název | před | po
 *   DATABASE_URL=postgres://… node --import tsx scripts/stitky-sesit.ts --md nahled.md  # totéž i do souboru (Markdown)
 *   DATABASE_URL=postgres://… node --import tsx scripts/stitky-sesit.ts --zapsat        # zápis v jedné transakci
 *
 * Zapisuje jen u receptů, jejichž název i štítky jsou pořád stejné jako při náhledu (stav „před“
 * je ve skriptu). Jinak recept přeskočí a vypíše proč. Druhý běh hlásí „už hotovo“.
 * Mění jen `tags` a `updated_at`. Do ostré databáze jen s Adamovým OK.
 */
import { writeFileSync } from "fs";
import { Pool } from "pg";
import { tagKey } from "../src/lib/tag-labels";

/** [id, název, štítky před, štítky k přidání] – stav produkce 20. 12. 2026 po sloučení štítků. */
export const TABULKA: [number, string, string[], string[]][] = [
  [9, "Svíčková na smetaně", ["obed", "klasika"], ["maso"]],
  [10, "Smažený sýr", ["vecere", "rychle"], ["bezmasa"]],
  [11, "Kuřecí rizoto", ["obed"], ["maso"]],
  [12, "Lívance s borůvkami", ["snidane", "dezert"], ["bezmasa"]],
  [13, "Rajská omáčka s knedlíkem", ["obed", "rychle"], ["bezmasa"]],
  [14, "Česneková polévka", ["polevka", "rychle"], ["bezmasa"]],
  [16, "Hovězí guláš s cibulí", ["obed", "klasika"], ["maso"]],
  [27, "Zapečený hermelín s brusinkami", ["vecere", "rychle"], ["bezmasa"]],
  [30, "Kokosky", [], ["sladke", "dezert", "peceni", "vanoce"]],
  [31, "Vánočka z 6 pramenů", [], ["sladke", "dezert", "snidane", "peceni", "vanoce"]],
  [32, "Perníčky", [], ["sladke", "dezert", "peceni", "vanoce"]],
  [33, "Linecké", [], ["sladke", "dezert", "peceni", "vanoce"]],
  [34, "Vosí hnízda", [], ["sladke", "dezert", "vanoce"]],
  [35, "Svatební koláčky", [], ["sladke", "dezert", "peceni"]],
  [36, "Kakaový drobenkový koláč s tvarohem", [], ["sladke", "dezert", "peceni"]],
  [37, "Krém na cupcakes (vanilkový)", [], ["sladke"]],
  [38, "Tvarohový koláč", [], ["sladke", "dezert", "peceni"]],
  [39, "Tartaletky (a čokoládová ganache)", [], ["sladke", "dezert", "peceni"]],
  [40, "Žloutkový krém", [], ["sladke"]],
  [41, "Palačinky z kokosového mléka s mákem", [], ["sladke", "dezert", "snidane"]],
  [42, "Anglické rohlíky", [], ["snidane", "peceni", "maso"]],
  [43, "Brownies", [], ["sladke", "dezert", "peceni"]],
  [44, "Gâteau invisible aux pommes (Neviditelný jablečný koláč)", [], ["sladke", "dezert", "peceni"]],
  [45, "Ořechové řezy", [], ["sladke", "dezert", "peceni"]],
  [46, "Jablečné muffiny (bezlepkové)", [], ["sladke", "dezert", "snidane", "peceni"]],
  [47, "Bábovka ala skořicové šneky", [], ["sladke", "dezert", "peceni"]],
  [48, "Perníkové crinkles", [], ["sladke", "dezert", "peceni", "vanoce"]],
  [49, "Biskupský chlebíček", [], ["sladke", "dezert", "peceni", "vanoce"]],
  [50, "Buchty", [], ["sladke", "dezert", "peceni"]],
  [51, "Bábovka ala „šalamounovy řezy“", [], ["sladke", "dezert", "peceni"]],
  [52, "Hrníčkový koláč s ovocem a drobenkou", [], ["sladke", "dezert", "peceni"]],
  [53, "Perníkový cheesecake", [], ["sladke", "dezert", "peceni", "vanoce"]],
  [54, "Tarte tatin", [], ["sladke", "dezert", "peceni"]],
  [55, "Bakery style cookies", [], ["sladke", "dezert", "peceni"]],
  [56, "Domácí housky", [], ["snidane", "peceni", "bezmasa"]],
  [57, "American brownies", [], ["sladke", "dezert", "peceni"]],
  [58, "Slané kynuté koláče", [], ["peceni", "maso"]],
  [59, "Mokrá kokosová buchta", [], ["sladke", "dezert", "peceni"]],
  [60, "Brown butter cookies", [], ["sladke", "dezert", "peceni"]],
  [61, "Kefírové čokoládové řezy", [], ["sladke", "dezert", "peceni"]],
  [62, "Kynutý koláč na plech s ovocem a drobenkou", [], ["sladke", "dezert", "peceni"]],
  [63, "Bílkový krém (Meringue) + Lemon curd (Citronový krém)", [], ["sladke"]],
  [64, "Linecké těsto, křehké těsto (Sweet pastry) + Žloutkový krém (Custard, Creme Patisserie, Creme Pat)", [], ["sladke", "peceni"]],
  [65, "Čokoládová ganache + Základní ženevský pěnový korpus světlý a kakaový", [], ["sladke", "peceni"]],
  [66, "Krém z mascarpone", [], ["sladke"]],
  [67, "Tvarohová buchta", [], ["sladke", "dezert", "peceni"]],
  [68, "Koka sušenky", [], ["sladke", "dezert", "peceni"]],
  [69, "Bezlepkové muffiny", [], ["sladke", "dezert", "snidane", "peceni"]],
  [70, "Tvarohové šátečky", [], ["sladke", "dezert", "peceni"]],
  [71, "Domácí sušenky", [], ["sladke", "dezert", "peceni"]],
  [72, "BeBe řezy", [], ["sladke", "dezert"]],
  [73, "Zebra bábovka", [], ["sladke", "dezert", "peceni"]],
  [74, "Míša řezy", [], ["sladke", "dezert", "peceni"]],
  [75, "Skořicové sušenky", [], ["sladke", "dezert", "peceni"]],
  [76, "Papouščí řezy", [], ["sladke", "dezert", "peceni"]],
  [77, "Skořicové vruty", [], ["sladke", "dezert", "peceni"]],
  [78, "Řezy z Koka sušenek", [], ["sladke", "dezert", "peceni"]],
  [79, "Vdolky", [], ["sladke", "dezert"]],
  [80, "Koláče", [], ["sladke", "dezert", "peceni"]],
  [81, "Mřížák", [], ["sladke", "dezert", "peceni"]],
  [82, "Banana bread", [], ["sladke", "dezert", "snidane", "peceni"]],
  [83, "Tvarohové kuličky", [], ["sladke", "dezert"]],
  [88, "Vepřový řízek s bramborovým salátem", ["obed", "klasika", "maso"], ["vanoce"]],
  [103, "Smažený kapr s bramborovým salátem", ["obed", "klasika", "ryba"], ["vanoce"]],
  [106, "Houbový kuba", ["obed", "klasika", "bezmasa"], ["vanoce"]],
  [146, "Kapr na černo", ["obed", "klasika", "ryba"], ["vanoce"]],
  [159, "Vánoční rybí polévka", ["polevka", "klasika", "ryba"], ["vanoce"]],
];

/** Štítky po úpravě: původní beze změny + chybějící nové na konec (porovnání podle klíče tagKey). */
export function stitkyPo(pred: readonly string[], pridat: readonly string[]): string[] {
  const out = [...pred];
  const klice = new Set(pred.map(tagKey));
  for (const t of pridat) {
    const k = tagKey(t);
    if (k && !klice.has(k)) {
      out.push(k);
      klice.add(k);
    }
  }
  return out;
}

const stejne = (a: readonly string[], b: readonly string[]) => JSON.stringify(a) === JSON.stringify(b);
const fmt = (t: readonly string[]) => (t.length ? t.join(", ") : "–");

type Stav = "zmeni" | "hotovo" | "zmeneno" | "nenalezeno";

async function main() {
  const args = process.argv.slice(2);
  const zapsat = args.includes("--zapsat");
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
    const ids = TABULKA.map((r) => r[0]);
    const res = await client.query(`SELECT id, title, tags FROM recipes WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE`, [ids]);
    const db = new Map<number, { title: string; tags: string[] }>(res.rows.map((r) => [r.id, { title: r.title, tags: r.tags }]));

    const radky: { id: number; title: string; pred: string[]; po: string[]; stav: Stav; pozn: string }[] = [];
    for (const [id, title, pred, pridat] of TABULKA) {
      const po = stitkyPo(pred, pridat);
      const cur = db.get(id);
      let stav: Stav;
      let pozn = "";
      if (!cur || cur.title !== title) {
        stav = "nenalezeno";
        pozn = cur ? `v DB je „${cur.title}“` : "v DB není";
      } else if (stejne(cur.tags, po)) stav = "hotovo";
      else if (stejne(cur.tags, pred)) stav = "zmeni";
      else {
        stav = "zmeneno";
        pozn = `v DB teď: ${fmt(cur.tags)}`;
      }
      radky.push({ id, title, pred, po, stav, pozn });
    }

    const md: string[] = [
      "| id | název | před | po | stav |",
      "|---:|---|---|---|---|",
      ...radky.map(
        (r) =>
          `| ${r.id} | ${r.title.replace(/\|/g, "\\|")} | ${fmt(r.pred)} | ${fmt(r.po)} | ${
            { zmeni: "změní", hotovo: "už hotovo", zmeneno: `PŘESKOČÍ (změněno od náhledu; ${r.pozn})`, nenalezeno: `PŘESKOČÍ (${r.pozn})` }[r.stav]
          } |`,
      ),
    ];
    console.log(md.join("\n"));

    const pocet = (s: Stav) => radky.filter((r) => r.stav === s).length;
    const souhrnStitku = new Map<string, number>();
    for (const r of radky.filter((r) => r.stav === "zmeni"))
      for (const t of r.po.slice(r.pred.length)) souhrnStitku.set(t, (souhrnStitku.get(t) ?? 0) + 1);
    const souhrn = [
      `Receptů v tabulce: ${radky.length} · změní se: ${pocet("zmeni")} · už hotovo: ${pocet("hotovo")} · přeskočí: ${pocet("zmeneno") + pocet("nenalezeno")}`,
      `Přidané štítky: ${[...souhrnStitku].map(([t, n]) => `${t} ${n}×`).join(", ") || "žádné"}`,
    ];
    console.log("\n" + souhrn.join("\n"));
    if (mdFile) {
      writeFileSync(
        mdFile,
        `# Štítky sešitu: náhled (suchý běh)\n\nDatabáze ${u.hostname}:${u.port || 5432}/${u.pathname.slice(1)}, skript scripts/stitky-sesit.ts.\n\n${souhrn.map((s) => `- ${s}`).join("\n")}\n\n${md.join("\n")}\n`,
      );
      console.log(`Náhled uložen: ${mdFile}`);
    }

    if (!zapsat) {
      await client.query("ROLLBACK");
      console.log("\nSuchý běh, nic nezapsáno. Zápis: --zapsat");
      return;
    }
    let n = 0;
    for (const r of radky.filter((r) => r.stav === "zmeni")) {
      const upd = await client.query(`UPDATE recipes SET tags = $2::text[], updated_at = now() WHERE id = $1 AND tags = $3::text[]`, [r.id, r.po, r.pred]);
      if (upd.rowCount !== 1) throw new Error(`#${r.id} ${r.title} se mezitím změnil, nic nezapsáno.`);
      n++;
    }
    await client.query("COMMIT");
    console.log(`\nZapsáno: ${n} receptů v jedné transakci.`);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

if (process.argv[1]?.endsWith("stitky-sesit.ts")) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
