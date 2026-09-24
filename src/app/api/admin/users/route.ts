import { NextResponse } from "next/server";
import { getSessionAccess } from "@/lib/auth-access";
import { db } from "@/db";
import { user as userTable } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function GET() {
  try {
    const { session } = await getSessionAccess();

    if (!session?.user) {
      return NextResponse.json({ error: "Vyžadováno přihlášení" }, { status: 401 });
    }

    const [dbUser] = await db
      .select({ id: userTable.id, isAdmin: userTable.isAdmin })
      .from(userTable)
      .where(eq(userTable.id, session.user.id))
      .limit(1);

    if (!dbUser?.isAdmin) {
      return NextResponse.json({ error: "Admin privileges required" }, { status: 403 });
    }

    const users = await db
      .select({
        id: userTable.id,
        username: userTable.username,
        isAdmin: userTable.isAdmin,
        mustChangePassword: userTable.mustChangePassword,
        createdAt: userTable.createdAt,
      })
      .from(userTable);

    return NextResponse.json(users);
  } catch (err) {
    console.error("GET /api/admin/users error:", err);
    return NextResponse.json(
      { error: "Chyba při načítání uživatelů" },
      { status: 500 }
    );
  }
}
