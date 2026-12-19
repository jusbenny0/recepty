/**
 * Seed: klasické české obědy a polévky (data v scripts/data/obedy.ts).
 *
 * Bez přepínačů jen kontrola: rozparsuje suroviny a vypíše, co by vložil.
 * Do databáze nic nezapíše, ani se k ní nepřipojí.
 *
 *   npx tsx scripts/seed-obedy.ts                       # kontrola, bez DB
 *   node --env-file=.env --import tsx scripts/seed-obedy.ts --zapsat --vlastnik <username>
 *
 * Se --zapsat: idempotentní podle názvu (bez ohledu na velikost písmen), recept
 * s existujícím názvem přeskočí. Recepty jsou `public`, vlastník je účet
 * `--vlastnik`. Fotka se vygeneruje lokálně (barevná plocha s názvem), nic se
 * nestahuje z webu. Do ostré databáze jen s Adamovým OK.
 */
import sharp from "sharp";
import { OBEDY } from "./data/obedy";
import { parseIngredientsText } from "../src/lib/ingredients";

const args = process.argv.slice(2);
const zapsat = args.includes("--zapsat");
const vlastnikIdx = args.indexOf("--vlastnik");
const vlastnik = vlastnikIdx >= 0 ? args[vlastnikIdx + 1] : undefined;

const BARVY = ["#1b1c1e", "#7a2e1f", "#2f4a2a", "#5b4a1e", "#1f3550", "#4a2a4a"];

function escapeXml(s: string) {
  return s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
}

/** Jednoduchá zástupná fotka 1200×900: barevná plocha a název. */
export async function placeholderPhoto(title: string, index: number): Promise<Buffer> {
  const bg = BARVY[index % BARVY.length];
  const words = title.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > 16) {
      lines.push(line.trim());
      line = w;
    } else {
      line += " " + w;
    }
  }
  if (line.trim()) lines.push(line.trim());
  const text = lines
    .map((l, i) => `<text x="80" y="${560 + (i - lines.length + 1) * 110}" font-family="sans-serif" font-weight="900" font-size="96" fill="#eef0ec">${escapeXml(l)}</text>`)
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="${bg}"/>${text}<text x="80" y="800" font-family="monospace" font-size="40" fill="#8d908c">RECEPTÁŘ · OBĚD</text></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer();
}

function kontrola() {
  const nazvy = new Set<string>();
  let chyby = 0;
  for (const r of OBEDY) {
    const key = r.title.toLowerCase();
    if (nazvy.has(key)) {
      console.error(`! duplicitní název: ${r.title}`);
      chyby++;
    }
    nazvy.add(key);
    const ing = parseIngredientsText(r.ingredients);
    const kroky = r.instructions.split("\n").filter((l) => l.trim());
    if (ing.length < 3 || kroky.length < 3) {
      console.error(`! málo surovin nebo kroků: ${r.title}`);
      chyby++;
    }
    if (r.title.length > 200) {
      console.error(`! dlouhý název: ${r.title}`);
      chyby++;
    }
    const sMnozstvim = ing.filter((i) => i.amount).length;
    console.log(`${r.tags.includes("polevka") ? "polévka" : "oběd   "}  ${r.title}  (${ing.length} surovin, ${sMnozstvim} s množstvím, ${kroky.length} kroků, ${r.servings} porce)`);
  }
  const obedu = OBEDY.filter((r) => r.tags.includes("obed")).length;
  console.log(`\nCelkem ${OBEDY.length} receptů: ${obedu} obědů, ${OBEDY.length - obedu} polévek. Chyb: ${chyby}.`);
  return chyby;
}

async function zapis() {
  if (!vlastnik) {
    console.error("Chybí --vlastnik <username> (účet, kterému recepty patří).");
    process.exit(1);
  }
  // DB se načítá až tady, aby kontrola běžela bez DATABASE_URL.
  const { db } = await import("../src/db");
  const { recipes, user } = await import("../src/db/schema");
  const { processAndSavePhoto } = await import("../src/lib/photos");
  const { eq, sql } = await import("drizzle-orm");

  const [owner] = await db.select({ id: user.id }).from(user).where(eq(user.username, vlastnik.toLowerCase())).limit(1);
  if (!owner) {
    console.error(`Účet „${vlastnik}“ neexistuje.`);
    process.exit(1);
  }

  let vlozeno = 0;
  for (let i = 0; i < OBEDY.length; i++) {
    const r = OBEDY[i];
    const [existing] = await db
      .select({ id: recipes.id })
      .from(recipes)
      .where(sql`lower(${recipes.title}) = lower(${r.title})`)
      .limit(1);
    if (existing) {
      console.log(`- přeskočeno (existuje #${existing.id}): ${r.title}`);
      continue;
    }
    const photoKey = await processAndSavePhoto(await placeholderPhoto(r.title, i));
    const [row] = await db
      .insert(recipes)
      .values({
        title: r.title,
        description: r.description,
        ingredients: parseIngredientsText(r.ingredients),
        instructions: r.instructions,
        photo_key: photoKey,
        tags: r.tags,
        servings: r.servings,
        is_favorite: false,
        user_id: owner.id,
        visibility: "public",
      })
      .returning({ id: recipes.id });
    vlozeno++;
    console.log(`+ #${row.id} ${r.title}`);
  }
  console.log(`Hotovo: ${vlozeno} vloženo, ${OBEDY.length - vlozeno} přeskočeno.`);
}

const chyby = kontrola();
if (zapsat) {
  if (chyby > 0) {
    console.error("Kontrola neprošla, nic se nezapisuje.");
    process.exit(1);
  }
  zapis()
    .then(() => process.exit(0))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
} else {
  console.log("Jen kontrola. Zápis: --zapsat --vlastnik <username>.");
  process.exit(chyby > 0 ? 1 : 0);
}
