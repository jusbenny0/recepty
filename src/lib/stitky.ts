import { validTag } from "@/lib/tag-labels";
import { pool } from "@/db";
import { activeCollectionSql, canCollectRecipeSql, sectionEligibleSql, visibleRecipeSql, type AccessViewer } from "./recipe-access";
import { tagKey, tagLabel } from "./tag-labels";
import { inTx, SkupinaChyba } from "./skupiny";
import { kontrolaTextuReceptu } from "./kvoty";

export type Tag = {
  id: number; name: string; key: string; je_sekce: boolean;
  count: number; guests: number; collection: number | null;
};
const missing = () => new SkupinaChyba(404, "not_found", "Štítek nebo recept nebyl nalezen.");
const invalid = (message: string) => new SkupinaChyba(400, "bad_request", message);
const conflict = (message: string) => new SkupinaChyba(409, "conflict", message);

function ownerFor(viewer: AccessViewer, requested?: unknown) {
  if (requested === undefined || requested === viewer.id) return viewer.id;
  if (!viewer.isAdmin || typeof requested !== "string") throw missing();
  return requested;
}

export async function listTags(viewer: AccessViewer, requested?: string) {
  const owner = ownerFor(viewer, requested);
  const { rows } = await pool.query<Tag>(`
    SELECT t.id,t.key,t.name,t.je_sekce,c.id AS collection,
      (SELECT count(*)::int FROM recipes r WHERE r.user_id=t.owner_id AND r.deleted_at IS NULL AND t.key=ANY(r.tags)) AS count,
      (SELECT count(*)::int FROM collection_access ca WHERE ca.collection_id=c.id AND ca.user_id<>t.owner_id
        AND ${activeCollectionSql}) AS guests
    FROM tags t LEFT JOIN collections c ON c.tag_id=t.id AND c.owner_id=t.owner_id
    WHERE t.owner_id=$1 ORDER BY t.sort_order,t.id`, [owner]);
  return rows.map(t => ({ ...t, name: t.name === t.key ? tagLabel(t.key) : t.name }));
}

export async function tagChoices(viewer: AccessViewer, requested?: string) {
  return (await pool.query<{ id:number; title:string; photo_key:string; photo_placeholder:boolean; tags:string[]; eligible:boolean }>(
    `SELECT r.id,r.title,r.photo_key,r.photo_placeholder,r.tags,(${sectionEligibleSql("r")}) AS eligible FROM recipes r
     WHERE r.user_id=$3 AND ${canCollectRecipeSql("r","$1","$2")} ORDER BY lower(r.title),r.id`,
    [viewer.id, !!viewer.isAdmin, ownerFor(viewer, requested)])).rows;
}

// Na klienta se nedostanou ani názvy a počty prázdných či nepřístupných sekcí.
export async function visibleSections(userId: string) {
  return (await pool.query<{ id:number; name:string; key:string; ids:number[] }>(
    `SELECT t.id,t.name,t.key,array_agg(r.id) AS ids FROM tags t
      JOIN recipes r ON r.user_id=t.owner_id AND t.key=ANY(r.tags)
      WHERE t.je_sekce AND ${sectionEligibleSql("r")} AND ${visibleRecipeSql("r","$1")}
      GROUP BY t.id ORDER BY t.owner_id,t.sort_order,t.id`, [userId])).rows
    .map(t => ({ ...t, name: t.name === t.key ? tagLabel(t.key) : t.name }));
}

