import { and, eq, like, or } from "drizzle-orm";
import { db } from "@/db";
import { twoFactor, user, verification } from "@/db/schema";
import { apiError, badRequest, jsonBody, NO_STORE, requireApiUser } from "@/lib/appka-api";
import { posliEmail } from "@/lib/email";
import { dvoufazove } from "@/lib/email-sablony";

/** Pomoc při ztrátě telefonu i záložních kódů. Vlastní nastavení patří do Účtu a vyžaduje heslo. */
export async function POST(request: Request) {
  const a = await requireApiUser();
  if ("response" in a) return a.response;
  if (!a.user.isAdmin) return apiError(403, "spravce", "Tuto změnu může provést jen správce.");
  const { userId, potvrzeno } = await jsonBody(request);
  if (typeof userId !== "string" || !userId || userId === a.user.id || potvrzeno !== true) return badRequest();

  const ucet = await db.transaction(async (tx) => {
    const [cil] = await tx.update(user)
      .set({ twoFactorEnabled: false, updatedAt: new Date() })
      .where(and(eq(user.id, userId), eq(user.twoFactorEnabled, true)))
      .returning({ id: user.id, email: user.email });
    if (!cil) return null;
    await tx.delete(twoFactor).where(eq(twoFactor.userId, cil.id));
    await tx.delete(verification).where(and(
      eq(verification.value, cil.id),
      or(like(verification.identifier, "trust-device-%"), like(verification.identifier, "2fa-%")),
    ));
    return cil;
  });
  if (!ucet) return apiError(409, "vypnuto", "Účet nemá zapnuté dvoufázové přihlášení.");
  console.info(`[ucet] Správce ${a.user.id} vypnul dvoufázové přihlášení účtu ${ucet.id}.`);
  await posliEmail(dvoufazove(ucet.email, "spravce"), { userId: ucet.id });
  return Response.json({ ok: true }, { headers: NO_STORE });
}
