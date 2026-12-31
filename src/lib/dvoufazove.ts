import { and, eq, like, or } from "drizzle-orm";
import { db } from "@/db";
import { verification } from "@/db/schema";

/** Zruší důvěru zařízení a nedokončená přihlášení pouze daného účtu. */
export async function zrusDuveruAVyzvy(userId: string, tx: Pick<typeof db, "delete"> = db) {
  await tx.delete(verification).where(and(
    eq(verification.value, userId),
    or(like(verification.identifier, "trust-device-%"), like(verification.identifier, "2fa-%")),
  ));
}
