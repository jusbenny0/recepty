/**
 * Skupiny, členství, pozvánky a viditelnost receptu (D2 a D5, docs/PRODUKCE.md kap. 2.3, 4 a 9).
 *
 * Role: owner (vlastník, právě jeden), admin (správce skupiny), member (člen).
 * - Přejmenovat a zvát: owner a admin. Pozvánku s rolí admin smí jen owner.
 * - Měnit role a předat vlastnictví: owner. Smazat skupinu: owner.
 * - Odebrat člena: owner kohokoli, admin kohokoli kromě ownera. Odejít smí každý kromě ownera (ten nejdřív předá vlastnictví;
 *   je-li ve skupině sám, odchod = smazání skupiny).
 * - Odchod / odebrání: recepty toho člena ve skupině → 'private' bez skupiny (zůstanou mu), jeho oblíbené a záznamy vaření zůstanou;
 *   zruší se editorská práva mezi ním a lidmi, se kterými už nesdílí žádnou skupinu (editor je jen „z okruhu spolučlenů“, kap. 2.3).
 * - Smazání skupiny: recepty skupiny → 'private' u svých autorů; recepty bez autora (účet smazán, O2) dostane jako soukromé ten, kdo skupinu maže.
 * - Rodinu (groups.legacy_family, 164 receptů Lenky) v D5 smazat nejde (ani odchodem posledního člena).
 *
 * Pozvánka: token 32 bajtů (base64url) jen v odkazu, v DB sha256. Platnost 7 dní, výchozí max_uses 1 (1–20).
 * Přijetí: přihlášený účet s ověřeným e-mailem (stávající účty mají `email_verified = true`), pozvánka s e-mailem jen účtem s tou adresou.
 * Kdo už je členem, nic se nespotřebuje.
 *
 * Chyby se hlásí výjimkou SkupinaChyba (status, code, česká zpráva); routy ji převádějí na `{ error, code }`.
 * Kdo není členem skupiny, dostane 404 stejně jako u neexistující skupiny (neprozradí, že existuje).
 */
import { createHash, randomBytes } from "crypto";
import type { PoolClient } from "pg";
import { pool } from "@/db";
import type { GroupRole } from "@/db/schema";

export type VisibilityInput = "private" | "group";

export const MAX_VLASTNENYCH_SKUPIN = 10;
export const POZVANKA_PLATNOST_DNI = 7;
export const POZVANKA_MAX_POUZITI = 20;

export const ROLE_POPISEK: Record<GroupRole, string> = {
  owner: "Vlastník",
  admin: "Správce skupiny",
  member: "Člen",
};

export class SkupinaChyba extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const nenalezeno = () => new SkupinaChyba(404, "not_found", "Skupina nebyla nalezena.");
const nesmite = (msg = "Na tohle nemáte ve skupině oprávnění.") => new SkupinaChyba(403, "forbidden", msg);

// ───────────────────────── viditelnost receptu (D2) ─────────────────────────

/**
 * Viditelnost z požadavku: 'group' i 'public' (dnešní APK posílá při založení vždy 'public') → 'group',
 * cokoli jiného → 'private' (jako dřív). null = pole chybí (PATCH bez viditelnosti nic nemění).
 */
export function parseVisibilityInput(raw: unknown): VisibilityInput | null {
  if (raw === null || raw === undefined) return null;
  const v = String(raw).trim();
  return v === "group" || v === "public" ? "group" : "private";
}

/** Uložená viditelnost pro porovnání: staré 'public' = 'group'. */
export function normalizeStoredVisibility(v: string): VisibilityInput {
  return v === "group" || v === "public" ? "group" : "private";
}

/** group_id z formuláře / appky: kladné celé číslo, jinak null (pole chybí nebo je prázdné). undefined = neplatné. */
export function parseGroupIdInput(raw: unknown): number | null | undefined {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (s === "") return null;
  if (!/^\d{1,9}$/.test(s) || Number(s) <= 0) return undefined;
  return Number(s);
}

