/**
 * Oprávnění k receptu na jednom místě (vlastník, editor, člen skupiny, admin aplikace, ostatní).
 * D2 (docs/PRODUKCE.md kap. 2.3):
 *
 * - vidí:            host platné sekce (pozvaný, s placeným nárokem nebo z volné nabídky), vlastník, editor, člen skupiny receptu (visibility 'group'), admin aplikace (i cizí soukromé, O3)
 * - upravuje:        vlastník, editor, admin/owner skupiny u skupinového receptu, admin aplikace
 * - maže, mění viditelnost a editory: vlastník a admin aplikace
 * - kopíruje:        vlastník, admin aplikace a u skupinového receptu člen jeho skupiny
 * - sdílí odkazem:   vlastník a admin aplikace; u skupinového receptu i jeho členové (jako dřív „veřejný“)
 *
 * Hodnota 'public' (před D2 „všichni přihlášení“) se čte jako 'group': vidí ji jen členové skupiny group_id,
 * bez skupiny jen vlastník. Nikdy „celý svět“. Migrace ji převádí, tohle je pojistka pro řádky ze starého buildu.
 *
 * Placený přístup (zapnutý jen s klíči, src/lib/platby-config.ts): nárok dělá z účtu hosta sekce, tedy jen čte.
 * Kdo po zapnutí nabídky s psaním nemá nárok, vlastní recepty čte, exportuje a maže, ale nezakládá ani neupravuje.
 *
 * Konvence odpovědí: kdo recept nevidí, dostane 404; kdo ho vidí, ale nesmí akci, 403.
 *
 * Koš: recept s deleted_at mimo kód koše (src/lib/trash.ts) neexistuje: nikdo ho nevidí
 * ani neupravuje (404). Vlastník a admin ho smějí jen obnovit nebo smazat natrvalo (canRestore).
 */
import { sql, type SQL } from "drizzle-orm";
import { pool } from "@/db";
import { recipes, type GroupRole } from "@/db/schema";
import { platbyRezim, prodejnaSql } from "@/lib/platby-config";

export interface RecipeAccess {
  isOwner: boolean;
  isEditor: boolean;
  isAdmin: boolean;
  /** recept je skupinový a divák je členem jeho skupiny */
  isGroupMember: boolean;
  /** role diváka ve skupině receptu (jen u skupinového receptu), jinak null */
  groupRole: GroupRole | null;
  /** O3: divák recept vidí jen proto, že je admin aplikace (UI ukáže štítek „Soukromé“ u soukromého) */
  viaAdminOnly: boolean;
  /** Přístup ke čtení a vaření bez dalších práv, včetně skupinového receptu. */
  viaCollectionOnly: boolean;
  canView: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canChangeVisibility: boolean;
  canManageEditors: boolean;
  /** seznam editorů vidí vlastník, editoři, správci skupiny a admin */
  canSeeEditors: boolean;
  /** uložit si kopii: skupinový recept člen, soukromý jen vlastník a admin */
  canCopy: boolean;
  /** vytvořit sdílecí odkaz /s/<token> */
  canShare: boolean;
  /** recept je v Koši */
  isDeleted: boolean;
  /** obnovit z Koše / smazat natrvalo smí vlastník a admin (jen u receptu v Koši) */
  canRestore: boolean;
}

export interface AccessRecipe {
  id: number;
  user_id: string | null;
  visibility: string;
  /** skupina receptu; povinné, aby žádné volání nezapomnělo na členství */
  group_id: number | null;
  /** Koš: povinné, aby žádné volání nezapomnělo odstraněný recept skrýt */
  deleted_at: Date | string | null;
}

export interface AccessViewer {
  id: string;
  isAdmin?: boolean | null;
}

export const NO_ACCESS: RecipeAccess = {
  isOwner: false,
  isEditor: false,
  isAdmin: false,
  isGroupMember: false,
  groupRole: null,
  viaAdminOnly: false,
  viaCollectionOnly: false,
  canView: false,
  canEdit: false,
  canDelete: false,
  canChangeVisibility: false,
  canManageEditors: false,
  canSeeEditors: false,
  canCopy: false,
  canShare: false,
  isDeleted: false,
  canRestore: false,
};

/** Skupinový recept: 'group' (a staré 'public') s vyplněnou skupinou. Jinak se chová jako soukromý. */
export function isGroupVisibility(recipe: Pick<AccessRecipe, "visibility" | "group_id">): boolean {
  return (recipe.visibility === "group" || recipe.visibility === "public") && recipe.group_id !== null;
}

