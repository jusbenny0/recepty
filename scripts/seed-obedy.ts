/**
 * Seed: klasické české obědy a polévky (data v scripts/data/obedy.ts
 * a scripts/data/stare-ceske.ts).
 *
 * Bez přepínačů jen kontrola: rozparsuje suroviny a vypíše, co by vložil.
 * Do databáze nic nezapíše, ani se k ní nepřipojí.
 *
 *   npx tsx scripts/seed-obedy.ts                       # kontrola, bez DB
 *   node --env-file=.env --import tsx scripts/seed-obedy.ts --zapsat --vlastnik <username>
 *
 * Se --zapsat: idempotentní podle názvu (bez ohledu na velikost písmen), recept
 * s existujícím názvem přeskočí. Recepty patří skupině vlastníka (`group`, bez skupiny `private`), vlastník je účet
 * `--vlastnik`. Fotka se vygeneruje lokálně (barevná plocha s názvem), nic se
 * nestahuje z webu. Do ostré databáze jen s Adamovým OK.
 */
import { OBEDY } from "./data/obedy";
import { STARE_CESKE } from "./data/stare-ceske";
import { parseIngredientsText } from "../src/lib/ingredients";
import { placeholderPhoto, placeholderLabel } from "../src/lib/placeholder-photo";

const VSE = [...OBEDY, ...STARE_CESKE];

const args = process.argv.slice(2);
const zapsat = args.includes("--zapsat");
const vlastnikIdx = args.indexOf("--vlastnik");
const vlastnik = vlastnikIdx >= 0 ? args[vlastnikIdx + 1] : undefined;
// --vynechat "Název;Název": recepty, které se nevloží (podobné jídlo už v DB je)
const vynechatIdx = args.indexOf("--vynechat");
const vynechat = new Set(
  (vynechatIdx >= 0 ? args[vynechatIdx + 1] ?? "" : "")
    .split(";")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean),
);

function kontrola() {
  const nazvy = new Set<string>();
  let chyby = 0;
  for (const r of VSE) {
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
    // doba přípravy (plán 5.6): povinná, 1–1440 minut, „rychle“ nejvýš 40 minut
    if (r.minutes === undefined || !Number.isInteger(r.minutes) || r.minutes < 1 || r.minutes > 1440) {
      console.error(`! chybí nebo je neplatná doba přípravy (minutes): ${r.title}`);
      chyby++;
    } else if (r.tags.includes("rychle") && r.minutes > 40) {
      console.error(`! štítek „rychle“, ale ${r.minutes} minut: ${r.title}`);
      chyby++;
    }
    if (r.title.length > 200) {
      console.error(`! dlouhý název: ${r.title}`);
      chyby++;
    }
    const sMnozstvim = ing.filter((i) => i.amount).length;
    console.log(`${r.tags.includes("polevka") ? "polévka" : "oběd   "}  ${r.title}  (${ing.length} surovin, ${sMnozstvim} s množstvím, ${kroky.length} kroků, ${r.servings} porce, ${r.minutes ?? "?"} min)`);
  }
  const obedu = VSE.filter((r) => r.tags.includes("obed")).length;
  console.log(`\nCelkem ${VSE.length} receptů: ${obedu} obědů, ${VSE.length - obedu} polévek. Chyb: ${chyby}.`);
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
  const { defaultGroupIdFor } = await import("../src/lib/skupiny");
  const { eq, sql } = await import("drizzle-orm");

  const [owner] = await db.select({ id: user.id }).from(user).where(eq(user.username, vlastnik.toLowerCase())).limit(1);
  if (!owner) {
    console.error(`Účet „${vlastnik}“ neexistuje.`);
    process.exit(1);
  }
  const groupId = await defaultGroupIdFor(owner.id);

  let vlozeno = 0;
  for (let i = 0; i < VSE.length; i++) {
    const r = VSE[i];
    if (vynechat.has(r.title.toLowerCase())) {
      console.log(`- vynecháno (--vynechat): ${r.title}`);
      continue;
    }
    const [existing] = await db
      .select({ id: recipes.id })
      .from(recipes)
      .where(sql`lower(${recipes.title}) = lower(${r.title})`)
      .limit(1);
    if (existing) {
      console.log(`- přeskočeno (existuje #${existing.id}): ${r.title}`);
      continue;
    }
    const photoKey = await processAndSavePhoto(await placeholderPhoto(r.title, i, placeholderLabel(r.tags)));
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
        prep_minutes: r.minutes ?? null,
        photo_placeholder: true,
        is_favorite: false,
        user_id: owner.id,
        // D2: recepty patří skupině vlastníka (Rodina); vlastník bez skupiny → soukromé
        visibility: groupId !== null ? "group" : "private",
        group_id: groupId,
      })
      .returning({ id: recipes.id });
    vlozeno++;
    console.log(`+ #${row.id} ${r.title}`);
  }
  console.log(`Hotovo: ${vlozeno} vloženo, ${VSE.length - vlozeno} přeskočeno.`);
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
