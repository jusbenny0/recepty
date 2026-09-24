import { and, eq } from "drizzle-orm";
import { db } from "../src/db";
import { recipeVariations, recipes, stickyNotes } from "../src/db/schema";
import { EMPTY_VARIATION_CHANGES } from "../src/lib/variations";

async function migrate() {
  const notes = await db.select({
    id: stickyNotes.id,
    recipeId: stickyNotes.recipe_id,
    text: stickyNotes.text,
    sortOrder: stickyNotes.sort_order,
    ownerId: recipes.user_id,
  }).from(stickyNotes).innerJoin(recipes, eq(recipes.id, stickyNotes.recipe_id));

  let migrated = 0;
  for (const note of notes) {
    const match = note.text.match(/^\s*([^:\n]{1,200})\s*:\s*(.+)$/s);
    if (!match) continue;
    const name = match[1].trim();
    const description = match[2].trim();
    if (!name || !description) continue;

    await db.transaction(async (tx) => {
      const [existing] = await tx.select({ id: recipeVariations.id }).from(recipeVariations).where(and(
        eq(recipeVariations.recipe_id, note.recipeId),
        eq(recipeVariations.name, name),
        eq(recipeVariations.description, description),
      )).limit(1);
      if (!existing) {
        await tx.insert(recipeVariations).values({
          recipe_id: note.recipeId,
          name,
          description,
          changes: EMPTY_VARIATION_CHANGES,
          sort_order: note.sortOrder,
          created_by: note.ownerId,
        });
      }
      await tx.delete(stickyNotes).where(eq(stickyNotes.id, note.id));
    });
    migrated += 1;
  }
  console.log(`Převedeno lístečků: ${migrated}`);
}

migrate().then(() => process.exit(0)).catch((error) => {
  console.error(error);
  process.exit(1);
});
