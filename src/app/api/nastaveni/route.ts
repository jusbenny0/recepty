import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, pool } from "@/db";
import { user, userSettings } from "@/db/schema";
import { apiError, badRequest, jsonBody, NO_STORE, notFound, serverError } from "@/lib/appka-api";
import { requireAuthorizedSession } from "@/lib/auth-access";
import { hesloSedi } from "@/lib/overit-heslo";
import { povolit, LIMITY } from "@/lib/limit";
import { vlastniOdkaz } from "@/lib/nastaveni";
import { zobrazovaneJmeno } from "@/lib/nastaveni-hodnoty";

const cislo = z.int().positive().max(2147483647);
const identifikator = z.string().min(1).max(128);
const volba = z.discriminatedUnion("akce", [
  z.strictObject({ akce: z.literal("jmeno"), hodnota: z.string() }),
  z.strictObject({ akce: z.literal("porce"), hodnota: cislo.max(99) }),
  z.strictObject({ akce: z.literal("skupina"), hodnota: cislo.nullable() }),
  z.strictObject({ akce: z.enum(["zvuk", "obrazovka", "pozvanky"]), hodnota: z.boolean() }),
  z.strictObject({ akce: z.literal("odkaz"), id: cislo }),
  z.strictObject({ akce: z.literal("relace"), id: identifikator }),
  z.strictObject({ akce: z.literal("ostatni") }),
  z.strictObject({ akce: z.literal("duvera"), id: identifikator, heslo: z.string().min(1) }),
]);

export async function POST(request: Request) {
  const auth = await requireAuthorizedSession().catch(() => null);
  if (!auth) return apiError(401, "unauthorized", "Přihlaste se znovu.");
  const id = auth.user.id;
  const aktualni = auth.session.session.id;
  const parsed = volba.safeParse(await jsonBody(request));
  if (!parsed.success) return badRequest("Zkontrolujte zadané údaje.");
  const data = parsed.data;
  try {
    switch (data.akce) {
      case "jmeno": {
        const name = zobrazovaneJmeno(data.hodnota);
        if (!name) return badRequest("Použijte 1 až 60 znaků. Jméno může obsahovat písmena, číslice, mezery, tečky, pomlčky a apostrofy.");
        await db.update(user).set({ name, displayUsername: name, updatedAt: new Date() }).where(eq(user.id, id));
        break;
      }
      case "relace":
      case "ostatni": {
        const res = await pool.query(`DELETE FROM session WHERE user_id = $1 AND id <> $2
          AND ($3::text IS NULL OR id = $3)`, [id, aktualni, data.akce === "ostatni" ? null : data.id]);
        if (data.akce === "relace" && !res.rowCount) return notFound("Přihlášení nebylo nalezeno.");
        break;
      }
      case "duvera": {
        if (!povolit(`duvera:${id}`, LIMITY.smazaniUctu)) return apiError(429, "limit", "Zkuste to za 15 minut.");
        if (!await hesloSedi(id, data.heslo)) return badRequest("Současné heslo nesedí.");
        const res = await pool.query(`DELETE FROM verification WHERE value = $1
          AND identifier LIKE 'trust-device-%' AND id = $2`, [id, data.id]);
        if (!res.rowCount) return notFound("Zařízení nebylo nalezeno.");
        break;
      }
      case "odkaz": {
        const res = await pool.query(`UPDATE recipe_shares s SET revoked_at = now() FROM recipes r
          WHERE s.id = $2 AND ${vlastniOdkaz}`, [id, data.id]);
        if (!res.rowCount) return notFound("Odkaz už není dostupný.");
        break;
      }
      case "skupina": {
        const res = await pool.query(`INSERT INTO user_settings(user_id, default_group_id)
          SELECT $1::text, $2::int WHERE $2::int IS NULL OR EXISTS
            (SELECT 1 FROM group_members WHERE user_id = $1 AND group_id = $2 FOR KEY SHARE)
          ON CONFLICT (user_id) DO UPDATE SET default_group_id = excluded.default_group_id`, [id, data.hodnota]);
        if (!res.rowCount) return badRequest("Vyberte skupinu, ve které jste členem.");
        break;
      }
      default: {
        const set = data.akce === "porce" ? { servings: data.hodnota }
          : data.akce === "obrazovka" ? { keepAwake: data.hodnota }
          : data.akce === "zvuk" ? { timerSound: data.hodnota } : { inviteEmails: data.hodnota };
        await db.insert(userSettings).values({ userId: id, ...set })
          .onConflictDoUpdate({ target: userSettings.userId, set });
      }
    }
    return Response.json({ ok: true }, { headers: NO_STORE });
  } catch {
    return serverError();
  }
}
