/**
 * Seed pro kontrolu sloučení štítků: pár veřejných receptů se štítky ve starém zápisu
 * („bez-masa“, „Bezmasé“, „Bez masa“, „polivka“, „s masem“, „nedelni“), jak je mají stará data.
 * Zapisuje přímo do DB (mimo API), aby štítky zůstaly nenormalizované – výpis /recepty je musí
 * sloučit sám přes tagKey. Jen testovací DB (pojistka test-guard), idempotentní podle názvu.
 *
 *   node --env-file=.env.test --import tsx scripts/seed-stitky.ts [--vlastnik admin]
 */
import "./test-guard";
import { placeholderLabel, placeholderPhoto } from "../src/lib/placeholder-photo";

const RECEPTY: { title: string; tags: string[]; ingredients: string[] }[] = [
  { title: "Štítky: Čočka na kyselo", tags: ["obed", "bez-masa"], ingredients: ["čočka", "ocet", "cibule"] },
  { title: "Štítky: Smažený sýr", tags: ["obed", "Bezmasé", "klasika"], ingredients: ["eidam", "strouhanka", "vejce"] },
  { title: "Štítky: Bramboráky", tags: ["Bez masa", "bezmasa", "rychle"], ingredients: ["brambory", "česnek", "majoránka"] },
  { title: "Štítky: Česnečka", tags: ["polivka", "Bez-masa"], ingredients: ["česnek", "brambory", "chléb"] },
  { title: "Štítky: Kulajda", tags: ["Polévka", "bezmasé"], ingredients: ["houby", "smetana", "kopr"] },
  { title: "Štítky: Vepřo knedlo zelo", tags: ["obed", "s masem", "nedelni"], ingredients: ["vepřová plec", "zelí", "knedlík"] },
  { title: "Štítky: Jahodové knedlíky", tags: ["Dezert", "sladké", "snidane"], ingredients: ["jahody", "tvaroh", "mouka"] },
  { title: "Štítky: Grilovaná zelenina", tags: ["Grilování ", "priloha"], ingredients: ["cuketa", "paprika", "olej"] },
];

async function main() {
  const args = process.argv.slice(2);
  const vi = args.indexOf("--vlastnik");
  const vlastnik = (vi >= 0 ? args[vi + 1] : process.env.ADMIN_USERNAME || "admin").toLowerCase();

  const { pool } = await import("../src/db");
  const { processAndSavePhoto } = await import("../src/lib/photos");
  const owner = await pool.query(`SELECT id FROM "user" WHERE username = $1`, [vlastnik]);
  if (!owner.rows[0]) {
    console.error(`Účet „${vlastnik}“ neexistuje.`);
    process.exit(1);
  }
  let vlozeno = 0;
  for (const [i, r] of RECEPTY.entries()) {
    const ex = await pool.query(`SELECT id FROM recipes WHERE title = $1`, [r.title]);
    if (ex.rows[0]) continue;
    const photoKey = await processAndSavePhoto(await placeholderPhoto(r.title, i, placeholderLabel(r.tags)));
    const row = await pool.query(
      `INSERT INTO recipes (title, ingredients, instructions, photo_key, photo_placeholder, tags, servings, user_id, visibility)
       VALUES ($1, $2::jsonb, $3, $4, true, $5::text[], 4, $6, 'public') RETURNING id`,
      [r.title, JSON.stringify(r.ingredients.map((name) => ({ name, amount: "", unit: "" }))), "Uvařit podle chuti.", photoKey, r.tags, owner.rows[0].id]
    );
    vlozeno++;
    console.log(`+ #${row.rows[0].id} ${r.title} [${r.tags.join(", ")}]`);
  }
  console.log(`Hotovo: ${vlozeno} vloženo, ${RECEPTY.length - vlozeno} už existovalo.`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
