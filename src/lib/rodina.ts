/**
 * Skupina „Rodina“ (groups.legacy_family) z dávky D1 (docs/PRODUKCE.md kap. 2.4).
 *
 * D1 plnila nové sloupce a tabulky, aby D2 neměla díry (od D2 z nich čte oprávnění src/lib/recipe-access.ts;
 * nové recepty a kopie berou skupinu přes defaultGroupIdFor v src/lib/skupiny.ts, familyGroupIdFor zůstává pro testy D1):
 * - nový recept člena Rodiny dostane recipes.group_id Rodiny (i soukromý a i kopie: group_id je „domovská“ skupina,
 *   o tom, kdo recept vidí, v D2 rozhoduje visibility; díky tomu převod public → group v D2 nechytí recept bez skupiny,
 *   ani když ho autor mezitím přepne z private na public);
 * - účet, který založí admin ve Správě, se přidá do Rodiny (dnes každý účet vidí všechny „veřejné“ recepty, v D2 je uvidí jen člen).
 * Když Rodina neexistuje (čerstvá DB bez dat), je obojí no-op.
 */
import { sql, type SQL } from "drizzle-orm";
import type { GroupRole } from "@/db/schema";

/** Výraz pro INSERT/UPDATE: id Rodiny, když je účet jejím členem, jinak NULL. */
export function familyGroupIdFor(userId: string): SQL<number | null> {
  return sql<number | null>`(SELECT g.id FROM groups g JOIN group_members m ON m.group_id = g.id
    WHERE g.legacy_family AND m.user_id = ${userId})`;
}

/** Příkaz, který účet přidá do Rodiny (nic, když Rodina neexistuje nebo už je členem). */
export function addToFamilySql(userId: string, role: Exclude<GroupRole, "owner">): SQL {
  return sql`INSERT INTO group_members (group_id, user_id, role)
    SELECT g.id, ${userId}, ${role} FROM groups g WHERE g.legacy_family
    ON CONFLICT (group_id, user_id) DO NOTHING`;
}
