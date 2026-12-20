/**
 * Skupiny a viditelnost receptu (D2, docs/PRODUKCE.md kap. 2.3 a 9).
 *
 * D2 zná jen členství (group_members) a výchozí skupinu účtu. Zakládání skupin, pozvánky a výběr ze víc skupin
 * přijdou v D5 (src/app/api/skupiny/…); do té doby je každý účet nejvýš v jedné skupině (Rodina).
 */
import { pool } from "@/db";

export type VisibilityInput = "private" | "group";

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

/**
 * Výchozí skupina účtu: Rodina (legacy_family), jinak skupina, kam vstoupil nejdřív. null = v žádné skupině.
 * Pravidlo z kap. 9 („při víc skupinách poslední použitá“, user.last_group_id) přijde s D5, dnes víc skupin nejde.
 */
export async function defaultGroupIdFor(userId: string): Promise<number | null> {
  const res = await pool.query<{ group_id: number }>(
    `SELECT m.group_id FROM group_members m JOIN groups g ON g.id = m.group_id
     WHERE m.user_id = $1
     ORDER BY g.legacy_family DESC, m.joined_at, m.group_id
     LIMIT 1`,
    [userId]
  );
  return res.rows[0]?.group_id ?? null;
}

export async function isGroupMember(groupId: number, userId: string): Promise<boolean> {
  const res = await pool.query(`SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2`, [groupId, userId]);
  return (res.rowCount ?? 0) > 0;
}

/**
 * Do které skupiny recept patří, když se přepne na 'group':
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

export async function groupName(groupId: number | null): Promise<string | null> {
  if (groupId === null) return null;
  const res = await pool.query<{ name: string }>(`SELECT name FROM groups WHERE id = $1`, [groupId]);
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
