import { randomBytes } from "crypto";
import type { PoolClient } from "pg";
import { pool } from "@/db";
import { activeCollectionSql, canCollectRecipeSql, collectionCardSql, type AccessViewer } from "@/lib/recipe-access";
import { hashToken, isTokenShape, inTx, POZVANKA_PLATNOST_DNI, POZVANKA_MAX_POUZITI, SkupinaChyba } from "@/lib/skupiny";
import type { RecipeCardItem } from "@/components/recipe/RecipeCard";

type Input = Record<string, unknown>;
const missing = () => new SkupinaChyba(404, "not_found", "Složka nebyla nalezena.");
const invalid = (msg: string) => new SkupinaChyba(400, "bad_request", msg);

export interface Slozka {
  id: number;
  name: string;
  description: string;
  available_from: Date | null;
  available_until: Date | null;
  until: Date | null;
  manager: boolean;
  active: boolean;
  ended: boolean;
}

const managerSql = "(c.owner_id = $1 OR $2::boolean)";
export async function listCollections(viewer: AccessViewer, id?: number) {
  const res = await pool.query<Slozka>(
    `SELECT c.id, c.name, c.description, c.available_from, c.available_until,
            least(c.available_until, ca.expires_at) AS until,
            ${managerSql} AS manager, (${activeCollectionSql}) AS active,
            coalesce(least(c.available_until, ca.expires_at) <= now(), false) AS ended
     FROM collections c LEFT JOIN collection_access ca ON ca.collection_id = c.id AND ca.user_id = $1
     WHERE (${managerSql} OR ca.user_id IS NOT NULL) AND ($3::int IS NULL OR c.id = $3)
     ORDER BY lower(c.name), c.id`, [viewer.id, !!viewer.isAdmin, id ?? null]
  );
  return res.rows;
}

export async function collectionDetail(viewer: AccessViewer, id: number) {
  const [folder] = await listCollections(viewer, id);
  if (!folder) throw missing();
  if (!folder.manager && !folder.active) {
    throw new SkupinaChyba(404, folder.ended ? "ended" : "pending",
      folder.ended ? "Přístup do této složky skončil." : "Tato složka zatím není dostupná.");
  }
  // Platnost přímo v této složce ověřit i při čtení karet. Jiná složka ji nenahradí.
  const cards = await pool.query<RecipeCardItem>(
    `SELECT r.id, r.title, r.description, r.photo_key, r.photo_placeholder, r.user_id, r.visibility,
            r.tags, coalesce(u.display_username, u.username, r.author_name) AS owner_name,
            f.id IS NOT NULL AS is_favorite
     FROM collections c JOIN collection_recipes cr ON cr.collection_id = c.id
     JOIN recipes r ON r.id = cr.recipe_id
     LEFT JOIN collection_access ca ON ca.collection_id = c.id AND ca.user_id = $1
     LEFT JOIN user_favorites f ON f.recipe_id = r.id AND f.user_id = $1
     LEFT JOIN "user" u ON u.id = r.user_id
     WHERE c.id = $3 AND (${managerSql} OR (${activeCollectionSql}))
       AND ${collectionCardSql("r", "$1", "$2")}
     ORDER BY cr.sort_order, cr.recipe_id`, [viewer.id, !!viewer.isAdmin, id]
  );
  if (!folder.manager) return { folder, recipes: cards.rows, management: null };

  const [choices, people, invites, items] = await Promise.all([
    pool.query<{ id: number; title: string }>(
      `SELECT r.id, r.title FROM recipes r
       WHERE ${canCollectRecipeSql("r", "$1", "$2")}
         AND NOT EXISTS (SELECT 1 FROM collection_recipes cr WHERE cr.collection_id = $3 AND cr.recipe_id = r.id)
       ORDER BY lower(r.title), r.id`, [viewer.id, !!viewer.isAdmin, id]),
    pool.query<{ id: string; name: string; expires_at: Date | null }>(
      `SELECT u.id, coalesce(nullif(u.display_username, ''), nullif(u.username, ''), u.name) AS name, ca.expires_at
       FROM collection_access ca JOIN "user" u ON u.id = ca.user_id WHERE ca.collection_id = $1 ORDER BY name, u.id`, [id]),
    pool.query<{ id: number; expires_at: Date; uses: number; max_uses: number; access_days: number | null }>(
      `SELECT id, expires_at, uses, max_uses, access_days FROM collection_invites
       WHERE collection_id = $1 AND revoked_at IS NULL AND expires_at > now() AND uses < max_uses ORDER BY id DESC`, [id]),
    // Admin smí přidat i cizí recept. Správce bez práva čtení smí vazbu odebrat, název nedostane.
    pool.query<{ id: number }>(
      `SELECT r.id FROM collection_recipes cr JOIN recipes r ON r.id = cr.recipe_id
       WHERE cr.collection_id = $1 AND r.deleted_at IS NULL ORDER BY cr.sort_order, r.id`, [id]),
  ]);
  const titles = new Map(cards.rows.map(r => [r.id, r.title]));
  return { folder, recipes: cards.rows, management: {
    choices: choices.rows, people: people.rows, invites: invites.rows,
    items: items.rows.map(({ id }) => ({ id, title: titles.get(id) ?? "Recept přidaný správcem" })),
  } };
}

