/**
 * Smazání účtu a jeho receptů (D2, O2 v docs/PRODUKCE.md kap. 6.1 a 11).
 * Mimo soubor s "use server": každá exportovaná funkce tam je veřejně volatelná akce.
 *
 * - Skupinové recepty (visibility 'group', staré 'public', s group_id) zůstávají skupině: user_id → NULL (FK ON DELETE SET NULL),
 *   vidí je dál členové skupiny, upravují je správci skupiny (owner/admin) a admin aplikace.
 * - Ostatní recepty účtu (soukromé, i v Koši) se smažou natrvalo včetně variací, lístečků atd. (kaskáda) a souborů fotek.
 * - Žádný převod receptů na admina (dřív deleteUser v src/app/actions/users.ts).
 * - Kaskády účtu: session, account, user_favorites, recipe_decisions, recipe_editors, group_members.
 *
 * - D5: skupiny, které účet vlastní, nejdřív předá nejstaršímu správci, jinak nejstaršímu členovi; skupinu, kde je sám, smaže
 *   (handOverGroupsBeforeDelete v src/lib/skupiny.ts, PRODUKCE.md 6.1 krok 1). Recepty takové skupiny jsou pak soukromé a smažou se.
 *
 * Zatím neřeší (D6): snímek jména autora u skupinových receptů (sloupec zatím není, recept bez autora ukazuje jen skupinu).
 */
import { pool } from "@/db";
import { deleteUnreferencedPhotos } from "@/lib/trash";
import { handOverGroupsBeforeDelete } from "@/lib/skupiny";

export interface DeleteAccountStats {
  smazanoReceptu: number;
  ponechanoSkupine: number;
}

export async function deleteAccountWithRecipes(userId: string): Promise<DeleteAccountStats> {
  const client = await pool.connect();
  const photoKeys: string[] = [];
  let stats: DeleteAccountStats = { smazanoReceptu: 0, ponechanoSkupine: 0 };
  try {
    await client.query("BEGIN");
    await handOverGroupsBeforeDelete(client, userId);
    const own = await client.query<{ id: number; keep: boolean }>(
      `SELECT id, (visibility IN ('group', 'public') AND group_id IS NOT NULL) AS keep
       FROM recipes WHERE user_id = $1 FOR UPDATE`,
      [userId]
    );
    const toDelete = own.rows.filter((r) => !r.keep).map((r) => r.id);
    if (toDelete.length > 0) {
      const vars = await client.query<{ photo_key: string }>(
        `SELECT photo_key FROM recipe_variations WHERE recipe_id = ANY($1::int[]) AND photo_key IS NOT NULL`,
        [toDelete]
      );
      const del = await client.query<{ photo_key: string }>(
        `DELETE FROM recipes WHERE id = ANY($1::int[]) RETURNING photo_key`,
        [toDelete]
      );
      for (const r of del.rows) if (r.photo_key) photoKeys.push(r.photo_key);
      for (const r of vars.rows) if (r.photo_key) photoKeys.push(r.photo_key);
    }
    await client.query(`DELETE FROM "user" WHERE id = $1`, [userId]);
    await client.query("COMMIT");
    stats = { smazanoReceptu: toDelete.length, ponechanoSkupine: own.rows.length - toDelete.length };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  await deleteUnreferencedPhotos(photoKeys);
  return stats;
}
