import { validTag } from "@/lib/tag-labels";
import { redirect } from "next/navigation";
import { pool } from "@/db";
import { getSessionAccess } from "@/lib/auth-access";
import { notCopiedByUserSql, visibleRecipeSql } from "@/lib/recipe-access";
import { tagKey, tagKeys } from "@/lib/tag-labels";

export const dynamic = "force-dynamic";

/**
 * GET /recepty/nahodny[?stitek=bezmasa] — tlačítko „Náhodný recept“ na webu: přesměruje na detail
 * náhodného receptu, který účet vidí (veřejný, vlastní, sdílený k úpravám), bez originálů,
 * ke kterým má účet vlastní kopii (E1, stejně jako losování appky).
 *
 * Záměrně ne /api/recipes/random: to je „Dnes vařím“ appky (jen oběd, bez štítku vždy `obed`,
 * ochranná lhůta, připnutý dnešní recept). Tady jsou všechny recepty, volitelně jen se štítkem;
 * štítek se porovnává přes tagKey, takže sedí i stará data („bez-masa“, „Bezmasé“).
 */
export async function GET(request: Request) {
  const { session } = await getSessionAccess();
  if (!session?.user) redirect("/login");

  const rawTag = new URL(request.url).searchParams.get("stitek") ?? "";
  const tag = validTag(rawTag) ? tagKey(rawTag) : "";

  const res = await pool.query<{ id: number; tags: string[] | null }>(
    `SELECT r.id, r.tags FROM recipes r
     WHERE ${visibleRecipeSql("r", "$1")} AND ${notCopiedByUserSql("r", "$1")}`,
    [session.user.id]
  );
  const candidates = tag ? res.rows.filter((r) => tagKeys(r.tags).includes(tag)) : res.rows;
  if (candidates.length === 0) redirect("/recepty");

  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  redirect(`/recepty/${pick.id}`);
}