function dateValue(value: unknown) {
  if (value === null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,3})?)?Z$/.test(value) || !Number.isFinite(Date.parse(value))) {
    throw invalid("Zkontrolujte datum a čas.");
  }
  return new Date(value);
}

function fields(body: Input) {
  const name = typeof body.name === "string" ? body.name.replace(/\s+/g, " ").trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  if (name.includes("\0") || description.includes("\0")) throw invalid("Odstraňte neplatné znaky.");
  if (!name || name.length > 80) throw invalid("Napište název složky do 80 znaků.");
  if (description.length > 500) throw invalid("Zkraťte popis na 500 znaků.");
  const from = dateValue(body.available_from ?? null);
  const until = dateValue(body.available_until ?? null);
  if (from && until && from >= until) throw invalid("Konec musí následovat po začátku.");
  return [name, description, from, until];
}

export async function createCollection(viewer: AccessViewer, body: Input) {
  return (await pool.query<{ id: number }>(
    `INSERT INTO collections (owner_id, name, description, available_from, available_until)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`, [viewer.id, ...fields(body)]
  )).rows[0];
}

/** Všechny změny jedné složky řadíme za sebe včetně změn pořadí a rušení odkazů. */
export function manageCollection<T>(viewer: AccessViewer, id: number, fn: (c: PoolClient) => Promise<T>) {
  return inTx(async c => {
    const locked = await c.query(
      `SELECT 1 FROM collections c WHERE c.id = $3 AND ${managerSql} FOR UPDATE`, [viewer.id, !!viewer.isAdmin, id]);
    if (!locked.rowCount) throw missing();
    return fn(c);
  });
}

export async function updateCollection(c: PoolClient, id: number, body: Input) {
  const { rows: [current] } = await c.query<Slozka>("SELECT * FROM collections WHERE id = $1", [id]);
  const values = fields({
    name: current.name, description: current.description,
    available_from: current.available_from?.toISOString(),
    available_until: current.available_until?.toISOString(),
    ...body,
  });
  await c.query(`UPDATE collections SET name = $2, description = $3, available_from = $4, available_until = $5
                 WHERE id = $1`, [id, ...values]);
}

export async function changeRecipe(c: PoolClient, id: number, viewer: AccessViewer, recipeId: number, action: unknown) {
  if (action === "add") {
    const res = await c.query(
      `INSERT INTO collection_recipes (collection_id, recipe_id, sort_order)
       SELECT $1, r.id, (SELECT coalesce(max(sort_order), 0) + 1 FROM collection_recipes WHERE collection_id = $1)
       FROM recipes r WHERE r.id = $2 AND ${canCollectRecipeSql("r", "$3", "$4")}
       ON CONFLICT (collection_id, recipe_id) DO NOTHING`, [id, recipeId, viewer.id, !!viewer.isAdmin]);
    if (!res.rowCount) throw new SkupinaChyba(404, "not_found", "Recept nelze přidat.");
    return;
  }
  if (action === "remove") {
    await c.query("DELETE FROM collection_recipes WHERE collection_id = $1 AND recipe_id = $2", [id, recipeId]);
    return;
  }
  if (action !== "up" && action !== "down") throw invalid("Vyberte změnu pořadí.");
  const ordered = await c.query<{ recipe_id: number }>(
    `SELECT cr.recipe_id FROM collection_recipes cr JOIN recipes r ON r.id = cr.recipe_id
     WHERE cr.collection_id = $1 AND r.deleted_at IS NULL ORDER BY cr.sort_order, cr.recipe_id`, [id]);
  const ids = ordered.rows.map(r => r.recipe_id);
  const pos = ids.indexOf(recipeId);
  const next = pos + (action === "up" ? -1 : 1);
  if (pos < 0 || next < 0 || next >= ids.length) throw invalid("Pořadí nelze změnit.");
  [ids[pos], ids[next]] = [ids[next], ids[pos]];
  await c.query(
    `UPDATE collection_recipes cr SET sort_order = x.pos
     FROM unnest($2::int[]) WITH ORDINALITY AS x(id, pos)
     WHERE cr.collection_id = $1 AND cr.recipe_id = x.id`, [id, ids]);
}