/**
 * Čistý výpočet z už známých údajů (bez dotazu do DB).
 * `memberRole` = role diváka ve skupině recipe.group_id (null = není členem).
 */
export function computeRecipeAccess(
  recipe: Pick<AccessRecipe, "user_id" | "visibility" | "group_id" | "deleted_at">,
  viewer: AccessViewer | null,
  isEditor: boolean,
  memberRole: GroupRole | null = null,
  inCollection = false,
  smiPsat = true
): RecipeAccess {
  const isOwner = Boolean(viewer) && recipe.user_id !== null && recipe.user_id === viewer?.id;
  const isAdmin = Boolean(viewer?.isAdmin);
  const manage = isOwner || isAdmin;
  // Recept v Koši: nikdo ho nevidí; vlastník a admin ho smějí obnovit nebo smazat natrvalo.
  if (recipe.deleted_at) return { ...NO_ACCESS, isOwner, isAdmin, isDeleted: true, canRestore: manage };
  // Bez přihlášení se recept nevidí nikdy (veřejně jen přes sdílecí odkaz /s/<token>, src/lib/shares.ts).
  if (!viewer) return { ...NO_ACCESS };
  const isGroupMember = Boolean(viewer) && memberRole !== null && isGroupVisibility(recipe);
  const groupRole = isGroupMember ? memberRole : null;
  const groupManager = groupRole === "owner" || groupRole === "admin";
  const spravuje = manage || isEditor || groupManager;
  // Bez práva psát jen vlastní recepty zůstávají ke čtení; cizí úpravy (editor, správce skupiny) se nemění.
  const canEdit = spravuje && (smiPsat || !isOwner || isAdmin);
  inCollection = inCollection && isGroupVisibility(recipe);
  const canView = spravuje || isGroupMember || inCollection;
  return {
    isOwner,
    isEditor,
    isAdmin,
    isGroupMember,
    groupRole,
    viaAdminOnly: isAdmin && !isOwner && !isEditor && !isGroupMember && !inCollection,
    viaCollectionOnly: inCollection && !spravuje && !isGroupMember,
    canView,
    canEdit,
    canDelete: manage,
    canChangeVisibility: manage,
    canManageEditors: manage,
    canSeeEditors: spravuje,
    canCopy: (manage || isGroupMember) && (smiPsat || isAdmin),
    canShare: recipe.visibility !== "private" && (manage || isGroupMember),
    isDeleted: false,
    canRestore: false,
  };
}

export function canReadNotes(access: RecipeAccess) {
  return access.canView && !access.viaCollectionOnly;
}

/** Stejná podmínka pro připojení lístečků k viditelným kartám. */
export function notesCondition(userId: string): SQL {
  return sql`(${recipes.user_id} = ${userId}
    OR EXISTS (SELECT 1 FROM "user" u WHERE u.id=${userId} AND u.is_admin)
    OR EXISTS (SELECT 1 FROM recipe_editors e WHERE e.recipe_id=${recipes.id} AND e.user_id=${userId})
    OR (${recipes.visibility} IN ('group','public') AND EXISTS (
      SELECT 1 FROM group_members gm WHERE gm.group_id=${recipes.group_id} AND gm.user_id=${userId})))`;
}

export async function isRecipeEditor(recipeId: number, userId: string): Promise<boolean> {
  const res = await pool.query(
    `SELECT 1 FROM recipe_editors WHERE recipe_id = $1 AND user_id = $2 LIMIT 1`,
    [recipeId, userId]
  );
  return (res.rowCount ?? 0) > 0;
}

/** Společné pro detail sekce i všechny dotazy na recepty. Konec je výlučný. */
export const activeCollectionSql = `ca.user_id IS NOT NULL
  AND (ca.expires_at IS NULL OR ca.expires_at > now())
  AND (c.available_from IS NULL OR c.available_from <= now())
  AND (c.available_until IS NULL OR c.available_until > now())`;

export function sectionEligibleSql(alias: string) {
  return `${alias}.deleted_at IS NULL AND ${alias}.visibility IN ('group','public') AND ${alias}.group_id IS NOT NULL`;
}

