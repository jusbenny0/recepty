/**
 * Smazání účtu a jeho receptů (D2, D5, D6; O2 v docs/PRODUKCE.md kap. 6.1 a 11).
 * Mimo soubor s "use server": každá exportovaná funkce tam je veřejně volatelná akce.
 *
 * - Skupinové recepty (visibility 'group', staré 'public', s group_id) zůstávají skupině: user_id → NULL (FK ON DELETE SET NULL),
 *   author_name = jméno autora v okamžiku smazání (D6), vidí je dál členové skupiny, upravují je správci skupiny a admin aplikace.
 * - Ostatní recepty účtu (soukromé, cokoli v Koši, i skupinové) se smažou natrvalo včetně variací, lístečků atd. (kaskáda) a souborů fotek.
 * - Fotky: soubory a řádky uploads smazaných receptů a variací a nahrané fotky účtu, na které už nic neodkazuje.
 * - Kaskády účtu: session (= odhlášení všech zařízení, web i appka), account, user_favorites, recipe_decisions, recipe_editors,
 *   group_members. Žádný převod receptů na admina.
 * - Skupiny, které účet vlastní:
 *   - smazání ve Správě (admin): předají se nejstaršímu správci, jinak nejstaršímu členovi (D5, handOverGroupsBeforeDelete);
 *   - smazání vlastního účtu (D6, `vlastni: true`): dokud ve skupině jsou další lidé, účet smazat nejde (409 `vlastnik_skupiny`),
 *     vlastník nejdřív předá vlastnictví ve skupině. Posledního admina aplikace smazat nejde (409 `posledni_admin`).
 *   Skupina, kde je účet sám, se smaže (její recepty jsou pak soukromé a smažou se s účtem); Rodina (legacy_family) se nemaže nikdy.
 */
import type { PoolClient } from "pg";
import { pool } from "@/db";
import { uklidFotky } from "@/lib/trash";
import { handOverGroupsBeforeDelete, SkupinaChyba } from "@/lib/skupiny";
import { zrusitPredplatnaUctu } from "@/lib/platby";

export interface DeleteAccountStats {
  /** recepty smazané natrvalo (soukromé, v Koši, ze skupin, kde byl účet sám) */
  smazanoReceptu: number;
  /** skupinové recepty, které zůstanou skupině bez autora */
  ponechanoSkupine: number;
  /** skupiny smazané, protože v nich účet byl sám */
  smazanoSkupin: number;
  /** skupiny předané dalšímu členovi (jen smazání ve Správě) */
  predanoSkupin: number;
}

export interface SkupinaKPredani {
  id: number;
  name: string;
  clenu: number;
}

export interface NahledSmazani {
  /** Skupiny, kde je účet vlastníkem a jsou v nich další lidé: nejdřív předat vlastnictví. */
  skupinyKPredani: SkupinaKPredani[];
  /** Účet je poslední admin aplikace. */
  posledniAdmin: boolean;
  /** Co by se stalo (null, dokud brání skupiny nebo poslední admin). */
  stats: DeleteAccountStats | null;
}

/** Skupiny, které účet vlastní a jsou v nich další členové (brání smazání vlastního účtu). */
async function skupinyKPredani(c: PoolClient, userId: string): Promise<SkupinaKPredani[]> {
  const r = await c.query<{ id: number; name: string; clenu: number }>(
    `SELECT g.id, g.name, (SELECT count(*)::int FROM group_members x WHERE x.group_id = g.id) AS clenu
     FROM group_members m JOIN groups g ON g.id = m.group_id
     WHERE m.user_id = $1 AND m.role = 'owner'
       AND EXISTS (SELECT 1 FROM group_members o WHERE o.group_id = g.id AND o.user_id <> $1)
     ORDER BY g.name, g.id`,
    [userId]
  );
  return r.rows;
}

async function jePosledniAdmin(c: PoolClient, userId: string): Promise<boolean> {
  const r = await c.query<{ ja: boolean; jini: number }>(
    `SELECT coalesce((SELECT is_admin FROM "user" WHERE id = $1), false) AS ja,
            (SELECT count(*)::int FROM "user" WHERE is_admin AND id <> $1) AS jini`,
    [userId]
  );
  return Boolean(r.rows[0]?.ja) && r.rows[0].jini === 0;
}