export async function changeGuest(c: PoolClient, id: number, userId: string, body: Input) {
  const res = body.remove === true
    ? await c.query("DELETE FROM collection_access WHERE collection_id = $1 AND user_id = $2", [id, userId])
    : await c.query("UPDATE collection_access SET expires_at = $3 WHERE collection_id = $1 AND user_id = $2",
        [id, userId, dateValue(body.expires_at)]);
  if (!res.rowCount) throw missing();
}

export async function createCollectionInvite(c: PoolClient, id: number, actor: string, body: Input) {
  const days = body.accessDays == null || body.accessDays === "" ? null : body.accessDays;
  const uses = body.maxUses ?? 1;
  if (days !== null && (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > 36500)) {
    throw invalid("Zadejte 1 až 36 500 dní nebo pole nechte prázdné.");
  }
  if (typeof uses !== "number" || !Number.isInteger(uses) || uses < 1 || uses > POZVANKA_MAX_POUZITI) {
    throw invalid(`Zadejte 1 až ${POZVANKA_MAX_POUZITI} použití.`);
  }
  const token = randomBytes(32).toString("base64url");
  const res = await c.query<{ id: number }>(
    `INSERT INTO collection_invites (collection_id, token_hash, created_by, expires_at, max_uses, access_days)
     VALUES ($1, $2, $3, now() + make_interval(days => $4), $5, $6) RETURNING id`,
    [id, hashToken(token), actor, POZVANKA_PLATNOST_DNI, uses, days]);
  return { id: res.rows[0].id, token };
}

const inviteQuery = `SELECT i.id, i.collection_id, i.created_by, i.access_days, c.name, c.available_until
  FROM collection_invites i JOIN collections c ON c.id = i.collection_id
  WHERE i.token_hash = $1 AND i.revoked_at IS NULL AND i.expires_at > now()
    AND i.uses < i.max_uses AND (c.available_until IS NULL OR c.available_until > now())`;

export async function previewCollectionInvite(token: string) {
  if (!isTokenShape(token)) return null;
  return (await pool.query<{ name: string; access_days: number | null; available_until: Date | null }>(
    inviteQuery, [hashToken(token)])).rows[0] ?? null;
}

export async function acceptCollectionInvite(token: string, userId: string) {
  const unavailable = () => new SkupinaChyba(404, "invalid", "Pozvánka neplatí. Požádejte o novou.");
  if (!isTokenShape(token)) throw unavailable();
  return inTx(async c => {
    const inv = (await c.query(`${inviteQuery} FOR UPDATE OF i`, [hashToken(token)])).rows[0];
    if (!inv) throw unavailable();
    const u = await c.query('SELECT email_verified FROM "user" WHERE id = $1', [userId]);
    if (!u.rows[0]?.email_verified) throw new SkupinaChyba(403, "email", "Nejdřív potvrďte e-mail v Mém účtu.");
    // NULL je bez konce. I souběžné přijetí různých pozvánek smí přístup jen prodloužit.
    const grant = await c.query(
      `INSERT INTO collection_access (collection_id, user_id, added_by, expires_at)
       VALUES ($1, $2, $3, CASE WHEN $4::int IS NULL THEN NULL ELSE now() + make_interval(days => $4) END)
       ON CONFLICT (collection_id, user_id) DO UPDATE
         SET expires_at = excluded.expires_at, added_by = excluded.added_by
         WHERE collection_access.expires_at IS NOT NULL
           AND (excluded.expires_at IS NULL OR excluded.expires_at > collection_access.expires_at)`,
      [inv.collection_id, userId, inv.created_by, inv.access_days]);
    if (grant.rowCount) await c.query("UPDATE collection_invites SET uses = uses + 1 WHERE id = $1", [inv.id]);
    return { id: inv.collection_id };
  });
}