export const sectionSource = `collections c JOIN tags t ON t.id=c.tag_id AND t.owner_id=c.owner_id
  JOIN recipes section_r ON section_r.user_id=t.owner_id AND t.key=ANY(section_r.tags)
    AND ${sectionEligibleSql("section_r")}`;

const zkusebniSql = () => (platbyRezim() === "zkusebni" ? "true" : "false");

/** Sekce `c` je sama zrovna dostupná (sezóna sekce platí pro předplatné a volný přístup). */
const sekceDostupna = `(c.available_from IS NULL OR c.available_from <= now())
  AND (c.available_until IS NULL OR c.available_until > now())`;

/** Předplatné zdarma od správce: psaní a všechny sekce, které jsou zrovna v zapnuté nabídce. */
const zdarmaSql = (userParam: string) =>
  `EXISTS (SELECT 1 FROM "user" z WHERE z.id = ${userParam} AND z.predplatne_zdarma)`;

/**
 * Účet čte sekci `c` díky placenému nároku nebo volné nabídce. Jednorázově koupená sekce
 * (naroky.collection_id) zůstává natrvalo i po sezóně, předplatné a volný přístup se řídí dostupností sekce.
 */
export function narokSql(userParam: string): string {
  if (!platbyRezim()) return "false";
  return `(EXISTS (SELECT 1 FROM naroky n WHERE n.user_id = ${userParam} AND n.zkusebni = ${zkusebniSql()}
      AND n.zruseno_at IS NULL AND (n.plati_do IS NULL OR n.plati_do > now())
      AND (n.collection_id = c.id OR (n.collection_id IS NULL AND ${sekceDostupna}
        AND EXISTS (SELECT 1 FROM nabidka_sekce ns WHERE ns.nabidka_id = n.nabidka_id AND ns.collection_id = c.id))))
    OR (${sekceDostupna} AND EXISTS (SELECT 1 FROM nabidka_sekce ns JOIN nabidky o ON o.id = ns.nabidka_id
      WHERE ns.collection_id = c.id AND o.obdobi = 'zdarma' AND ${prodejnaSql}))
    OR (${sekceDostupna} AND ${zdarmaSql(userParam)} AND EXISTS (SELECT 1 FROM nabidka_sekce ns
      JOIN nabidky o ON o.id = ns.nabidka_id WHERE ns.collection_id = c.id AND o.zapnuto AND o.obdobi <> 'zdarma')))`;
}

/** Účet je hostem sekce `c`: pozváním, nebo nárokem. */
export function hostSekceSql(userParam: string): string {
  return `(EXISTS (SELECT 1 FROM collection_access ca WHERE ca.collection_id = c.id AND ca.user_id = ${userParam}
    AND ${activeCollectionSql}) OR ${narokSql(userParam)})`;
}

/**
 * Smí účet zakládat a upravovat vlastní recepty? Omezuje se jen, když je zapnuté předplatné s psaním.
 * Účty a skupiny z doby před zapnutím (a skupiny správce) mají všechno jako dosud.
 */
export function smiPsatSql(userParam: string): string {
  if (!platbyRezim()) return "true";
  const z = zkusebniSql();
  return `(NOT EXISTS (SELECT 1 FROM platby_start s CROSS JOIN nabidky o
      WHERE s.zkusebni = ${z} AND ${prodejnaSql} AND o.psani AND o.obdobi IN ('mesic','rok'))
    OR EXISTS (SELECT 1 FROM "user" w, platby_start s WHERE s.zkusebni = ${z} AND w.id = ${userParam}
      AND (w.is_admin OR w.created_at < s.plati_od))
    OR EXISTS (SELECT 1 FROM group_members ja JOIN group_members v ON v.group_id = ja.group_id AND v.role = 'owner'
      JOIN "user" w ON w.id = v.user_id JOIN platby_start s ON s.zkusebni = ${z}
      WHERE ja.user_id = ${userParam} AND (w.is_admin OR w.created_at < s.plati_od))
    OR EXISTS (SELECT 1 FROM naroky n JOIN nabidky o ON o.id = n.nabidka_id WHERE n.user_id = ${userParam}
      AND n.zkusebni = ${z} AND o.psani AND n.zruseno_at IS NULL AND (n.plati_do IS NULL OR n.plati_do > now()))
    OR ${zdarmaSql(userParam)}
    OR EXISTS (SELECT 1 FROM nabidky o WHERE o.psani AND ${prodejnaSql} AND o.obdobi = 'zdarma'))`;
}