/**
 * Výchozí skupina účtu (D5): poslední použitá (user.last_group_id, jen když v ní účet pořád je),
 * jinak Rodina (legacy_family), jinak skupina, kam vstoupil nejdřív. null = v žádné skupině.
 * Pro Lenku a Adama (jen Rodina) je to vždy Rodina, stejně jako v D2.
 */
export async function defaultGroupIdFor(userId: string, client: PoolClient | typeof pool = pool): Promise<number | null> {
  const res = await client.query<{ group_id: number }>(
    `SELECT m.group_id FROM group_members m JOIN groups g ON g.id = m.group_id
     WHERE m.user_id = $1
     ORDER BY (m.group_id = (SELECT last_group_id FROM "user" WHERE id = $1)) IS TRUE DESC,
              g.legacy_family DESC, m.joined_at, m.group_id
     LIMIT 1`,
    [userId]
  );
  return res.rows[0]?.group_id ?? null;
}

/** Zapamatuje skupinu jako poslední použitou (best-effort, chyba nic neshodí). */
export async function rememberLastGroup(userId: string, groupId: number): Promise<void> {
  try {
    await pool.query(`UPDATE "user" SET last_group_id = $2 WHERE id = $1 AND last_group_id IS DISTINCT FROM $2`, [userId, groupId]);
  } catch (err) {
    console.error("[skupiny] last_group_id se nepodařilo uložit:", err);
  }
}

export async function isGroupMember(groupId: number, userId: string): Promise<boolean> {
  const res = await pool.query(`SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2`, [groupId, userId]);
  return (res.rowCount ?? 0) > 0;
}

/**
 * Do které skupiny recept patří, když se přepne na 'group' (bez výslovné volby skupiny):
 * - jeho dosavadní group_id, pokud v ní autor je (nebo recept autora nemá, např. po smazání účtu, O2),
 * - jinak výchozí skupina autora,
 * - null = autor není v žádné skupině (recept zůstane soukromý).
 * Rozhoduje autor receptu, ne ten, kdo upravuje (admin upravuje cizí recept).
 */
export async function groupIdForRecipe(ownerId: string | null, currentGroupId: number | null): Promise<number | null> {
  if (currentGroupId !== null && (ownerId === null || (await isGroupMember(currentGroupId, ownerId)))) {
    return currentGroupId;
  }
  return ownerId ? defaultGroupIdFor(ownerId) : null;
}

export async function groupName(groupId: number | null, client: Pick<typeof pool, "query"> = pool): Promise<string | null> {
  if (groupId === null) return null;
  const res = await client.query<{ name: string }>(`SELECT name FROM groups WHERE id = $1`, [groupId]);
  return res.rows[0]?.name ?? null;
}

/** Jsou dva účty spolu v nějaké skupině? (výběr editora, PRODUKCE.md 2.3) */
export async function shareAGroup(userA: string, userB: string): Promise<boolean> {
  const res = await pool.query(
    `SELECT 1 FROM group_members a JOIN group_members b ON b.group_id = a.group_id
     WHERE a.user_id = $1 AND b.user_id = $2 LIMIT 1`,
    [userA, userB]
  );
  return (res.rowCount ?? 0) > 0;
}

export interface SkupinaVolba {
  id: number;
  name: string;
}

/** Skupiny účtu pro výběr ve formuláři receptu: výchozí (defaultGroupIdFor) první, pak podle názvu. */
export async function groupChoicesFor(userId: string | null): Promise<SkupinaVolba[]> {
  if (!userId) return [];
  const def = await defaultGroupIdFor(userId);
  const res = await pool.query<SkupinaVolba>(
    `SELECT g.id, g.name FROM group_members m JOIN groups g ON g.id = m.group_id
     WHERE m.user_id = $1 ORDER BY (g.id = $2) IS TRUE DESC, lower(g.name), g.id`,
    [userId, def]
  );
  return res.rows;
}

// ───────────────────────── čtení skupin ─────────────────────────

export interface MojeSkupina {
  id: number;
  name: string;
  role: GroupRole;
  clenu: number;
  /** Rodina z migrace (nejde smazat) */
  rodina: boolean;
}

