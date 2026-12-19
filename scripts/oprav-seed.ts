/**
 * Jednorázová oprava receptů ze seedu v DB podle opravených dat (scripts/data/*.ts).
 *
 * Pro každý recept seedu najde v DB recept stejného názvu (bez ohledu na velikost
 * písmen) s vlastníkem `--vlastnik` (výchozí lenka) a opraví ho JEN tehdy, když je
 * jeho obsah pořád stejný jako při importu 19. 12. 2026 (snímek
 * scripts/data/seed-puvodni.json, commit d78a26f). Recept, který někdo od importu
 * upravil, má variace, nebo není ze seedu (stejný název, jiný obsah), přeskočí
 * a vypíše proč. Opravuje: popis, suroviny, postup, štítky, porce, dobu přípravy.
 * Název, fotku, vlastníka, viditelnost, poznámky ani historii vaření nemění.
 *
 *   DATABASE_URL=postgres://… node --import tsx scripts/oprav-seed.ts            # suchý běh: vypíše změny
 *   DATABASE_URL=postgres://… node --import tsx scripts/oprav-seed.ts --zapsat   # zápis v jedné transakci
 *   … --md soubor.md --jen "Koprová omáčka;Česnečka"                            # čitelný diff vybraných receptů
 *   … --strucne                                                                  # suchý běh jen se souhrnem
 *
 * Do ostré databáze jen s Adamovým OK. Skript na začátku vypíše server a databázi.
 */
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { Pool } from "pg";
import { OBEDY } from "./data/obedy";
import { STARE_CESKE } from "./data/stare-ceske";
import { parseIngredientsText } from "../src/lib/ingredients";

type Tuple = [string, string, string]; // množství, jednotka, název

interface Content {
  description: string;
  servings: number;
  minutes: number | null;
  tags: string[];
  ingredients: Tuple[];
  instructions: string;
}

interface Snapshot extends Content {
  title: string;
}

const args = process.argv.slice(2);
const zapsat = args.includes("--zapsat");
const strucne = args.includes("--strucne");
const argVal = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const vlastnik = (argVal("--vlastnik") ?? "lenka").toLowerCase();
const mdFile = argVal("--md");
const jen = new Set(
  (argVal("--jen") ?? "")
    .split(";")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean),
);

const PUVODNI: Snapshot[] = JSON.parse(readFileSync(join(__dirname, "data", "seed-puvodni.json"), "utf8")).recepty;
const NOVE: Snapshot[] = [...OBEDY, ...STARE_CESKE].map((r) => ({
  title: r.title,
  description: r.description,
  servings: r.servings,
  minutes: r.minutes ?? null,
  tags: r.tags,
  ingredients: parseIngredientsText(r.ingredients).map((i) => [i.amount, i.unit, i.name] as Tuple),
  instructions: r.instructions,
}));

const norm = (c: Content) =>
  JSON.stringify([
    (c.description ?? "").trim(),
    c.servings,
    c.minutes ?? null,
    [...(c.tags ?? [])],
    c.ingredients.map((t) => t.map((x) => (x ?? "").trim())),
    (c.instructions ?? "").replace(/\r\n/g, "\n").trim(),
  ]);

const fmtIng = (t: Tuple) => t.filter(Boolean).join(" ");

/** Řádkový diff (LCS): „  “ stejné, „- “ ubráno, „+ “ přidáno. */
function lineDiff(a: string[], b: string[]): string[] {
  const n = a.length;
  const m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: string[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push(`  ${a[i]}`);
      i++;
      j++;
    } else if (L[i + 1][j] >= L[i][j + 1]) out.push(`- ${a[i++]}`);
    else out.push(`+ ${b[j++]}`);
  }
  while (i < n) out.push(`- ${a[i++]}`);
  while (j < m) out.push(`+ ${b[j++]}`);
  return out;
}