export async function smiPsat(userId: string, db: Pick<typeof pool, "query"> = pool): Promise<boolean> {
  if (!platbyRezim()) return true;
  return Boolean((await db.query(`SELECT ${smiPsatSql("$1")} AS smi`, [userId])).rows[0]?.smi);
}

// Jen interní aliasy a zástupné parametry, nikdy hodnoty z požadavku.
function collectionSql(recipeId: string, userParam: string) {
  return `EXISTS (SELECT 1 FROM ${sectionSource}
    WHERE section_r.id = ${recipeId} AND ${hostSekceSql(userParam)})`;
}

/** Oprávnění diváka k receptu včetně skupiny a sekcí. */
export async function getRecipeAccess(
  recipe: AccessRecipe,
  viewer: AccessViewer | null,
  db: Pick<typeof pool, "query"> = pool
): Promise<RecipeAccess> {
  if (!viewer) return computeRecipeAccess(recipe, null, false, null);
  const res = await db.query(
    `SELECT EXISTS (SELECT 1 FROM recipe_editors WHERE recipe_id = $1 AND user_id = $2) AS is_editor,
            (SELECT role FROM group_members WHERE group_id = $3 AND user_id = $2) AS group_role,
            ${collectionSql("$1", "$2")} AS in_collection, ${smiPsatSql("$2")} AS smi_psat`,
    [recipe.id, viewer.id, recipe.group_id]
  );
  const row = res.rows[0] ?? {};
  const isEditor = recipe.user_id !== viewer.id && Boolean(row.is_editor);
  return computeRecipeAccess(recipe, viewer, isEditor, row.group_role ?? null, row.in_collection, row.smi_psat ?? true);
}

/** Je divák admin? (session nese jen id; příznak je v DB) */
export async function viewerFromUserId(userId: string, client: Pick<typeof pool, "query"> = pool): Promise<AccessViewer> {
  const res = await client.query(`SELECT is_admin FROM "user" WHERE id = $1`, [userId]);
  return { id: userId, isAdmin: Boolean(res.rows[0]?.is_admin) };
}

/** Načte recept (id, user_id, visibility, group_id, deleted_at) a oprávnění diváka; null = recept neexistuje. Recept v Koši má canView false. */
export async function loadRecipeAccess(
  recipeId: number,
  viewer: AccessViewer,
  client: Pick<typeof pool, "query"> = pool
): Promise<{ recipe: AccessRecipe; access: RecipeAccess } | null> {
  const res = await client.query(
    `SELECT r.id, r.user_id, r.visibility, r.group_id, r.deleted_at,
            EXISTS (SELECT 1 FROM recipe_editors e WHERE e.recipe_id = r.id AND e.user_id = $2) AS is_editor,
            (SELECT m.role FROM group_members m WHERE m.group_id = r.group_id AND m.user_id = $2) AS group_role,
            ${collectionSql("r.id", "$2")} AS in_collection, ${smiPsatSql("$2")} AS smi_psat
     FROM recipes r WHERE r.id = $1`,
    [recipeId, viewer.id]
  );
  const row = res.rows[0];
  if (!row) return null;
  const recipe: AccessRecipe = {
    id: row.id,
    user_id: row.user_id,
    visibility: row.visibility,
    group_id: row.group_id,
    deleted_at: row.deleted_at,
  };
  const isEditor = row.user_id !== viewer.id && Boolean(row.is_editor);
  return { recipe, access: computeRecipeAccess(recipe, viewer, isEditor, row.group_role ?? null, row.in_collection, row.smi_psat) };
}

/**
 * SQL podmínka „recept vidí účet“ pro syrové dotazy (pool.query).
 * `alias` je alias tabulky recipes, `userParam` zástupný parametr s id účtu, např. "$1".
 * Vidí: host platné sekce, vlastník, editor, člen skupiny skupinového receptu ('group', staré 'public' se čte stejně).
 * Admin tu záměrně není: seznamy a losování mu cizí soukromé ani cizí skupinové recepty nenabízejí (O3: jen detail).
 * Recepty v Koši (deleted_at) nevidí nikdo.
 */