export async function listMyGroups(userId: string): Promise<MojeSkupina[]> {
  const res = await pool.query(
    `SELECT g.id, g.name, m.role, g.legacy_family,
            (SELECT count(*) FROM group_members x WHERE x.group_id = g.id)::int AS clenu
     FROM group_members m JOIN groups g ON g.id = m.group_id
     WHERE m.user_id = $1
     ORDER BY g.legacy_family DESC, lower(g.name), g.id`,
    [userId]
  );
  return res.rows.map((r) => ({ id: r.id, name: r.name, role: r.role, clenu: r.clenu, rodina: r.legacy_family }));
}

export interface SkupinaDetail {
  id: number;
  name: string;
  rodina: boolean;
  mojeRole: GroupRole;
}

/** Skupina z pohledu člena; nečlen i neexistující skupina → SkupinaChyba 404. */
export async function getGroupForMember(groupId: number, userId: string): Promise<SkupinaDetail> {
  const res = await pool.query(
    `SELECT g.id, g.name, g.legacy_family, m.role FROM groups g
     JOIN group_members m ON m.group_id = g.id AND m.user_id = $2
     WHERE g.id = $1`,
    [groupId, userId]
  );
  const r = res.rows[0];
  if (!r) throw nenalezeno();
  return { id: r.id, name: r.name, rodina: r.legacy_family, mojeRole: r.role };
}

export interface Clen {
  id: string;
  jmeno: string;
  role: GroupRole;
  joinedAt: string;
}

/** Členové skupiny (jen jméno pro zobrazení a role, bez e-mailů). Volající ověří členství. */
export async function listMembers(groupId: number): Promise<Clen[]> {
  const res = await pool.query(
    `SELECT u.id, coalesce(nullif(u.display_username, ''), nullif(u.username, ''), u.name) AS jmeno, m.role, m.joined_at
     FROM group_members m JOIN "user" u ON u.id = m.user_id
     WHERE m.group_id = $1
     ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, lower(coalesce(u.display_username, u.username, u.name))`,
    [groupId]
  );
  return res.rows.map((r) => ({ id: r.id, jmeno: r.jmeno, role: r.role, joinedAt: new Date(r.joined_at).toISOString() }));
}

export interface Pozvanka {
  id: number;
  email: string | null;
  role: Exclude<GroupRole, "owner">;
  maxUses: number;
  uses: number;
  expiresAt: string;
  createdAt: string;
  odKoho: string | null;
}

/** Aktivní pozvánky skupiny (nezrušené, neprošlé, nevyčerpané). Odkaz se neukazuje: v DB je jen otisk tokenu. */
export async function listActiveInvites(groupId: number): Promise<Pozvanka[]> {
  const res = await pool.query(
    `SELECT i.id, i.email, i.role, i.max_uses, i.uses, i.expires_at, i.created_at,
            coalesce(nullif(u.display_username, ''), nullif(u.username, ''), u.name) AS od_koho
     FROM group_invites i LEFT JOIN "user" u ON u.id = i.created_by
     WHERE i.group_id = $1 AND i.revoked_at IS NULL AND i.expires_at > now() AND i.uses < i.max_uses
     ORDER BY i.created_at DESC, i.id DESC`,
    [groupId]
  );
  return res.rows.map((r) => ({
    id: r.id,
    email: r.email,
    role: r.role,
    maxUses: r.max_uses,
    uses: r.uses,
    expiresAt: new Date(r.expires_at).toISOString(),
    createdAt: new Date(r.created_at).toISOString(),
    odKoho: r.od_koho ?? null,
  }));
}

// ───────────────────────── zápisy ─────────────────────────

export async function inTx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (err) {
    await c.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    c.release();
  }
}

