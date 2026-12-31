import { pool } from "@/db";
import { activeCollectionSql, visibleRecipeSql } from "@/lib/recipe-access";
import { zarizeni } from "@/lib/nastaveni-hodnoty";

export async function nastaveniUctu(id: string, client: Pick<typeof pool, "query"> = pool) {
  const { rows } = await client.query<{
    servings: number; group_id: number | null; keep_awake: boolean; timer_sound: boolean;
    invite_emails: boolean; photo_version: string | null;
  }>(`SELECT coalesce(s.servings, 4) AS servings, m.group_id,
      coalesce(s.keep_awake, true) AS keep_awake, coalesce(s.timer_sound, true) AS timer_sound,
      coalesce(s.invite_emails, true) AS invite_emails, s.photo_version
    FROM "user" u LEFT JOIN user_settings s ON s.user_id = u.id
    LEFT JOIN group_members m ON m.user_id = u.id AND m.group_id = s.default_group_id
    WHERE u.id = $1`, [id]);
  return rows[0];
}

export async function prihlaseni(id: string, aktualni: string) {
  const [sessions, trusted] = await Promise.all([
    pool.query<{ id: string; user_agent: string | null; aktivita: Date }>(
      `SELECT id, user_agent, coalesce(last_active_at, updated_at) AS aktivita
       FROM session WHERE user_id = $1 AND expires_at > now()
       ORDER BY (id = $2) DESC, aktivita DESC`, [id, aktualni]),
    pool.query<{ id: string; expires_at: Date; created_at: Date; device_label: string | null }>(
      `SELECT id, expires_at, created_at, device_label FROM verification
       WHERE value = $1 AND identifier LIKE 'trust-device-%' AND expires_at > now()
       ORDER BY created_at DESC`, [id]),
  ]);
  return {
    relace: sessions.rows.map(s => ({
      id: s.id, toto: s.id === aktualni, nazev: zarizeni(s.user_agent), aktivita: s.aktivita,
    })),
    duvera: trusted.rows,
  };
}

// I správci tady vidí jen vlastní sdílení. Odkaz smí zrušit autor odkazu nebo receptu.
export const vlastniOdkaz = `s.recipe_id = r.id AND s.revoked_at IS NULL
  AND (r.user_id = $1 OR s.created_by = $1) AND ${visibleRecipeSql("r", "$1")}`;

export async function sdileni(id: string) {
  const [hoste, odkazy] = await Promise.all([
    pool.query<{ id: number; name: string; host: string; do: Date | null }>(
      `SELECT c.id, c.name, coalesce(nullif(u.display_username, ''), u.name) AS host,
              least(c.available_until, ca.expires_at) AS "do"
       FROM collections c JOIN collection_access ca ON ca.collection_id = c.id
       JOIN "user" u ON u.id = ca.user_id
       WHERE c.owner_id = $1 AND ${activeCollectionSql} ORDER BY c.name, host`, [id]),
    pool.query<{ id: number; title: string; token: string; created_at: Date }>(
      `SELECT s.id, r.title, s.token, s.created_at FROM recipe_shares s, recipes r
       WHERE ${vlastniOdkaz} ORDER BY s.created_at DESC`, [id]),
  ]);
  return { hoste: hoste.rows, odkazy: odkazy.rows };
}