function readName(value: unknown) {
  const name = typeof value === "string" ? value.trim().replace(/^#+/, "").trim() : "";
  if (!validTag(name) || name.length > 80) throw invalid("Napište název do 80 znaků.");
  return { name, key: tagKey(name) };
}

export function changeTag(viewer: AccessViewer, body: Record<string, unknown>) {
  const owner = ownerFor(viewer, body.owner);
  return inTx(async c => {
    // Jedno pořadí zámků i při opačných sloučeních.
    if (!(await c.query('SELECT id FROM "user" WHERE id=$1 FOR UPDATE', [owner])).rowCount) throw missing();
    const { rows } = await c.query<Pick<Tag,"id"|"key"|"name">>(
      "SELECT id,key,name FROM tags WHERE owner_id=$1 ORDER BY sort_order,id FOR UPDATE", [owner]);
    const tag = rows.find(t => t.id === body.id);
    const { action } = body;
    if (action === "create" || action === "rename") {
      const { name, key } = readName(body.name);
      if (rows.some(t => t.key === key && (action === "create" || t !== tag))) {
        throw conflict("Takový štítek už máte. Můžete je sloučit.");
      }
      if (action === "create") {
        return (await c.query(`INSERT INTO tags(owner_id,name,key,sort_order)
          SELECT $1,$2,$3,coalesce(max(sort_order),0)+1 FROM tags WHERE owner_id=$1 RETURNING id`,
          [owner,name,key])).rows[0];
      }
    }
    if (!tag) throw missing();
    if (action === "share") {
      if (tag.name.length > 80) throw invalid("Před sdílením zkraťte název na 80 znaků.");
      return (await c.query(`INSERT INTO collections(tag_id,owner_id,name) VALUES ($1,$2,$3)
        ON CONFLICT (tag_id) DO UPDATE SET name=excluded.name RETURNING id`,
        [tag.id,owner,tag.name === tag.key ? tagLabel(tag.key) : tag.name])).rows[0];
    }
    if (action === "section" && typeof body.enabled === "boolean") {
      await c.query("UPDATE tags SET je_sekce=$2 WHERE id=$1", [tag.id,body.enabled]);
    } else if (action === "up" || action === "down") {
      const i = rows.indexOf(tag);
      const j = i + (action === "up" ? -1 : 1);
      if (!rows[j]) throw invalid("Pořadí nelze změnit.");
      [rows[i],rows[j]] = [rows[j],rows[i]];
      await c.query(`UPDATE tags SET sort_order=x.pos FROM unnest($1::int[]) WITH ORDINALITY x(id,pos)
        WHERE tags.id=x.id`, [rows.map(t => t.id)]);
    } else if (action === "assign") {
      const { add, remove } = body;
      if (!Array.isArray(add) || !Array.isArray(remove)) throw invalid("Vyberte recepty.");
      const ids = [...add,...remove];
      if (!ids.every(Number.isSafeInteger) || new Set(ids).size !== ids.length) throw invalid("Zkontrolujte výběr.");
      const recipes = await c.query<{id:number;tags:string[];eligible:boolean}>(
        `SELECT r.id,r.tags,(${sectionEligibleSql("r")}) AS eligible FROM recipes r
         WHERE r.id=ANY($1::int[]) AND r.user_id=$2 AND r.deleted_at IS NULL ORDER BY r.id FOR UPDATE`, [ids,owner]);
      if (recipes.rowCount !== ids.length) throw missing();
      const shared = await c.query("SELECT id FROM collections WHERE tag_id=$1", [tag.id]);
      if (recipes.rows.some(r => r.eligible && add.includes(r.id) && !r.tags.includes(tag.key))
          && !await confirmedAudience(c, owner, [tag.key], body.confirmedGuests)) throw conflict(sharingConflict);
      for (const r of recipes.rows) {
        const adding = add.includes(r.id);
        if (adding && r.eligible && shared.rowCount && body.confirm !== true) throw conflict("Potvrďte sdílení se sekcí.");
        const tags = adding ? [...new Set([...r.tags,tag.key])] : r.tags.filter(k => k !== tag.key);
        const error = kontrolaTextuReceptu({ tags });
        if (error) throw invalid(error);
        await c.query("UPDATE recipes SET tags=$2,updated_at=now() WHERE id=$1", [r.id,tags]);
      }
    } else if (action === "rename" || action === "merge" || action === "delete") {
      const target = rows.find(t => t.id === body.target && t !== tag);
      if (action === "merge" && !target) throw missing();
      const shared = await c.query("SELECT id FROM collections WHERE tag_id=ANY($1::int[]) FOR UPDATE",
        [[tag.id, ...(action === "merge" && target ? [target.id] : [])]]);
      if ((action !== "rename" || shared.rowCount) && body.confirm !== true) throw conflict("Potvrďte změnu štítku a sdílení.");
      const next = action === "rename" ? readName(body.name) : action === "merge" ? target : null;
      if (action === "merge" && target) {
        const added = await c.query(`SELECT 1 FROM recipes r WHERE r.user_id=$1 AND $2=ANY(r.tags)
          AND NOT ($3=ANY(r.tags)) AND ${sectionEligibleSql("r")} LIMIT 1`, [owner,tag.key,target.key]);
        if (added.rowCount && !await confirmedAudience(c, owner, [target.key], body.confirmedGuests)) throw conflict(sharingConflict);
      }
      if (action === "rename" && next) {
        await c.query("UPDATE tags SET name=$2,key=$3 WHERE id=$1", [tag.id,next.name,next.key]);
        await c.query("UPDATE collections SET name=$2 WHERE tag_id=$1", [tag.id,next.name]);
      }
      // Včetně koše, aby obnova nevracela odstraněný štítek. Přístupy zdroje se nepřenášejí.
      await c.query(`UPDATE recipes SET tags=CASE WHEN $3::text IS NULL OR $3=ANY(tags)
        THEN array_remove(tags,$2) ELSE array_replace(tags,$2,$3) END, updated_at=now()
        WHERE user_id=$1 AND $2=ANY(tags) AND $2 IS DISTINCT FROM $3`, [owner,tag.key,next?.key ?? null]);
      if (action !== "rename") await c.query("DELETE FROM tags WHERE id=$1", [tag.id]);
    } else throw invalid("Vyberte změnu štítku.");
    return { id: tag.id };
  });
}

export const sharingConflict = "Počet hostů se změnil. Znovu potvrďte sdílení s aktuálním počtem hostů sekce.";

type Membership = { visibility: string; group_id: number | null; tags: string[] | null };
function sectionKeys(row?: Membership) {
  return row?.group_id && ["public", "group"].includes(row.visibility) ? row.tags ?? [] : [];
}

export async function confirmedSharing(db: Pick<typeof pool, "query">, owner: string | null,
  after: Membership, raw: unknown, before?: Membership) {
  const added = sectionKeys(after).filter(k => !sectionKeys(before).includes(k));
  return !owner || !added.length || confirmedAudience(db, owner, added, raw);
}

async function confirmedAudience(db: Pick<typeof pool, "query">, owner: string, added: string[], raw: unknown) {
  await db.query(`SELECT c.id FROM collections c JOIN tags t ON t.id=c.tag_id
    WHERE c.owner_id=$1 AND t.owner_id=$1 AND t.key=ANY($2::text[]) ORDER BY c.id FOR UPDATE OF c`, [owner, added]);
  const { rows } = await db.query(`SELECT t.key,count(ca.user_id)::int AS guests FROM tags t
    JOIN collections c ON c.tag_id=t.id AND c.owner_id=t.owner_id
    LEFT JOIN collection_access ca ON ca.collection_id=c.id AND ca.user_id<>t.owner_id
      AND ${activeCollectionSql.replaceAll("now()", "statement_timestamp()")}
    WHERE t.owner_id=$1 AND t.key=ANY($2::text[])
    GROUP BY t.key`, [owner, added]);
  if (!rows.length) return true;
  let counts = raw;
  if (typeof raw === "string") {
    try { counts = JSON.parse(raw); } catch { return false; }
  }
  return !!counts && typeof counts === "object" && !Array.isArray(counts)
    && rows.every(({key, guests}) => Object.hasOwn(counts, key) && (counts as Record<string, unknown>)[key] === guests);
}