/** Název skupiny: bez řídicích znaků, mezery srovnané, 1–80 znaků. */
export function cleanGroupName(raw: unknown): string {
  const name = String(raw ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (!name) throw new SkupinaChyba(400, "bad_request", "Napište název skupiny.");
  if (name.length > 80) throw new SkupinaChyba(400, "bad_request", "Název skupiny může mít nejvýš 80 znaků.");
  return name;
}

/** Zamkne skupinu a vrátí roli účtu v ní (nečlen / neexistující → 404). */
async function lockGroup(c: PoolClient, groupId: number, userId: string): Promise<{ role: GroupRole; rodina: boolean; name: string }> {
  const g = await c.query(`SELECT id, name, legacy_family FROM groups WHERE id = $1 FOR UPDATE`, [groupId]);
  if (!g.rows[0]) throw nenalezeno();
  const m = await c.query<{ role: GroupRole }>(`SELECT role FROM group_members WHERE group_id = $1 AND user_id = $2`, [groupId, userId]);
  if (!m.rows[0]) throw nenalezeno();
  return { role: m.rows[0].role, rodina: g.rows[0].legacy_family, name: g.rows[0].name };
}

export async function createGroup(userId: string, rawName: unknown): Promise<{ id: number; name: string }> {
  const name = cleanGroupName(rawName);
  return inTx(async (c) => {
    // zámek na účet, ať dva souběžné požadavky nepřelezou limit
    await c.query(`SELECT id FROM "user" WHERE id = $1 FOR UPDATE`, [userId]);
    const owned = await c.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM group_members WHERE user_id = $1 AND role = 'owner'`,
      [userId]
    );
    if (owned.rows[0].n >= MAX_VLASTNENYCH_SKUPIN) {
      throw new SkupinaChyba(409, "limit", `Můžete vlastnit nejvýš ${MAX_VLASTNENYCH_SKUPIN} skupin.`);
    }
    const g = await c.query<{ id: number }>(`INSERT INTO groups (name, created_by) VALUES ($1, $2) RETURNING id`, [name, userId]);
    await c.query(`INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, 'owner')`, [g.rows[0].id, userId]);
    return { id: g.rows[0].id, name };
  });
}

export async function renameGroup(groupId: number, actorId: string, rawName: unknown): Promise<{ name: string }> {
  const name = cleanGroupName(rawName);
  return inTx(async (c) => {
    const { role } = await lockGroup(c, groupId, actorId);
    if (role === "member") throw nesmite("Skupinu může přejmenovat jen vlastník nebo správce skupiny.");
    await c.query(`UPDATE groups SET name = $2, updated_at = now() WHERE id = $1`, [groupId, name]);
    return { name };
  });
}

/**
 * Zruší editorská práva mezi `userIds` a lidmi, se kterými už nesdílejí žádnou skupinu (oběma směry).
 * Recepty bez autora (O2) se neřeší: jejich editory spravuje skupina.
 */
async function cleanupEditors(c: PoolClient, userIds: string[]): Promise<number> {
  if (userIds.length === 0) return 0;
  const res = await c.query(
    `DELETE FROM recipe_editors e USING recipes r
     WHERE e.recipe_id = r.id AND r.user_id IS NOT NULL
       AND (e.user_id = ANY($1::text[]) OR r.user_id = ANY($1::text[]))
       AND NOT EXISTS (SELECT 1 FROM group_members a JOIN group_members b ON b.group_id = a.group_id
                       WHERE a.user_id = r.user_id AND b.user_id = e.user_id)`,
    [userIds]
  );
  return res.rowCount ?? 0;
}

/** Smaže skupinu v otevřené transakci (skupina už zamčená). Vrací počet receptů, které přešly na soukromé. */
async function deleteGroupTx(c: PoolClient, groupId: number, actorId: string): Promise<number> {
  const members = (await c.query<{ user_id: string }>(`SELECT user_id FROM group_members WHERE group_id = $1`, [groupId])).rows.map((r) => r.user_id);
  // recepty bez autora (účet smazán, O2) by po smazání skupiny neviděl nikdo: dostane je ten, kdo skupinu maže
  await c.query(`UPDATE recipes SET user_id = $2 WHERE group_id = $1 AND user_id IS NULL`, [groupId, actorId]);
  // všechny recepty skupiny (i v Koši, ať se po obnovení nevrátí do neexistující skupiny) → soukromé u autorů
  await c.query(`UPDATE recipe_shares SET revoked_at = now()
    WHERE revoked_at IS NULL AND recipe_id IN (SELECT id FROM recipes WHERE group_id = $1)`, [groupId]);
  const moved = await c.query(`UPDATE recipes SET visibility = 'private', group_id = NULL WHERE group_id = $1`, [groupId]);
  await c.query(`UPDATE "user" SET last_group_id = NULL WHERE last_group_id = $1`, [groupId]);
  await c.query(`DELETE FROM groups WHERE id = $1`, [groupId]); // členové a pozvánky kaskádou
  await cleanupEditors(c, members);
  return moved.rowCount ?? 0;
}

export async function deleteGroup(groupId: number, actorId: string): Promise<{ soukromych: number }> {
  return inTx(async (c) => {
    const { role, rodina } = await lockGroup(c, groupId, actorId);
    if (role !== "owner") throw nesmite("Skupinu může smazat jen její vlastník.");
    if (rodina) throw new SkupinaChyba(409, "rodina", "Skupinu Rodina nejde smazat.");
    return { soukromych: await deleteGroupTx(c, groupId, actorId) };
  });
}

/** Člen opouští skupinu (sám nebo odebráním). Skupina zamčená, role ověřené volajícím. */
async function removeMemberTx(c: PoolClient, groupId: number, userId: string): Promise<number> {
  await c.query(`DELETE FROM group_members WHERE group_id = $1 AND user_id = $2`, [groupId, userId]);
  // jeho recepty ve skupině (i v Koši) → soukromé bez skupiny, zůstanou mu; jejich odkazy přestanou platit
  await c.query(`UPDATE recipe_shares SET revoked_at = now()
    WHERE revoked_at IS NULL AND recipe_id IN (SELECT id FROM recipes WHERE group_id = $1 AND user_id = $2)`, [groupId, userId]);
  const moved = await c.query(
    `UPDATE recipes SET visibility = 'private', group_id = NULL WHERE group_id = $1 AND user_id = $2`,
    [groupId, userId]
  );
  await c.query(`UPDATE "user" SET last_group_id = NULL WHERE id = $1 AND last_group_id = $2`, [userId, groupId]);
  await cleanupEditors(c, [userId]);
  return moved.rowCount ?? 0;
}

export type OdchodVysledek = { stav: "odesel"; soukromych: number } | { stav: "skupina-smazana"; soukromych: number };

/**
 * DELETE …/clenove/[userId]: odejít (actor = target) nebo odebrat člena.
 * Vlastník odejít nemůže, dokud jsou ve skupině další (nejdřív předá vlastnictví); sám = smazání skupiny (Rodina ne).
 */
export async function leaveOrRemove(groupId: number, actorId: string, targetId: string): Promise<OdchodVysledek> {
  return inTx(async (c) => {
    const { role, rodina } = await lockGroup(c, groupId, actorId);
    if (actorId === targetId) {
      const others = await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM group_members WHERE group_id = $1 AND user_id <> $2`, [groupId, actorId]);
      if (others.rows[0].n === 0) {
        if (rodina) throw new SkupinaChyba(409, "rodina", "Skupinu Rodina nejde opustit, jste v ní poslední.");
        return { stav: "skupina-smazana", soukromych: await deleteGroupTx(c, groupId, actorId) };
      }
      if (role === "owner") {
        throw new SkupinaChyba(409, "owner", "Skupinu vlastníte. Než odejdete, předejte vlastnictví jinému členovi.");
      }
      return { stav: "odesel", soukromych: await removeMemberTx(c, groupId, actorId) };
    }
    if (role === "member") throw nesmite("Členy může odebírat jen vlastník nebo správce skupiny.");
    const t = await c.query<{ role: GroupRole }>(`SELECT role FROM group_members WHERE group_id = $1 AND user_id = $2`, [groupId, targetId]);
    if (!t.rows[0]) throw new SkupinaChyba(404, "not_found", "Tento člověk ve skupině není.");
    if (t.rows[0].role === "owner") throw nesmite("Vlastníka skupiny nejde odebrat.");
    return { stav: "odesel", soukromych: await removeMemberTx(c, groupId, targetId) };
  });
}

