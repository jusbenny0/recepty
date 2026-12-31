import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { db, pool } from "@/db";
import { user as userTable } from "@/db/schema";
import { eq } from "drizzle-orm";

export type AuthSession = typeof auth.$Infer.Session;

/**
 * Retrieves the current Better Auth session from incoming request headers.
 */
export async function getSessionAccess(): Promise<{
  session: AuthSession | null;
  reason: "unauthenticated" | null;
}> {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user) {
      return {
        session: null,
        reason: "unauthenticated",
      };
    }

    // Better Auth obnovuje updated_at jen jednou denně. Aktivita nemění platnost přihlášení.
    await pool.query(`UPDATE session SET last_active_at = now()
      WHERE id = $1 AND user_id = $2 AND (last_active_at IS NULL OR last_active_at < now() - interval '5 minutes')`,
      [session.session.id, session.user.id]).catch(() => undefined);

    return {
      session,
      reason: null,
    };
  } catch (err) {
    console.error("[auth-access] Error getting session:", err);
    return {
      session: null,
      reason: "unauthenticated",
    };
  }
}

export interface AuthorizedSessionOptions {
  allowMustChangePassword?: boolean;
}

/**
 * Ensures caller has an active session and checks database flags.
 */
export async function requireAuthorizedSession(options?: AuthorizedSessionOptions) {
  const { session } = await getSessionAccess();

  if (!session?.user) {
    throw new Error("Unauthorized");
  }

  const [dbUser] = await db
    .select({
      id: userTable.id,
      name: userTable.name,
      username: userTable.username,
      displayUsername: userTable.displayUsername,
      email: userTable.email,
      isAdmin: userTable.isAdmin,
      mustChangePassword: userTable.mustChangePassword,
    })
    .from(userTable)
    .where(eq(userTable.id, session.user.id))
    .limit(1);

  if (!dbUser) {
    throw new Error("Unauthorized");
  }

  if (!options?.allowMustChangePassword && dbUser.mustChangePassword) {
    throw new Error("Nejprve si musíte nastavit heslo.");
  }

  return { session, user: dbUser };
}

/**
 * Ensures caller has an authorized session AND active admin privileges in the database.
 */
export async function requireAdmin() {
  const { session, user } = await requireAuthorizedSession();

  if (!user.isAdmin) {
    throw new Error("Admin privileges required");
  }

  return { session, user };
}
