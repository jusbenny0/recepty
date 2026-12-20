/**
 * Aditivní migrace pro mobilní appku (plán kap. 5.2, 5.6, 5.8):
 * - tabulka recipe_decisions (log rozhodnutí cook / skip / like / nope),
 * - sloupce recipes.prep_minutes a recipes.photo_placeholder,
 * - tabulka recipe_shares (sdílecí odkazy),
 * - tabulka recipe_editors a sloupce recipes.copied_from* (editoři a kopie receptů).
 * - sloupec "user".password_reset_requested_at (žádost „Zapomněla jste heslo?“).
 * - sloupec recipes.deleted_at a částečný index (Koš: odstraněné recepty, 30 dní na obnovení).
 * - sloupec recipes.photo_source (zdroj fotky doplněné skriptem scripts/fotky-z-webu.ts).
 *
 * Idempotentní, nic nemaže, stávající řádky nemění. Na produkci se spouští
 * jen tenhle skript (`npm run db:migrate:appka`), ne celý migrate.ts.
 *
 * `migrateAppka(client)` transakci neotevírá: volá ji migrate.ts uvnitř své
 * transakce (krok 9); samostatné spuštění si transakci otevře samo.
 */
import type { PoolClient } from "pg";

export async function migrateAppka(client: PoolClient): Promise<void> {
  // recipe_decisions
  await client.query(`
    CREATE TABLE IF NOT EXISTS recipe_decisions (
      id serial PRIMARY KEY,
      user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      recipe_id integer NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
      decision text NOT NULL,
      created_at timestamp with time zone NOT NULL DEFAULT NOW(),
      CONSTRAINT recipe_decisions_decision_check CHECK (decision IN ('cook', 'skip', 'like', 'nope'))
    );
  `);
  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_recipe_decisions_user_recipe_created
      ON recipe_decisions (user_id, recipe_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_recipe_decisions_recipe_created
      ON recipe_decisions (recipe_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_recipe_decisions_cook_created
      ON recipe_decisions (created_at DESC) WHERE decision = 'cook';
  `);

  // recipes: dva nové sloupce
  await client.query(`
    ALTER TABLE recipes
      ADD COLUMN IF NOT EXISTS prep_minutes integer,
      ADD COLUMN IF NOT EXISTS photo_placeholder boolean NOT NULL DEFAULT false;
  `);
  // zdroj fotky z webu (scripts/fotky-z-webu.ts); NULL = vlastní nebo zástupná fotka
  await client.query(`ALTER TABLE recipes ADD COLUMN IF NOT EXISTS photo_source text;`);
  await client.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recipes_prep_minutes_check') THEN
        ALTER TABLE recipes ADD CONSTRAINT recipes_prep_minutes_check
          CHECK (prep_minutes IS NULL OR (prep_minutes BETWEEN 1 AND 1440));
      END IF;
    END $$;
  `);

  // recipe_shares
  await client.query(`
    CREATE TABLE IF NOT EXISTS recipe_shares (
      id serial PRIMARY KEY,
      recipe_id integer NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
      token text NOT NULL UNIQUE,
      created_by text REFERENCES "user"(id) ON DELETE SET NULL,
      created_at timestamp with time zone NOT NULL DEFAULT NOW(),
      revoked_at timestamp with time zone
    );
  `);
  await client.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_recipe_shares_active
      ON recipe_shares (recipe_id) WHERE revoked_at IS NULL;
  `);

  // recipe_editors: další účty, které smějí recept upravovat
  await client.query(`
    CREATE TABLE IF NOT EXISTS recipe_editors (
      id serial PRIMARY KEY,
      recipe_id integer NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
      user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      added_by text REFERENCES "user"(id) ON DELETE SET NULL,
      created_at timestamp with time zone NOT NULL DEFAULT NOW()
    );
  `);
  await client.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS recipe_editors_recipe_user_unique
      ON recipe_editors (recipe_id, user_id);
    CREATE INDEX IF NOT EXISTS idx_recipe_editors_user_id
      ON recipe_editors (user_id);
  `);

  // recipes: kopie receptu (odkaz na originál + snímek jeho názvu a autora)
  await client.query(`
    ALTER TABLE recipes
      ADD COLUMN IF NOT EXISTS copied_from integer,
      ADD COLUMN IF NOT EXISTS copied_from_title text,
      ADD COLUMN IF NOT EXISTS copied_from_owner text;
  `);
  await client.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recipes_copied_from_recipes_id_fk') THEN
        ALTER TABLE recipes ADD CONSTRAINT recipes_copied_from_recipes_id_fk
          FOREIGN KEY (copied_from) REFERENCES recipes(id) ON DELETE SET NULL;
      END IF;
    END $$;
  `);

  // "user": čas žádosti o nové heslo (zapomenuté heslo, správce nastaví dočasné)
  await client.query(`
    ALTER TABLE "user"
      ADD COLUMN IF NOT EXISTS password_reset_requested_at timestamp;
  `);

  // recipes: Koš (odstraněný recept má deleted_at, po 30 dnech se smaže natrvalo)
  await client.query(`
    ALTER TABLE recipes
      ADD COLUMN IF NOT EXISTS deleted_at timestamp with time zone;
  `);
  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_recipes_deleted_at
      ON recipes (deleted_at) WHERE deleted_at IS NOT NULL;
  `);
}

async function runStandalone() {
  const { pool } = await import("../db");
  const client = await pool.connect();
  try {
    console.log("[MIGRATE-APPKA] Migrace pro mobilní appku…");
    await client.query("BEGIN");
    await migrateAppka(client);
    await client.query("COMMIT");
    console.log("[MIGRATE-APPKA] Hotovo.");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("[MIGRATE-APPKA] Chyba, nic se nezměnilo:", err);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

// Spustit jen při přímém volání (`node --import tsx src/scripts/migrate-appka.ts`), ne při importu z migrate.ts.
if (/migrate-appka\.(ts|js|mjs)$/.test(process.argv[1] ?? "")) {
  runStandalone().catch(() => {
    process.exit(1);
  });
}