/** PATCH …/clenove/[userId] { role }: jen vlastník. role 'owner' = předání vlastnictví (dosavadní vlastník → správce). */
export async function changeRole(groupId: number, actorId: string, targetId: string, rawRole: unknown): Promise<{ role: GroupRole }> {
  const role = String(rawRole ?? "");
  if (role !== "owner" && role !== "admin" && role !== "member") {
    throw new SkupinaChyba(400, "bad_request", "Neplatná role.");
  }
  return inTx(async (c) => {
    const me = await lockGroup(c, groupId, actorId);
    if (me.role !== "owner") throw nesmite("Role může měnit jen vlastník skupiny.");
    if (targetId === actorId) throw new SkupinaChyba(400, "bad_request", "Svou roli změníte předáním vlastnictví jinému členovi.");
    const t = await c.query(`SELECT role FROM group_members WHERE group_id = $1 AND user_id = $2`, [groupId, targetId]);
    if (!t.rows[0]) throw new SkupinaChyba(404, "not_found", "Tento člověk ve skupině není.");
    if (role === "owner") {
      // částečný unikátní index group_members_one_owner: nejdřív sesadit, pak dosadit (dva příkazy)
      await c.query(`UPDATE group_members SET role = 'admin' WHERE group_id = $1 AND user_id = $2`, [groupId, actorId]);
      await c.query(`UPDATE group_members SET role = 'owner' WHERE group_id = $1 AND user_id = $2`, [groupId, targetId]);
    } else {
      await c.query(`UPDATE group_members SET role = $3 WHERE group_id = $1 AND user_id = $2`, [groupId, targetId, role]);
    }
    return { role: role as GroupRole };
  });
}

