/** Klíč počítadel přihlášení: jméno i e-mail téhož účtu vedou na jeden účet, neznámý údaj zůstane sám za sebe. */
import { identifikatorPrihlaseni } from "@/lib/prihlaseni-limit";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";

export async function klicPrihlaseni(path: string, body: unknown): Promise<string | null> {
  const identifikator = identifikatorPrihlaseni(path, body);
  if (!identifikator) return null;
  // Delší než platná adresa nemůže patřit žádnému účtu, do databáze se neposílá.
  if (identifikator.length <= 254) {
    const sloupec = path === "/sign-in/email" ? user.email : user.username;
    const [u] = await db.select({ id: user.id }).from(user).where(eq(sloupec, identifikator)).limit(1);
    if (u) return `u:${u.id}`;
  }
  return `n:${identifikator}`;
}
