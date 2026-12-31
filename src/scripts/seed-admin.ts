import { randomUUID, randomBytes } from "crypto";
import { hashPassword } from "@better-auth/utils/password";
import { eq, isNull } from "drizzle-orm";
import { db, pool } from "../db";
import * as schema from "../db/schema";

async function seedAdmin() {
  const username = (process.env.ADMIN_USERNAME || "admin").trim().toLowerCase();
  const rawPassword = process.env.ADMIN_INITIAL_PASSWORD?.trim() || randomBytes(6).toString("hex");

  console.log(`[SEED] Checking admin user '${username}'...`);

  const [existingUser] = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.username, username))
    .limit(1);

  let adminId: string;

  if (existingUser) {
    adminId = existingUser.id;
    console.log(`[SEED] Admin user '${username}' already exists (id: ${adminId}).`);
    if (process.env.ADMIN_INITIAL_PASSWORD) {
      const passwordHash = await hashPassword(process.env.ADMIN_INITIAL_PASSWORD.trim());
      await db
        .update(schema.account)
        .set({ password: passwordHash, updatedAt: new Date() })
        .where(eq(schema.account.userId, adminId));
      console.log(`[SEED] Admin password updated from ADMIN_INITIAL_PASSWORD.`);
    }
  } else {
    adminId = randomUUID();
    const accountId = randomUUID();
    const now = new Date();
    const passwordHash = await hashPassword(rawPassword);

    await db.insert(schema.user).values({
      id: adminId,
      name: username,
      email: `${username}@recepty.local`,
      emailVerified: true,
      username,
      displayUsername: username,
      isAdmin: true,
      mustChangePassword: false,
      createdAt: now,
      updatedAt: now,
    });

    await db.insert(schema.account).values({
      id: accountId,
      accountId: adminId,
      providerId: "credential",
      userId: adminId,
      password: passwordHash,
      createdAt: now,
      updatedAt: now,
    });

    console.log("==================================================");
    console.log(`[SEED] Admin user created successfully!`);
    console.log(`[SEED] Username: ${username}`);
    if (!process.env.ADMIN_INITIAL_PASSWORD?.trim() && process.stdout.isTTY) console.log(`[SEED] Password: ${rawPassword}`);
    console.log("==================================================");
  }

  // Assign existing recipes to admin and mark them public
  const updatedRecipes = await db
    .update(schema.recipes)
    .set({
      user_id: adminId,
      visibility: "public",
    })
    .where(isNull(schema.recipes.user_id))
    .returning({ id: schema.recipes.id });

  console.log(`[SEED] Assigned ${updatedRecipes.length} unassigned recipe(s) to admin as public.`);

  await pool.end();
}

seedAdmin().catch((err) => {
  console.error("[SEED] Error:", err);
  process.exit(1);
});
