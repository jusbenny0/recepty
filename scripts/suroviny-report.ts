/**
 * Report slov ze surovin pro údržbu slovníku src/lib/ingredient-aliases.ts (plán 5.7).
 *
 *   npx tsx scripts/suroviny-report.ts                 # jen seed (scripts/data/*), bez DB
 *   node --env-file=.env.test --import tsx scripts/suroviny-report.ts --db   # + recepty z DB (jen SELECT)
 *
 * Vypíše každé slovo ze surovin, jeho klíč (slovník / stemmer) a počet receptů,
 * a zvlášť „kandidáty“: dvojice různých klíčů, které se liší jen koncem
 * a pravidlem předpony se nespojí. Ty se ručně projdou a případně doplní do slovníku.
 */
import { OBEDY } from "./data/obedy";
import { STARE_CESKE } from "./data/stare-ceske";
import { parseIngredientsText } from "../src/lib/ingredients";
import { canon, words, keyInRecipe } from "../src/lib/ingredient-match";
import { INGREDIENT_GROUPS } from "../src/lib/ingredient-aliases";

interface Src {
  title: string;
  ingredients: { name: string }[];
}

async function loadDb(): Promise<Src[]> {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const res = await pool.query(`SELECT title, ingredients FROM recipes`);
    return res.rows.map((r) => ({ title: r.title, ingredients: r.ingredients ?? [] }));
  } finally {
    await pool.end();
  }
}

async function main() {
  const recipes: Src[] = [...OBEDY, ...STARE_CESKE].map((r) => ({ title: r.title, ingredients: parseIngredientsText(r.ingredients) }));
  if (process.argv.includes("--db")) recipes.push(...(await loadDb()));

  const dictKeys = new Set(INGREDIENT_GROUPS.map((g) => g.key));
  const wordCount = new Map<string, number>();
  const keyCount = new Map<string, number>();
  const keyWords = new Map<string, Set<string>>();
  for (const r of recipes) {
    const seenW = new Set<string>();
    const seenK = new Set<string>();
    for (const ing of r.ingredients) {
      for (const w of words(ing.name)) {
        seenW.add(w);
        const k = canon(w);
        seenK.add(k);
        const s = keyWords.get(k) ?? new Set<string>();
        s.add(w);
        keyWords.set(k, s);
      }
    }
    for (const w of seenW) wordCount.set(w, (wordCount.get(w) ?? 0) + 1);
    for (const k of seenK) keyCount.set(k, (keyCount.get(k) ?? 0) + 1);
  }

  console.log(`Receptů: ${recipes.length}, různých slov: ${wordCount.size}, klíčů: ${keyCount.size}\n`);
  console.log("slovo → klíč (zdroj) · receptů");
  for (const [w, n] of [...wordCount].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    const k = canon(w);
    console.log(`  ${w.padEnd(16)} → ${k.padEnd(12)} ${dictKeys.has(k) ? "slovník" : "stemmer"} · ${n}`);
  }

  // kandidáti: různé klíče se společným začátkem (aspoň 3 znaky), které se liší jen
  // koncem (nejvýš 2 znaky navíc na každé straně) a pravidlo předpony je nespojí
  const keys = [...keyCount.keys()].sort();
  const pairs: string[] = [];
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      const a = keys[i];
      const b = keys[j];
      if (keyInRecipe(a, new Set([b]))) continue; // už se spojí
      let p = 0;
      while (p < a.length && p < b.length && a[p] === b[p]) p++;
      if (p >= 3 && a.length - p <= 2 && b.length - p <= 2 && (dictKeys.has(a) === false || dictKeys.has(b) === false)) {
        pairs.push(`  ${a} [${[...keyWords.get(a)!].join(", ")}]  ×  ${b} [${[...keyWords.get(b)!].join(", ")}]`);
      }
    }
  }
  console.log(`\nKandidáti do slovníku (${pairs.length}):`);
  for (const p of pairs) console.log(p);

  // dvojice, které pravidlo předpony spojí (aspoň 4 znaky, jeden je předponou druhého):
  // zkontrolovat, že jde opravdu o stejnou surovinu (např. kopr × kopřivy by byla chyba)
  const merged: string[] = [];
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      const a = keys[i];
      const b = keys[j];
      if (a !== b && keyInRecipe(a, new Set([b]))) {
        merged.push(`  ${a} [${[...keyWords.get(a)!].join(", ")}]  ≈  ${b} [${[...keyWords.get(b)!].join(", ")}]`);
      }
    }
  }
  console.log(`\nSpojené přes předponu (${merged.length}):`);
  for (const m of merged) console.log(m);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
