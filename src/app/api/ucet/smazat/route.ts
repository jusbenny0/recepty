/**
 * D6 (docs/PRODUKCE.md kap. 6.1): smazání vlastního účtu, vždy jen přihlášeného (žádný parametr s id).
 * GET  /api/ucet/smazat              náhled: co brání (vlastník skupiny s dalšími členy, poslední admin) a přesné počty
 * POST /api/ucet/smazat { heslo }    ověří heslo (5 pokusů / 15 min), smaže účet podle O2, zruší všechny relace a smaže cookie
 *
 * Better Auth `user.deleteUser` (/api/auth/delete-user) zůstává vypnutý: mazal by účet bez pravidel O2 (soukromé recepty a fotky
 * by zůstaly bez autora, skupiny bez vlastníka).
 */
import { NextResponse, type NextRequest } from "next/server";
import { pool } from "@/db";
import { auth } from "@/lib/auth";
import { NO_STORE, apiError, jsonBody, requireApiUser, skupinaErrorResponse } from "@/lib/appka-api";
import { LIMITY, povolit } from "@/lib/limit";
import { deleteAccountWithRecipes, nahledSmazaniUctu } from "@/lib/ucet-smazani";

export async function GET() {
  const a = await requireApiUser();
  if ("response" in a) return a.response;
  try {
    return NextResponse.json(await nahledSmazaniUctu(a.user.id), { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "GET /api/ucet/smazat");
  }
}

async function hesloSedi(userId: string, heslo: string): Promise<boolean> {
  const ctx = await auth.$context;
  if (heslo.length > ctx.password.config.maxPasswordLength) return false;
  const r = await pool.query<{ password: string | null }>(
    `SELECT password FROM account WHERE user_id = $1 AND provider_id = 'credential' LIMIT 1`,
    [userId]
  );
  const hash = r.rows[0]?.password;
  if (!hash) return false;
  return ctx.password.verify({ hash, password: heslo });
}

export async function POST(request: NextRequest) {
  const a = await requireApiUser();
  if ("response" in a) return a.response;
  const body = await jsonBody(request);
  const heslo = typeof body.heslo === "string" ? body.heslo : "";
  if (!heslo) return apiError(400, "heslo", "Zadejte své heslo.");
  if (!povolit(`smazani:${a.user.id}`, LIMITY.smazaniUctu)) {
    return apiError(429, "limit", "Příliš mnoho pokusů. Zkuste to prosím za 15 minut.");
  }
  try {
    if (!(await hesloSedi(a.user.id, heslo))) return apiError(403, "spatne_heslo", "Heslo nesedí.");
    const stats = await deleteAccountWithRecipes(a.user.id, { vlastni: true });
    console.info(`[ucet] účet smazán uživatelem: recepty smazané ${stats.smazanoReceptu}, ponechané skupině ${stats.ponechanoSkupine}`);
    const res = NextResponse.json({ ok: true, ...stats }, { headers: NO_STORE });
    // Relace jsou v DB smazané (kaskáda), cookie prohlížeče ještě uklidíme.
    for (const c of request.cookies.getAll()) {
      if (!c.name.includes("better-auth")) continue;
      res.cookies.set(c.name, "", { maxAge: 0, path: "/", httpOnly: true, sameSite: "lax", secure: c.name.startsWith("__Secure-") });
    }
    return res;
  } catch (err) {
    return skupinaErrorResponse(err, "POST /api/ucet/smazat");
  }
}
