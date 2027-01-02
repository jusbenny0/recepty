import { headers } from "next/headers";
import { apiError, badRequest, jsonBody, NO_STORE, requireApiUser, serverError } from "@/lib/appka-api";
import { auth } from "@/lib/auth";
import { MIN_DELKA_HESLA } from "@/lib/heslo";
import { LIMITY, povolit } from "@/lib/limit";
import { maUcetHeslo } from "@/lib/overit-heslo";

export async function POST(request: Request) {
  const userAuth = await requireApiUser();
  if ("response" in userAuth) return userAuth.response;
  const userId = userAuth.user.id;
  if (!povolit(`nastavitHeslo:${userId}`, LIMITY.smazaniUctu)) {
    return apiError(429, "limit", "Příliš mnoho pokusů. Zkuste to prosím později.");
  }
  const body = await jsonBody(request);
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
  if (newPassword.length < MIN_DELKA_HESLA) {
    return badRequest(`Heslo musí mít alespoň ${MIN_DELKA_HESLA} znaků.`);
  }
  if (newPassword.length > 128) {
    return badRequest("Heslo je příliš dlouhé.");
  }
  try {
    if (await maUcetHeslo(userId)) {
      return badRequest("Heslo už máte nastavené. Použijte změnu hesla.");
    }
    await auth.api.setPassword({
      body: { newPassword },
      headers: await headers(),
    });
    return Response.json({ ok: true }, { headers: NO_STORE });
  } catch (err) {
    console.error("POST /api/nastaveni/heslo error:", err);
    return serverError();
  }
}