// ───────────────────────── pozvánky ─────────────────────────

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Tvar tokenu v odkazu: 32 bajtů base64url = 43 znaků. */
export function isTokenShape(token: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(token);
}

const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]+$/;

export interface NovaPozvankaVstup {
  email?: unknown;
  role?: unknown;
  maxUses?: unknown;
}

export interface NovaPozvanka {
  id: number;
  token: string;
  email: string | null;
  role: "admin" | "member";
  maxUses: number;
  expiresAt: string;
  skupina: string;
}

export function parseInviteInput(input: NovaPozvankaVstup): { email: string | null; role: "admin" | "member"; maxUses: number } {
  const rawEmail = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  if (rawEmail && (rawEmail.length > 254 || !EMAIL_RE.test(rawEmail))) {
    throw new SkupinaChyba(400, "bad_email", "Zkontrolujte prosím e-mailovou adresu.");
  }
  const role = input.role === undefined || input.role === null || input.role === "" ? "member" : String(input.role);
  if (role !== "admin" && role !== "member") throw new SkupinaChyba(400, "bad_request", "Neplatná role.");
  const maxUses = input.maxUses === undefined || input.maxUses === null || input.maxUses === "" ? 1 : Number(input.maxUses);
  if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > POZVANKA_MAX_POUZITI) {
    throw new SkupinaChyba(400, "bad_request", `Odkaz může použít 1 až ${POZVANKA_MAX_POUZITI} lidí.`);
  }
  // pozvánka na e-mail je pro jednoho člověka
  return { email: rawEmail || null, role, maxUses: rawEmail ? 1 : maxUses };
}

/** POST …/pozvanky: owner a admin; roli admin smí dát jen owner. Token se vrací jen tady (v DB je otisk). */
export async function createInvite(groupId: number, actorId: string, input: NovaPozvankaVstup): Promise<NovaPozvanka> {
  const parsed = parseInviteInput(input);
  return inTx(async (c) => {
    const { role, name } = await lockGroup(c, groupId, actorId);
    if (role === "member") throw nesmite("Zvát může jen vlastník nebo správce skupiny.");
    if (parsed.role === "admin" && role !== "owner") throw nesmite("Správce skupiny může pozvat jen vlastník.");
    const token = randomBytes(32).toString("base64url");
    const res = await c.query<{ id: number; expires_at: Date }>(
      `INSERT INTO group_invites (group_id, token_hash, email, role, created_by, expires_at, max_uses)
       VALUES ($1, $2, $3, $4, $5, now() + make_interval(days => $6), $7)
       RETURNING id, expires_at`,
      [groupId, hashToken(token), parsed.email, parsed.role, actorId, POZVANKA_PLATNOST_DNI, parsed.maxUses]
    );
    return {
      id: res.rows[0].id,
      token,
      email: parsed.email,
      role: parsed.role,
      maxUses: parsed.maxUses,
      expiresAt: new Date(res.rows[0].expires_at).toISOString(),
      skupina: name,
    };
  });
}