function describeChanges(from: Content, to: Content): { field: string; lines: string[] }[] {
  const out: { field: string; lines: string[] }[] = [];
  if (from.description !== to.description) out.push({ field: "popis", lines: [`- ${from.description}`, `+ ${to.description}`] });
  if (from.servings !== to.servings) out.push({ field: "porce", lines: [`- ${from.servings}`, `+ ${to.servings}`] });
  if ((from.minutes ?? null) !== (to.minutes ?? null)) out.push({ field: "doba (min)", lines: [`- ${from.minutes ?? "–"}`, `+ ${to.minutes ?? "–"}`] });
  if (JSON.stringify(from.tags) !== JSON.stringify(to.tags)) out.push({ field: "štítky", lines: [`- ${from.tags.join(", ")}`, `+ ${to.tags.join(", ")}`] });
  const ia = from.ingredients.map(fmtIng);
  const ib = to.ingredients.map(fmtIng);
  if (JSON.stringify(ia) !== JSON.stringify(ib)) out.push({ field: "suroviny", lines: lineDiff(ia, ib) });
  const sa = from.instructions.split("\n").filter((l) => l.trim());
  const sb = to.instructions.split("\n").filter((l) => l.trim());
  if (JSON.stringify(sa) !== JSON.stringify(sb)) out.push({ field: "postup", lines: lineDiff(sa, sb) });
  return out;
}

interface DbRow {
  id: number;
  title: string;
  description: string | null;
  servings: number;
  prep_minutes: number | null;
  tags: string[];
  ingredients: { amount?: string; unit?: string; name?: string }[];
  instructions: string;
  created_at: Date;
  updated_at: Date;
  updated_at_text: string;
  touched: boolean;
  variations: number;
}

const rowContent = (r: DbRow): Content => ({
  description: r.description ?? "",
  servings: r.servings,
  minutes: r.prep_minutes ?? null,
  tags: r.tags ?? [],
  ingredients: (r.ingredients ?? []).map((i) => [i.amount ?? "", i.unit ?? "", i.name ?? ""] as Tuple),
  instructions: r.instructions ?? "",
});

