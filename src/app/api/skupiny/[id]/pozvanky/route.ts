/**
 * D5 (docs/PRODUKCE.md kap. 4 a 5.2), jen vlastník a správce skupiny:
 * GET  /api/skupiny/[id]/pozvanky                           aktivní pozvánky (bez odkazu: v DB je jen otisk tokenu)
 * POST /api/skupiny/[id]/pozvanky { email?, role?, maxUses? } nová pozvánka; vrátí odkaz (jen teď), s e-mailem ho i pošle
 *      (src/lib/email.ts: bez RESEND_API_KEY jen do logu, proto se odkaz vrací vždy).
 * Limity: 20 pozvánek / den / účet, z toho 10 s e-mailem (src/lib/limit.ts). E-mailovou pozvánku nejde vytvořit,
 * když se e-maily neposílají (produkce bez klíče): nikdo by ji nepřijal, účty nemají ověřený skutečný e-mail.
 */
import { pool } from "@/db";
import { NextResponse } from "next/server";
import { NO_STORE, apiError, jsonBody, parseId, requireApiUser, skupinaErrorResponse } from "@/lib/appka-api";
import { createInvite, getGroupForMember, listActiveInvites, parseInviteInput, POZVANKA_PLATNOST_DNI } from "@/lib/skupiny";
import { LIMITY, povolit, zbyva } from "@/lib/limit";
import { emailyZapnute, posliEmail } from "@/lib/email";
import { pozvanka } from "@/lib/email-sablony";
import { resolveAuthBaseUrl } from "@/lib/auth-origins";

type Ctx = { params: Promise<{ id: string }> };
const badId = () => apiError(404, "not_found", "Skupina nebyla nalezena.");

export async function GET(_request: Request, { params }: Ctx) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = parseId((await params).id);
  if (id === null) return badId();
  try {
    const g = await getGroupForMember(id, auth.user.id);
    if (g.mojeRole === "member") return apiError(403, "forbidden", "Pozvánky vidí jen vlastník a správce skupiny.");
    return NextResponse.json({ pozvanky: await listActiveInvites(id) }, { headers: NO_STORE });
  } catch (err) {
    return skupinaErrorResponse(err, "GET /api/skupiny/[id]/pozvanky");
  }
}

export async function POST(request: Request, { params }: Ctx) {
  const auth = await requireApiUser();
  if ("response" in auth) return auth.response;
  const id = parseId((await params).id);
  if (id === null) return badId();
  try {
    const body = await jsonBody(request);
    const parsed = parseInviteInput(body); // chyby vstupu dřív než limity
    if (parsed.email && !emailyZapnute()) {
      return apiError(400, "emaily_vypnute", "Posílání e-mailů zatím není zapnuté. Vytvořte odkaz a pošlete ho sami.");
    }
    const kU = `pozvanka:${auth.user.id}`;
    const kE = `pozvanka-email:${auth.user.id}`;
    if (!zbyva(kU, LIMITY.pozvanka) || (parsed.email && !zbyva(kE, LIMITY.pozvankaEmailem))) {
      return apiError(429, "limit", "Dnes jste vytvořili hodně pozvánek. Zkuste to prosím zítra.");
    }
    // členství a role ověří createInvite (nečlen 404, člen 403)
    const inv = await createInvite(id, auth.user.id, body);
    povolit(kU, LIMITY.pozvanka);
    if (inv.email) povolit(kE, LIMITY.pozvankaEmailem);
    const odkaz = `${resolveAuthBaseUrl()}/pozvanka/${inv.token}`;
    let email: string | null = null;
    // Pozvánka funguje také přes odkaz. Odesílateli nesdělujeme preference příjemce.
    if (inv.email && !(await pool.query(`SELECT 1 FROM user_settings s JOIN "user" u ON u.id = s.user_id
      WHERE lower(u.email) = $1 AND u.email_verified AND NOT s.invite_emails`, [inv.email])).rowCount) {
      const kdo = auth.user.displayUsername || auth.user.username || "Člen Receptáře";
      email = await posliEmail(pozvanka(inv.email, odkaz, { kdo, skupina: inv.skupina, platnostDni: POZVANKA_PLATNOST_DNI }), {
        userId: auth.user.id,
      });
    }
    return NextResponse.json(
      { id: inv.id, odkaz, email: inv.email, role: inv.role, maxUses: inv.maxUses, expiresAt: inv.expiresAt, emailVysledek: email },
      { status: 201, headers: NO_STORE }
    );
  } catch (err) {
    return skupinaErrorResponse(err, "POST /api/skupiny/[id]/pozvanky");
  }
}