export function visibleRecipeSql(alias: string, userParam: string): string {
  return `(${alias}.deleted_at IS NULL AND (${alias}.user_id = ${userParam}`
    + ` OR ${collectionSql(`${alias}.id`, userParam)}`
    + ` OR EXISTS (SELECT 1 FROM recipe_editors re_vis WHERE re_vis.recipe_id = ${alias}.id AND re_vis.user_id = ${userParam})`
    + ` OR (${alias}.visibility IN ('group', 'public') AND EXISTS (SELECT 1 FROM group_members gm_vis WHERE gm_vis.group_id = ${alias}.group_id AND gm_vis.user_id = ${userParam}))))`;
}

/** Editor může dál upravit obyčejné štítky přes starší API, nesmí měnit členství v sekci.
 * Volá se pod zámkem receptu i účtu autora, ve stejné transakci jako zápis. */
export async function canEditRecipeTags(db: Pick<typeof pool, "query">, owner: string | null, before: string[], after: string[]) {
  const changed = [...before.filter(k => !after.includes(k)), ...after.filter(k => !before.includes(k))];
  if (!changed.length) return true;
  if (!owner) return false;
  const protectedTags = await db.query(
    `SELECT 1 FROM tags t WHERE t.owner_id=$1 AND t.key=ANY($2::text[])
      AND (t.je_sekce OR EXISTS (SELECT 1 FROM collections c WHERE c.tag_id=t.id)) LIMIT 1`,
    [owner, changed]);
  return !protectedTags.rowCount;
}

/** Nabídka a vložení do sekce mají přísnější podmínku než běžné čtení. */
export function canCollectRecipeSql(alias: string, userParam: string, adminParam: string): string {
  return `(${alias}.deleted_at IS NULL AND (${alias}.user_id = ${userParam} OR ${adminParam}::boolean))`;
}

/** Karty ve správě sekce zahrnují i recepty, které admin vidí jen v detailu. */
export function collectionCardSql(alias: string, userParam: string, adminParam: string): string {
  return `(${visibleRecipeSql(alias, userParam)} OR (${adminParam}::boolean AND ${alias}.deleted_at IS NULL))`;
}

/** visibleRecipeSql pro Drizzle dotazy nad tabulkou `recipes` (bez aliasu). */
export function visibleRecipeCondition(userId: string): SQL {
  return sql`(${recipes.deleted_at} IS NULL AND (${recipes.user_id} = ${userId}
    OR EXISTS (SELECT 1 FROM ${sql.raw(sectionSource)}
      WHERE section_r.id = ${recipes.id} AND ${sql.join(hostSekceSql("$$").split("$$").map((kus) => sql.raw(kus)), sql`${userId}`)})
    OR EXISTS (SELECT 1 FROM recipe_editors re_vis WHERE re_vis.recipe_id = ${recipes.id} AND re_vis.user_id = ${userId})
    OR (${recipes.visibility} IN ('group', 'public') AND EXISTS (SELECT 1 FROM group_members gm_vis WHERE gm_vis.group_id = ${recipes.group_id} AND gm_vis.user_id = ${userId}))))`;
}

/**
 * Vaření „domácnost“ (COOLDOWN_SCOPE = "household", PRODUKCE.md 2.3): záznam `d` (recipe_decisions) se počítá,
 * když je můj, nebo ho zapsal spolučlen skupiny receptu, ke kterému záznam patří. Cizí účty mimo skupinu ne.
 */
export function householdDecisionSql(decisionAlias: string, userParam: string): string {
  const d = decisionAlias;
  return `(${d}.user_id = ${userParam} OR EXISTS (SELECT 1 FROM recipes hh_r`
    + ` JOIN group_members hh_me ON hh_me.group_id = hh_r.group_id AND hh_me.user_id = ${userParam}`
    + ` JOIN group_members hh_them ON hh_them.group_id = hh_r.group_id AND hh_them.user_id = ${d}.user_id`
    + ` WHERE hh_r.id = ${d}.recipe_id))`;
}

/**
 * E1: SQL podmínka „účet nemá vlastní kopii tohoto receptu“. Originál, ke kterému
 * má účet kopii, se mu nelosuje a v Líbí se / Dnes / Co máte doma nenabízí
 * (v seznamu receptů zůstává, jen označený). Kopie v Koši se nepočítá.
 */
export function notCopiedByUserSql(alias: string, userParam: string): string {
  return `NOT EXISTS (SELECT 1 FROM recipes cp_own WHERE cp_own.copied_from = ${alias}.id AND cp_own.user_id = ${userParam} AND cp_own.deleted_at IS NULL)`;
}