/** DELETE …/pozvanky/[inviteId]: owner a admin, pozvánka musí patřit téhle skupině. */
export async function revokeInvite(groupId: number, actorId: string, inviteId: number): Promise<void> {
  await inTx(async (c) => {
    const { role } = await lockGroup(c, groupId, actorId);
    if (role === "member") throw nesmite("Pozvánky může rušit jen vlastník nebo správce skupiny.");
    const res = await c.query(
      `UPDATE group_invites SET revoked_at = coalesce(revoked_at, now()) WHERE id = $1 AND group_id = $2`,
      [inviteId, groupId]
    );
    if (!res.rowCount) throw new SkupinaChyba(404, "not_found", "Pozvánka nebyla nalezena.");
  });
}

export type StavPozvanky = "platna" | "neplatna" | "zrusena" | "vyprsela" | "vycerpana";

export interface PozvankaNahled {
  stav: StavPozvanky;
  skupina?: string;
  groupId?: number;
  odKoho?: string | null;
  /** pozvánka je jen pro konkrétní e-mail (adresa se neukazuje) */
  naEmail?: boolean;
  expiresAt?: string;
}

/** Náhled pozvánky pro stránku /pozvanka/[token] (nic nemění). Neplatný token = jen stav, bez názvu skupiny. */
export async function previewInvite(token: string): Promise<PozvankaNahled> {
  if (!isTokenShape(token)) return { stav: "neplatna" };
  const res = await pool.query(
    `SELECT i.group_id, i.email, i.expires_at, i.revoked_at, i.uses, i.max_uses, g.name,
            coalesce(nullif(u.display_username, ''), nullif(u.username, ''), u.name) AS od_koho
     FROM group_invites i JOIN groups g ON g.id = i.group_id LEFT JOIN "user" u ON u.id = i.created_by
     WHERE i.token_hash = $1`,
    [hashToken(token)]
  );
  const r = res.rows[0];
  if (!r) return { stav: "neplatna" };
  const stav: StavPozvanky = r.revoked_at
    ? "zrusena"
    : new Date(r.expires_at).getTime() <= Date.now()
      ? "vyprsela"
      : r.uses >= r.max_uses
        ? "vycerpana"
        : "platna";
  if (stav !== "platna") return { stav };
  return {
    stav,
    skupina: r.name,
    groupId: r.group_id,
    odKoho: r.od_koho ?? null,
    naEmail: Boolean(r.email),
    expiresAt: new Date(r.expires_at).toISOString(),
  };
}

export interface PrijetiVysledek {
  groupId: number;
  skupina: string;
  /** už byl členem (pozvánka se nespotřebovala) */
  uzClenem: boolean;
}

/**
 * POST /api/pozvanky/[token]/prijmout. Pozvánka zamčená FOR UPDATE; kontroly v pořadí:
 * existuje → nezrušená → neprošlá → (už člen = úspěch bez spotřebování) → nevyčerpaná → e-mail → ověřený e-mail.
 */
