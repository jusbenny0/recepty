/** Vynucená změna hesla: nové heslo, konec ostatních relací i důvěry zařízení, vše najednou. */
import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { account, session, user } from "@/db/schema";
import { zrusDuveruAVyzvy } from "@/lib/dvoufazove";

export async function ulozPocatecniHeslo(userId: string, sessionId: string, hash: string): Promise<void> {
  const now = new Date();
  await db.transaction(async (tx) => {
    const updated = await tx
      .update(account)
      .set({ password: hash, updatedAt: now })
      .where(and(eq(account.userId, userId), eq(account.providerId, "credential")))
      .returning({ id: account.id });
    if (updated.length === 0) throw new Error("Credential účet nenalezen.");
    await tx.update(user).set({ mustChangePassword: false, updatedAt: now }).where(eq(user.id, userId));
    await tx.delete(session).where(and(eq(session.userId, userId), ne(session.id, sessionId)));
    await zrusDuveruAVyzvy(userId, tx);
  });
}
