/**
 * Seed pojmenovaných variací se strukturovanými změnami (F13).
 * Cíl: aby byla ve appce vidět funkcionalita — selektor variací, „Co se změní", proklik z karty.
 *
 * Idempotentní: variace se vloží jen když pro daný recept ještě neexistuje stejný název.
 * Fotky variací: generované stejnou pipeline jako recepty (pro vybrané variace).
 *
 * Spuštění: npx tsx scripts/seed-recipe-variations.ts
 */
import { and, eq, sql } from "drizzle-orm";
import { db } from "../src/db";
import { recipeVariations, recipes, type IngredientChange } from "../src/db/schema";
import { processAndSavePhoto } from "../src/lib/photos";
import { generatePhotoBufferForRecipe } from "./generate-realistic-food-photos";

interface VariationSeed {
  recipeTitle: string;
  name: string;
  description: string;
  changes: IngredientChange[];
  instructions_override?: string;
  withPhoto?: boolean;
}

const VARIATIONS: VariationSeed[] = [
  // ---------- Kuřecí rizoto (uživatelovy příklady) ----------
  {
    recipeTitle: "Kuřecí rizoto",
    name: "Bez masa",
    description: "Maso nahradíme houbami a hráškem, vývar necháme zeleninový. Pro postní dny i pro děti, které maso nejí.",
    changes: [
      { type: "remove", name: "kuřecího masa" },
      { type: "add", ingredient: { name: "hub (žampiony nebo hlíva)", amount: "300", unit: "g" } },
      { type: "add", ingredient: { name: "hrášku", amount: "150", unit: "g" } },
    ],
    instructions_override:
      "Houby orestujte na másle dozlatova, přidejte cibuli a mrkev. Dál postupujte stejně jako u základního receptu — vývar dolévejte po naběračkách a míchejte. Hrášek vmíchejte 5 minut před koncem.",
  },
  {
    recipeTitle: "Kuřecí rizoto",
    name: "S bulgurem místo rýže",
    description: "Rýži vyměníme za bulgur — hotové je o poznání dřív a má oříškovou chuť. Poměr zůstává stejný.",
    changes: [
      { type: "replace", name: "rýže", ingredient: { name: "bulguru", amount: "300", unit: "g" } },
    ],
    instructions_override:
      "Bulgur se vaří kratší dobu než rýže — vývar přilévejte opatrněji a míchejte jen 12–15 minut. Pak nechte 5 minut pod pokličkou dojít.",
  },
  {
    recipeTitle: "Kuřecí rizoto",
    name: "S houbami a masem",
    description: "K základnímu receptu přidáme lesní houby, rizoto je hutnější a voňavější.",
    changes: [
      { type: "add", ingredient: { name: "sušených hub", amount: "30", unit: "g" } },
    ],
    withPhoto: true,
  },

  // ---------- Svíčková ----------
  {
    recipeTitle: "Svíčková na smetaně",
    name: "Na tlakovém hrnci",
    description: "Stejná chuť za třetinu času — 45 minut místo dvou hodin.",
    changes: [
      { type: "add", ingredient: { name: "hovězího vývaru navíc", amount: "200", unit: "ml" } },
    ],
    instructions_override:
      "Vše kromě smetany dejte do tlakového hrnce, přiveďte k varu a duste 35 minut pod tlakem. Poté sundejte tlak, přidejte smetanu, provařte 5 minut a omáčku rozmixujte.",
  },
  {
    recipeTitle: "Svíčková na smetaně",
    name: "Bez smetany",
    description: "Mléčnou variantu nahradíme rýžovým mlékem a zjemníme lžící másla. Pro ty, co nechtějí laktózu.",
    changes: [
      { type: "replace", name: "smetana na šlehání", ingredient: { name: "rýžové smetany na vaření", amount: "200", unit: "ml" } },
      { type: "add", ingredient: { name: "másla na zjemnění", amount: "1", unit: "lžíce" } },
    ],
  },

  // ---------- Hovězí guláš ----------
  {
    recipeTitle: "Hovězí guláš s cibulí",
    name: "Na tmavém pivu",
    description: "Část vody nahradíme tmavým pivem — omáčka je hlubší a lehce karamelová.",
    changes: [
      { type: "replace", name: "2 PL rajčatového protlaku", ingredient: { name: "rajčatového protlaku", amount: "1", unit: "PL" } },
      { type: "add", ingredient: { name: "tmavého piva", amount: "300", unit: "ml" } },
    ],
    withPhoto: true,
  },

  // ---------- Lívance ----------
  {
    recipeTitle: "Lívance s borůvkami",
    name: "Bez lepku",
    description: "Mouku nahradíme bezlepkovou směsí se lžící škrobu, mléko rýžovým nápojem.",
    changes: [
      { type: "replace", name: "hladké mouky", ingredient: { name: "bezlepkové mouky Schär", amount: "250", unit: "g" } },
      { type: "add", ingredient: { name: "kukuřičného škrobu", amount: "1", unit: "lžíce" } },
      { type: "replace", name: "mléka", ingredient: { name: "rýžového nápoje", amount: "200", unit: "ml" } },
    ],
    instructions_override:
      "Těsto nechte 20 minut odpočinout — bezlepková mouka potřebuje čas, aby se pojila. Lívance pečte o chlup déle a na nižším plameni.",
  },
  {
    recipeTitle: "Lívance s borůvkami",
    name: "Kefírová (přes noc)",
    description: "Mléko vyměníme za kefír a těsto necháme kynout přes noc v lednici — lívance jsou nadýchanější.",
    changes: [
      { type: "replace", name: "mléka", ingredient: { name: "kefíru", amount: "250", unit: "ml" } },
    ],
  },
];

async function main() {
  console.log("=== Seed pojmenovaných variací (F13) ===");
  const allRecipes = await db.select().from(recipes);
  let created = 0;
  let skipped = 0;

  for (const seed of VARIATIONS) {
    const recipe = allRecipes.find((r) => r.title === seed.recipeTitle);
    if (!recipe) {
      console.log(`  ! recept nenalezen: ${seed.recipeTitle}`);
      continue;
    }

    const existing = await db
      .select({ id: recipeVariations.id })
      .from(recipeVariations)
      .where(and(eq(recipeVariations.recipe_id, recipe.id), eq(recipeVariations.name, seed.name)));
    if (existing.length) {
      skipped += 1;
      continue;
    }

    let photoKey: string | null = null;
    if (seed.withPhoto) {
      const buffer = await generatePhotoBufferForRecipe(seed.recipeTitle);
      photoKey = await processAndSavePhoto(buffer);
    }

    const [agg] = await db
      .select({ maxOrder: sql<number>`coalesce(max(${recipeVariations.sort_order}), -1)` })
      .from(recipeVariations)
      .where(eq(recipeVariations.recipe_id, recipe.id));

    await db.insert(recipeVariations).values({
      recipe_id: recipe.id,
      name: seed.name,
      description: seed.description,
      changes: { version: 1, ingredients: seed.changes },
      instructions_override: seed.instructions_override ?? null,
      photo_key: photoKey,
      sort_order: (agg?.maxOrder ?? -1) + 1,
      created_by: recipe.user_id,
    });
    created += 1;
    console.log(`  + ${seed.recipeTitle} → „${seed.name}"`);
  }

  const total = await db.select({ id: recipeVariations.id }).from(recipeVariations);
  console.log(`=== Hotovo: ${created} nových variací, ${skipped} přeskočeno, celkem v DB: ${total.length} ===`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Chyba:", err);
    process.exit(1);
  });
