"use server";

import { MIN_DELKA_HESLA } from "@/lib/heslo";
import { db } from "@/db";
import { zrusDuveruAVyzvy } from "@/lib/dvoufazove";
import { user as userTable, account as accountTable, session as sessionTable } from "@/db/schema";
import { eq, and, sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import { hashPassword } from "@better-auth/utils/password";
import { requireAdmin, requireAuthorizedSession } from "@/lib/auth-access";
import { applyTemporaryPassword, countPasswordResetRequests } from "@/lib/password-reset";
import { addToFamilySql } from "@/lib/rodina";
import { deleteAccountWithRecipes } from "@/lib/ucet-smazani";

function handleUniqueConstraintError(err: unknown): never {
  const errorObj = err as {
    code?: string;
    constraint?: string;
    detail?: string;
    message?: string;
    cause?: { code?: string; constraint?: string; detail?: string; message?: string };
  };

  const code = errorObj?.code ?? errorObj?.cause?.code ?? "";
  const detail = (errorObj?.detail ?? errorObj?.cause?.detail ?? "").toLowerCase();
  const message = (errorObj?.message ?? errorObj?.cause?.message ?? "").toLowerCase();

  const isUniqueViolation =
    code === "23505" ||
    message.includes("23505") ||
    message.includes("unique constraint") ||
    message.includes("duplicate key");

  if (isUniqueViolation) {
    if (detail.includes("username") || message.includes("username")) {
      throw new Error("Uživatel s tímto uživatelským jménem už existuje.");
    }
    throw new Error("Uživatel se zadanými údaji již existuje.");
  }

  if (err instanceof Error && !code) {
    throw err;
  }

  console.error("Chyba při operaci v databázi:", errorObj?.code || "unknown", err);
  throw new Error("Operaci se nepodařilo dokončit. Zkuste to prosím znovu.");
}

/**
 * List all users (admin only).
 */
export async function getUsers() {
  await requireAdmin();

  return await db
    .select({
      id: userTable.id,
      name: userTable.name,
      username: userTable.username,
      displayUsername: userTable.displayUsername,
      isAdmin: userTable.isAdmin,
      twoFactorEnabled: userTable.twoFactorEnabled,
      mustChangePassword: userTable.mustChangePassword,
      passwordResetRequestedAt: userTable.passwordResetRequestedAt,
      createdAt: userTable.createdAt,
      updatedAt: userTable.updatedAt,
      // Sloupce v poddotazu ručně s tabulkou: drizzle je v dotazu nad jednou tabulkou píše bez ní
      // a "id" by se pak vázalo na session.id → poslední přihlášení vždy „nikdy“. mapWith: čas v UTC jako
      // u sloupce created_at, holý řetězec by prohlížeč četl jako místní čas (o hodinu méně).
      lastLoginAt: sql<Date | null>`(SELECT max(s.created_at) FROM ${sessionTable} s WHERE s.user_id = "user".id)`.mapWith(sessionTable.createdAt),
    })
    .from(userTable)
    .orderBy(userTable.createdAt);
}

/**
 * Počet otevřených žádostí o nové heslo (admin only); pro značku u odkazu Správa v hlavičce.
 */
export async function getPasswordResetRequestCount() {
  await requireAdmin();
  return await countPasswordResetRequests();
}

/**
 * Create a new user with a username and a temporary password (admin only).
 * The user must set a new password on first login (mustChangePassword = true).
 */
export async function createUser(input: {
  username: string;
  password: string;
  isAdmin?: boolean;
}) {
  await requireAdmin();

  const rawUsername = input.username?.trim() ?? "";
  const username = rawUsername.toLowerCase();

  if (!rawUsername || !input.password) {
    throw new Error("Uživatelské jméno a heslo jsou povinné.");
  }
  if (rawUsername.length < 2 || rawUsername.length > 100) {
    throw new Error("Uživatelské jméno musí mít 2 až 100 znaků.");
  }
  if (!/^[\p{L}\p{N}_.\s-]+$/u.test(rawUsername)) {
    throw new Error("Uživatelské jméno smí obsahovat jen písmena, čísla, mezery, tečky a pomlčky.");
  }
  if (input.password.length < MIN_DELKA_HESLA) {
    throw new Error(`Heslo musí mít alespoň ${MIN_DELKA_HESLA} znaků.`);
  }

  const existing = await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(eq(userTable.username, username));

  if (existing.length > 0) {
    throw new Error("Uživatel s tímto uživatelským jménem už existuje.");
  }

  const userId = randomUUID();
  const accountId = randomUUID();
  const now = new Date();
  const hash = await hashPassword(input.password);
  const email = `${username}@recepty.local`;

  try {
    await db.transaction(async (tx) => {
      await tx.insert(userTable).values({
        id: userId,
        name: rawUsername,
        username,
        displayUsername: rawUsername,
        email,
        emailVerified: true,
        mustChangePassword: true,
        isAdmin: Boolean(input.isAdmin),
        createdAt: now,
        updatedAt: now,
      });

      await tx.insert(accountTable).values({
        id: accountId,
        accountId: userId,
        providerId: "credential",
        userId,
        password: hash,
        createdAt: now,
        updatedAt: now,
      });

      // D1: účet založený adminem patří do Rodiny (dnes vidí všechny „veřejné“ recepty, po D2 je uvidí jen člen).
      // Bez Rodiny (čerstvá DB) nic. Správce aplikace dostane roli admin, ostatní member.
      await tx.execute(addToFamilySql(userId, input.isAdmin ? "admin" : "member"));
    });
  } catch (err) {
    handleUniqueConstraintError(err);
  }

  return { success: true };
}

/**
 * Admin reset of user's password to a new temporary one (re-triggers first-login flow).
 */
export async function resetUserPassword(userId: string, tempPassword: string) {
  await requireAdmin();

  const [targetUser] = await db
    .select({
      id: userTable.id,
      username: userTable.username,
      name: userTable.name,
    })
    .from(userTable)
    .where(eq(userTable.id, userId));

  if (!targetUser) {
    throw new Error("Uživatel nenalezen.");
  }

  if (tempPassword.length < MIN_DELKA_HESLA) {
    throw new Error(`Dočasné heslo musí mít alespoň ${MIN_DELKA_HESLA} znaků.`);
  }

  const hash = await hashPassword(tempPassword);
  // heslo + mustChangePassword + smazání relací + vynulování žádosti o nové heslo
  await applyTemporaryPassword(userId, hash);

  return { success: true };
}

/**
 * Delete another user (admin only, never self).
 */
export async function deleteUser(userId: string) {
  const { session } = await requireAdmin();

  if (session.user.id === userId) {
    throw new Error("Nemůžete smazat svůj vlastní účet.");
  }

  const [target] = await db
    .select({ id: userTable.id, isAdmin: userTable.isAdmin })
    .from(userTable)
    .where(eq(userTable.id, userId))
    .limit(1);

  if (!target) {
    throw new Error("Uživatel nenalezen.");
  }

  if (target.isAdmin) {
    const [adminCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(userTable)
      .where(eq(userTable.isAdmin, true));

    if ((adminCount?.count ?? 0) <= 1) {
      throw new Error("Posledního administrátora nelze smazat.");
    }
  }

  // D2 (O2): skupinové recepty zůstanou skupině bez autora, soukromé se smažou i s fotkami; žádný převod na admina.
  await deleteAccountWithRecipes(userId);

  return { success: true };
}

/**
 * Change own password (strictly gated to signed-in user during mustChangePassword flow).
 */
export async function setUserPassword(newPassword: string, confirmPassword: string) {
  const { session, user: currentUser } = await requireAuthorizedSession({
    allowMustChangePassword: true,
  });

  if (!currentUser.mustChangePassword) {
    throw new Error("Nastavení počátečního hesla není vyžadováno.");
  }

  if (!newPassword || newPassword.length < MIN_DELKA_HESLA) {
    throw new Error(`Nové heslo musí mít alespoň ${MIN_DELKA_HESLA} znaků.`);
  }

  if (newPassword !== confirmPassword) {
    throw new Error("Hesla se neshodují.");
  }

  const hash = await hashPassword(newPassword);
  const now = new Date();

  await db.transaction(async (tx) => {
    const updated = await tx
      .update(accountTable)
      .set({ password: hash, updatedAt: now })
      .where(and(eq(accountTable.userId, session.user.id), eq(accountTable.providerId, "credential")))
      .returning({ id: accountTable.id });

    if (updated.length === 0) {
      throw new Error("Credential účet nenalezen.");
    }

    await tx
      .update(userTable)
      .set({
        mustChangePassword: false,
        updatedAt: now,
      })
      .where(eq(userTable.id, session.user.id));
    await zrusDuveruAVyzvy(session.user.id, tx);
  });

  return { success: true };
}
