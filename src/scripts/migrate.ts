import { pool } from "../db";
import { migrateAppka } from "./migrate-appka";

async function runMigration() {
  const client = await pool.connect();
  try {
    console.log("[MIGRATE] Running DB migration...");
    await client.query("BEGIN");

    // 1. Create user table
    await client.query(`
      CREATE TABLE IF NOT EXISTS "user" (
        id text PRIMARY KEY,
        name text NOT NULL,
        email text NOT NULL UNIQUE,
        email_verified boolean NOT NULL DEFAULT false,
        image text,
        username text UNIQUE,
        display_username text,
        is_admin boolean NOT NULL DEFAULT false,
        must_change_password boolean NOT NULL DEFAULT false,
        created_at timestamp NOT NULL DEFAULT NOW(),
        updated_at timestamp NOT NULL DEFAULT NOW()
      );
    `);

    // 2. Create session table
    await client.query(`
      CREATE TABLE IF NOT EXISTS session (
        id text PRIMARY KEY,
        expires_at timestamp NOT NULL,
        token text NOT NULL UNIQUE,
        created_at timestamp NOT NULL DEFAULT NOW(),
        updated_at timestamp NOT NULL DEFAULT NOW(),
        ip_address text,
        user_agent text,
        user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE
      );
    `);

    // 3. Create account table
    await client.query(`
      CREATE TABLE IF NOT EXISTS account (
        id text PRIMARY KEY,
        account_id text NOT NULL,
        provider_id text NOT NULL,
        user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        access_token text,
        refresh_token text,
        id_token text,
        access_token_expires_at timestamp,
        refresh_token_expires_at timestamp,
        scope text,
        password text,
        created_at timestamp NOT NULL DEFAULT NOW(),
        updated_at timestamp NOT NULL DEFAULT NOW()
      );
    `);

    // 4. Create verification table
    await client.query(`
      CREATE TABLE IF NOT EXISTS verification (
        id text PRIMARY KEY,
        identifier text NOT NULL,
        value text NOT NULL,
        expires_at timestamp NOT NULL,
        created_at timestamp DEFAULT NOW(),
        updated_at timestamp DEFAULT NOW()
      );
    `);

    // 5. Update recipes table
    await client.query(`
      ALTER TABLE recipes 
      ADD COLUMN IF NOT EXISTS user_id text REFERENCES "user"(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'private';
    `);

    await client.query(`
      DO $$ 
      BEGIN 
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recipes_visibility_check') THEN 
          ALTER TABLE recipes ADD CONSTRAINT recipes_visibility_check CHECK (visibility IN ('private', 'public')); 
        END IF; 
      END $$;
    `);

    // 6. Create user_favorites table
    await client.query(`
      CREATE TABLE IF NOT EXISTS user_favorites (
        id serial PRIMARY KEY,
        user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        recipe_id integer NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
        created_at timestamp with time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT user_favorites_user_recipe_unique UNIQUE (user_id, recipe_id)
      );
    `);

    // 7. Add performance indices
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_recipes_user_id ON recipes(user_id);
      CREATE INDEX IF NOT EXISTS idx_recipes_visibility ON recipes(visibility);
      CREATE INDEX IF NOT EXISTS idx_sticky_notes_recipe_id ON sticky_notes(recipe_id);
      CREATE INDEX IF NOT EXISTS idx_session_user_id ON session(user_id);
    `);

    // 8. Migrate existing favorites data: copy is_favorite=true to user_favorites for recipe owners
    await client.query(`
      INSERT INTO user_favorites (user_id, recipe_id)
      SELECT user_id, id FROM recipes
      WHERE is_favorite = true AND user_id IS NOT NULL
      ON CONFLICT (user_id, recipe_id) DO NOTHING;
    `);

    // 9. Mobilní appka: recipe_decisions, recipes.prep_minutes/photo_placeholder, recipe_shares
    await migrateAppka(client);

    await client.query("COMMIT");
    console.log("[MIGRATE] DB migration completed successfully!");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("[MIGRATE] Error running migration:", err);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration().catch((err) => {
  console.error(err);
  process.exit(1);
});