type Stav =
  | { kind: "opravi"; row: DbRow; to: Snapshot; changes: ReturnType<typeof describeChanges> }
  | { kind: "aktualni"; row: DbRow }
  | { kind: "zmeneno"; row: DbRow; changes: ReturnType<typeof describeChanges> }
  | { kind: "variace"; row: DbRow }
  | { kind: "nenalezeno" }
  | { kind: "vice"; ids: number[] };

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("Chybí DATABASE_URL.");
    process.exit(1);
  }
  const u = new URL(url);
  console.log(`Databáze: ${u.hostname}:${u.port || 5432}/${u.pathname.slice(1)} · vlastník ${vlastnik} · ${zapsat ? "ZÁPIS" : "suchý běh"}`);
  if (PUVODNI.length !== NOVE.length) throw new Error("Snímek a seed nemají stejný počet receptů.");

  const pool = new Pool({ connectionString: url });
  try {
    const owner = await pool.query(`SELECT id FROM "user" WHERE lower(username) = $1`, [vlastnik]);
    if (!owner.rows[0]) throw new Error(`Účet „${vlastnik}“ neexistuje.`);
    const ownerId: string = owner.rows[0].id;

    const res = await pool.query(
      `SELECT r.id, r.title, r.description, r.servings, r.prep_minutes, r.tags, r.ingredients, r.instructions,
              r.created_at, r.updated_at, r.updated_at::text AS updated_at_text,
              (r.updated_at <> r.created_at) AS touched,
              (SELECT count(*)::int FROM recipe_variations v WHERE v.recipe_id = r.id) AS variations
       FROM recipes r WHERE r.user_id = $1`,
      [ownerId],
    );
    const byTitle = new Map<string, DbRow[]>();
    for (const r of res.rows as DbRow[]) {
      const k = r.title.trim().toLowerCase();
      byTitle.set(k, [...(byTitle.get(k) ?? []), r]);
    }

    const stavy: { title: string; stav: Stav }[] = [];
    for (let i = 0; i < NOVE.length; i++) {
      const nove = NOVE[i];
      const puv = PUVODNI.find((p) => p.title === nove.title);
      if (!puv) throw new Error(`Recept „${nove.title}“ není ve snímku (změnil se název?).`);
      const rows = byTitle.get(nove.title.toLowerCase()) ?? [];
      let stav: Stav;
      if (rows.length === 0) stav = { kind: "nenalezeno" };
      else if (rows.length > 1) stav = { kind: "vice", ids: rows.map((r) => r.id) };
      else {
        const row = rows[0];
        const cur = rowContent(row);
        if (norm(cur) === norm(nove)) stav = { kind: "aktualni", row };
        else if (norm(cur) !== norm(puv)) stav = { kind: "zmeneno", row, changes: describeChanges(puv, cur) };
        else if (row.variations > 0) stav = { kind: "variace", row };
        else stav = { kind: "opravi", row, to: nove, changes: describeChanges(cur, nove) };
      }
      stavy.push({ title: nove.title, stav });
    }

    const of = (k: Stav["kind"]) => stavy.filter((s) => s.stav.kind === k);
    for (const { title, stav } of stavy) {
      if (stav.kind === "opravi") {
         const touched = stav.row.touched ? " (updated_at ≠ created_at, obsah ale stejný jako při importu)" : "";
        console.log(`\n✎ #${stav.row.id} ${title}${touched}`);
        if (!strucne) for (const c of stav.changes) {
          console.log(`  [${c.field}]`);
          for (const l of c.lines) if (!l.startsWith("  ")) console.log(`    ${l}`);
        }
      } else if (stav.kind === "zmeneno") {
        console.log(`\n⤼ #${stav.row.id} ${title}: přeskočeno, obsah se od importu liší (${stav.changes.map((c) => c.field).join(", ")}), nejspíš vlastní recept nebo upravený`);
      } else if (stav.kind === "variace") {
        console.log(`\n⤼ #${stav.row.id} ${title}: přeskočeno, má ${stav.row.variations} variací (odkazují na názvy surovin)`);
      } else if (stav.kind === "vice") {
        console.log(`\n⤼ ${title}: přeskočeno, víc receptů stejného názvu (#${stav.ids.join(", #")})`);
      }
    }
    const nen = of("nenalezeno").map((s) => s.title);
    console.log(`\nSouhrn: opraví ${of("opravi").length}, už opraveno ${of("aktualni").length}, přeskočeno ${of("zmeneno").length + of("variace").length + of("vice").length} (změněno ${of("zmeneno").length}, variace ${of("variace").length}, víc stejných ${of("vice").length}), v DB není ${nen.length} z ${NOVE.length}.`);
    if (nen.length) console.log(`V DB není (vlastník ${vlastnik}): ${nen.join("; ")}`);

    if (mdFile) {
      const pick = stavy.filter((s) => jen.size === 0 || jen.has(s.title.toLowerCase()));
      let md = `# Oprava receptů ze seedu: ukázka diffu\n\nSuchý běh \`scripts/oprav-seed.ts\` nad ${u.pathname.slice(1)}. „−“ dnes v DB, „+“ po opravě, řádky beze znaménka se nemění.\n`;
      for (const { title, stav } of pick) {
        md += `\n## ${title}${"row" in stav ? ` (#${stav.row.id})` : ""}\n`;
        if (stav.kind !== "opravi") {
          md += `\nBeze změny: ${stav.kind === "aktualni" ? "už opraveno" : stav.kind === "nenalezeno" ? "v DB není" : "přeskočeno"}.\n`;
          continue;
        }
        for (const c of stav.changes) md += `\n**${c.field[0].toUpperCase()}${c.field.slice(1)}**\n\n\`\`\`diff\n${c.lines.join("\n")}\n\`\`\`\n`;
      }
      writeFileSync(mdFile, md);
      console.log(`Diff uložen: ${mdFile}`);
    }

    if (!zapsat) {
      console.log("\nSuchý běh, nic nezapsáno. Zápis: --zapsat.");
      return;
    }
    const todo = of("opravi");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      for (const { stav } of todo) {
        if (stav.kind !== "opravi") continue;
        const n = stav.to;
        const upd = await client.query(
          `UPDATE recipes
           SET description = $2, servings = $3, prep_minutes = $4, tags = $5::text[], ingredients = $6::jsonb,
               instructions = $7, updated_at = now()
           WHERE id = $1 AND updated_at = $8::timestamptz AND user_id = $9`,
          [
            stav.row.id,
            n.description,
            n.servings,
            n.minutes,
            n.tags,
            JSON.stringify(n.ingredients.map(([amount, unit, name]) => ({ name, amount, unit }))),
            n.instructions,
            stav.row.updated_at_text,
            ownerId,
          ],
        );
        if (upd.rowCount !== 1) throw new Error(`#${stav.row.id} ${n.title} se mezitím změnil, nic nezapsáno.`);
      }
      await client.query("COMMIT");
      console.log(`\nZapsáno: ${todo.length} receptů opraveno v jedné transakci.`);
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