/** Jádro smazání v otevřené transakci. Vrací statistiky a klíče fotek ke smazání (soubory až po COMMIT). */
async function smazatVTransakci(
  c: PoolClient,
  userId: string,
  opts: { vlastni: boolean }
): Promise<{ stats: DeleteAccountStats; photoKeys: string[] }> {
  const me = await c.query<{ jmeno: string | null }>(
    `SELECT coalesce(nullif(display_username, ''), nullif(username, ''), nullif(name, '')) AS jmeno FROM "user" WHERE id = $1 FOR UPDATE`,
    [userId]
  );
  if (me.rowCount === 0) throw new SkupinaChyba(404, "not_found", "Účet nebyl nalezen.");

  if (opts.vlastni) {
    const blokuji = await skupinyKPredani(c, userId);
    if (blokuji.length > 0) {
      throw new SkupinaChyba(
        409,
        "vlastnik_skupiny",
        `Nejdřív předejte vlastnictví ${blokuji.length === 1 ? "skupiny" : "skupin"} ${blokuji.map((g) => g.name).join(", ")} jinému členovi.`
      );
    }
    if (await jePosledniAdmin(c, userId)) {
      throw new SkupinaChyba(409, "posledni_admin", "Jste jediný správce aplikace. Účet nejde smazat, dokud nebude jiný správce.");
    }
  }

  const skupiny = await handOverGroupsBeforeDelete(c, userId);

  const own = await c.query<{ id: number; keep: boolean }>(
    `SELECT id, (visibility IN ('group', 'public') AND group_id IS NOT NULL AND deleted_at IS NULL) AS keep
     FROM recipes WHERE user_id = $1 FOR UPDATE`,
    [userId]
  );
  const toDelete = own.rows.filter((r) => !r.keep).map((r) => r.id);
  const toKeep = own.rows.filter((r) => r.keep).map((r) => r.id);
  const photoKeys: string[] = [];

  if (toKeep.length > 0) {
    await c.query(`UPDATE recipes SET author_name = $2 WHERE id = ANY($1::int[])`, [toKeep, me.rows[0].jmeno]);
  }
  if (toDelete.length > 0) {
    const vars = await c.query<{ photo_key: string }>(
      `SELECT photo_key FROM recipe_variations WHERE recipe_id = ANY($1::int[]) AND photo_key IS NOT NULL`,
      [toDelete]
    );
    const dalsi = await c.query<{ photo_key: string }>(
      `SELECT photo_key FROM recipe_photos WHERE recipe_id = ANY($1::int[])`,
      [toDelete]
    );
    const del = await c.query<{ photo_key: string }>(
      `DELETE FROM recipes WHERE id = ANY($1::int[]) RETURNING photo_key`,
      [toDelete]
    );
    for (const r of del.rows) if (r.photo_key) photoKeys.push(r.photo_key);
    for (const r of vars.rows) if (r.photo_key) photoKeys.push(r.photo_key);
    for (const r of dalsi.rows) photoKeys.push(r.photo_key);
  }
  // Nahrané fotky účtu: smažou se jen ty, na které po smazání nic neodkazuje (fotky receptů, které zůstávají skupině, zůstávají).
  const ups = await c.query<{ key: string }>(`SELECT key FROM uploads WHERE user_id = $1`, [userId]);
  for (const r of ups.rows) photoKeys.push(r.key);

  // Nevyužité tokeny (reset hesla má jako hodnotu id účtu); ostatní vyprší samy.
  await c.query(`DELETE FROM verification WHERE value = $1`, [userId]);
  await c.query(`DELETE FROM "user" WHERE id = $1`, [userId]);

  return {
    stats: {
      smazanoReceptu: toDelete.length,
      ponechanoSkupine: toKeep.length,
      smazanoSkupin: skupiny.smazano,
      predanoSkupin: skupiny.predano,
    },
    photoKeys,
  };
}

/**
 * Smaže účet. `vlastni: true` = uživatel maže sám sebe (vlastník skupiny s dalšími členy a poslední admin → SkupinaChyba 409,
 * nic se nezmění). Bez něj (Správa) se skupiny předají automaticky.
 */
export async function deleteAccountWithRecipes(
  userId: string,
  opts: { vlastni?: boolean } = {}
): Promise<DeleteAccountStats> {
  const client = await pool.connect();
  let result: { stats: DeleteAccountStats; photoKeys: string[] };
  try {
    await client.query("BEGIN");
    // Údaje o platbách přečíst před smazáním, brána se volá až po všech kontrolách.
    const zrusitPredplatna = await zrusitPredplatnaUctu(client, userId);
    result = await smazatVTransakci(client, userId, { vlastni: Boolean(opts.vlastni) });
    await zrusitPredplatna();
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  await uklidFotky(result.photoKeys);
  return result.stats;
}

/**
 * Náhled pro potvrzovací dialog: co brání smazání vlastního účtu, a když nic, přesné počty.
 * Počty vznikají stejným kódem jako smazání (v transakci, která skončí ROLLBACK), takže sedí.
 */
export async function nahledSmazaniUctu(userId: string): Promise<NahledSmazani> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const k = await skupinyKPredani(client, userId);
    const posledniAdmin = await jePosledniAdmin(client, userId);
    let stats: DeleteAccountStats | null = null;
    if (k.length === 0 && !posledniAdmin) {
      stats = (await smazatVTransakci(client, userId, { vlastni: true })).stats;
    }
    return { skupinyKPredani: k, posledniAdmin, stats };
  } finally {
    await client.query("ROLLBACK").catch(() => {});
    client.release();
  }
}