export async function acceptInvite(
  token: string,
  user: { id: string; email: string; emailVerified: boolean }
): Promise<PrijetiVysledek> {
  if (!isTokenShape(token)) throw new SkupinaChyba(404, "neplatna", "Pozvánka neexistuje. Zkontrolujte, že máte celý odkaz.");
  return inTx(async (c) => {
    const res = await c.query(
      `SELECT i.id, i.created_by, i.group_id, i.email, i.role, i.expires_at, i.revoked_at, i.uses, i.max_uses, g.name
       FROM group_invites i JOIN groups g ON g.id = i.group_id
       WHERE i.token_hash = $1 FOR UPDATE OF i`,
      [hashToken(token)]
    );
    const inv = res.rows[0];
    if (!inv) throw new SkupinaChyba(404, "neplatna", "Pozvánka neexistuje. Zkontrolujte, že máte celý odkaz.");
    if (inv.revoked_at) throw new SkupinaChyba(410, "zrusena", "Pozvánku už někdo zrušil. Požádejte o novou.");
    if (new Date(inv.expires_at).getTime() <= Date.now()) throw new SkupinaChyba(410, "vyprsela", "Pozvánka už vypršela. Požádejte o novou.");
    const author = await c.query(`SELECT role FROM group_members WHERE group_id = $1 AND user_id = $2 FOR SHARE`,
      [inv.group_id, inv.created_by]);
    const role = author.rows[0]?.role;
    if (role !== "owner" && !(role === "admin" && inv.role === "member")) {
      throw new SkupinaChyba(410, "zrusena", "Pozvánka už neplatí. Požádejte o novou.");
    }
    const member = await c.query(`SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2`, [inv.group_id, user.id]);
    if (member.rowCount) return { groupId: inv.group_id, skupina: inv.name, uzClenem: true };
    if (inv.uses >= inv.max_uses) throw new SkupinaChyba(410, "vycerpana", "Pozvánka už byla použita. Požádejte o novou.");
    if (inv.email && (!user.emailVerified || user.email.trim().toLowerCase() !== inv.email)) {
      throw new SkupinaChyba(403, "jiny_email", "Tato pozvánka je pro jinou e-mailovou adresu. Přihlaste se účtem, na který přišla, nebo požádejte o novou.");
    }
    if (!user.emailVerified) {
      throw new SkupinaChyba(403, "neovereny_email", "Nejdřív potvrďte e-mail v nastavení.");
    }
    await c.query(`INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, $3)`, [inv.group_id, user.id, inv.role]);
    await c.query(`UPDATE group_invites SET uses = uses + 1 WHERE id = $1`, [inv.id]);
    return { groupId: inv.group_id, skupina: inv.name, uzClenem: false };
  });
}

// ───────────────────────── smazání účtu (D6 krok 1, potřeba už s D5) ─────────────────────────

/**
 * Před smazáním účtu (src/lib/ucet-smazani.ts, v jeho transakci): skupiny, které účet vlastní, předá nejstaršímu správci,
 * jinak nejstaršímu členovi (PRODUKCE.md 6.1 krok 1). Skupinu, kde je sám, smaže (recepty v ní pak jsou soukromé a smažou se s účtem).
 * Rodinu, kde je sám, nechá (vlastník smaže účet = Rodina bez členů; v praxi nenastane, Rodina má 2 členy).
 */
export async function handOverGroupsBeforeDelete(c: PoolClient, userId: string): Promise<{ predano: number; smazano: number }> {
  const owned = await c.query<{ group_id: number; legacy_family: boolean }>(
    `SELECT m.group_id, g.legacy_family FROM group_members m JOIN groups g ON g.id = m.group_id
     WHERE m.user_id = $1 AND m.role = 'owner' ORDER BY m.group_id FOR UPDATE OF g`,
    [userId]
  );
  let predano = 0;
  let smazano = 0;
  for (const { group_id, legacy_family } of owned.rows) {
    const heir = await c.query<{ user_id: string }>(
      `SELECT user_id FROM group_members WHERE group_id = $1 AND user_id <> $2
       ORDER BY (role = 'admin') DESC, joined_at, user_id LIMIT 1`,
      [group_id, userId]
    );
    if (heir.rows[0]) {
      await c.query(`UPDATE group_members SET role = 'admin' WHERE group_id = $1 AND user_id = $2`, [group_id, userId]);
      await c.query(`UPDATE group_members SET role = 'owner' WHERE group_id = $1 AND user_id = $2`, [group_id, heir.rows[0].user_id]);
      predano++;
    } else if (!legacy_family) {
      await deleteGroupTx(c, group_id, userId);
      smazano++;
    }
  }
  return { predano, smazano };
}
