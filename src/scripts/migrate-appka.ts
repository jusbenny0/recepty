/**
 * Aditivní migrace pro mobilní appku (plán kap. 5.2, 5.6, 5.8):
 * - tabulka recipe_decisions (log rozhodnutí cook / skip / like / nope),
 * - sloupce recipes.prep_minutes a recipes.photo_placeholder,
 * - tabulka recipe_shares (sdílecí odkazy),
 * - tabulka recipe_editors a sloupce recipes.copied_from* (editoři a kopie receptů).
 * - sloupec "user".password_reset_requested_at (žádost „Zapomněla jste heslo?“).
 * - sloupec recipes.deleted_at a částečný index (Koš: odstraněné recepty, 30 dní na obnovení).
 * - sloupce recipes.photo_source a photo_credit (zdroj a autor/licence fotky doplněné skriptem scripts/fotky-z-webu.ts).
 * - D1 (docs/PRODUKCE.md kap. 2.2, 2.4): tabulky groups, group_members, group_invites, uploads, app_migrations,
 *   sloupec recipes.group_id; datový krok „Rodina“ (jednorázový, hlídá ho app_migrations) a doplnění uploads.
 *   Sloupec visibility ani CHECK recipes_visibility_check se v D1 nemění (převod public → group je D2).
 * - D2 (docs/PRODUKCE.md kap. 2.4, 10): CHECK recipes_visibility_check rozšířený o 'group' (public zůstává kvůli
 *   návratu na starší build), převod public → group (se skupinou) / private (bez skupiny), záznam 'd2-viditelnost-skupina'.
 * - D5 (docs/PRODUKCE.md kap. 4): sloupec "user".last_group_id (výchozí skupina nového receptu).
 * - D6 (docs/PRODUKCE.md kap. 6): sloupce recipes.author_name (snímek autora po smazání účtu, O2) a "user".terms_accepted_at.
 * - sloupec recipes.step_ingredients (ruční přiřazení surovin ke krokům postupu).
 *
 * Idempotentní, sjednocuje zápis štítků stejně jako API. Na produkci se spouští
 * jen tenhle skript (`npm run db:migrate:appka`), ne celý migrate.ts.
 *
 * `migrateAppka(client)` transakci neotevírá: volá ji migrate.ts uvnitř své
 * transakce (krok 9); samostatné spuštění si transakci otevře samo.
 */
import { tagKeys, tagLabel, validTag } from "../lib/tag-labels";
import fs from "fs/promises";
import path from "path";
import type { PoolClient } from "pg";

/** Jednorázový datový krok D1 (kroky 1–3 v PRODUKCE.md 2.4). */
export const MIGRACE_RODINA = "skupina-rodina";
/** D2: viditelnost 'group' (CHECK + převod public). Po zápisu se D1 kroky Rodiny už nespouštějí. */
export const MIGRACE_D2 = "d2-viditelnost-skupina";

export interface D2Stats {
  /** "hotovo" = zapsáno teď, "uz-bylo" = zapsané dřív, "ceka-na-d1" = Rodina (D1) ještě neproběhla
   *  (i prázdná DB bez účtů: čistá instalace pouští migrate.ts před seed-admin, D1 i D2 proběhnou při dalším běhu) */
  d2: "hotovo" | "uz-bylo" | "ceka-na-d1";
  /** CHECK recipes_visibility_check se teď rozšířil o 'group' */
  checkRozsiren: boolean;
  naSkupinu: number;
  naSoukrome: number;
}

export interface D1Stats {
  /** "hotovo" = jednorázový krok proběhl teď, "uz-bylo" = byl zapsaný dřív, "preskoceno" = prázdná DB bez účtů */
  rodina: "hotovo" | "uz-bylo" | "preskoceno";
  clenove: number;
  receptySkupinou: number;
  /** recepty doplněné opakovatelným krokem (člen Rodiny, group_id NULL) */
  doplnenoReceptu: number;
  uploadsNove: number;
  uploadsChybiSoubor: number;
  d2?: D2Stats;
  d5?: D5Stats;
  d6?: D6Stats;
}

export async function migrateAppka(
  client: PoolClient,
  opts: { uploadDir?: string; log?: (msg: string) => void } = {},
): Promise<D1Stats> {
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
  // ruční přiřazení surovin ke krokům (lib/vazby-kroku.ts); NULL = automatický odhad
  await client.query(`ALTER TABLE recipes ADD COLUMN IF NOT EXISTS step_ingredients jsonb`);
  // zdroj fotky z webu (scripts/fotky-z-webu.ts); NULL = vlastní nebo zástupná fotka
  await client.query(`
    ALTER TABLE recipes
      ADD COLUMN IF NOT EXISTS photo_source text,
      ADD COLUMN IF NOT EXISTS photo_credit text;
  `);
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

  // Better Auth: dobrovolné dvoufázové přihlášení. Klíč i záložní kódy šifruje plugin.
  await client.query(`
    ALTER TABLE "user" ADD COLUMN IF NOT EXISTS two_factor_enabled boolean NOT NULL DEFAULT false;
    CREATE TABLE IF NOT EXISTS two_factor (
      id text PRIMARY KEY,
      user_id text NOT NULL UNIQUE REFERENCES "user"(id) ON DELETE CASCADE,
      secret text NOT NULL,
      backup_codes text NOT NULL,
      verified boolean NOT NULL DEFAULT false,
      failed_verification_count integer NOT NULL DEFAULT 0,
      locked_until timestamptz
    );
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

  await migrateD1Schema(client);
  await migrateCollections(client);
  await migratePlatby(client);
  const stats = await migrateD1Data(client, opts);
  stats.d2 = await migrateD2(client, opts);
  stats.d5 = await migrateD5(client, opts);
  stats.d6 = await migrateD6(client, opts);
  await migrateSettings(client);
  return stats;
}

export async function migrateSettings(client: PoolClient): Promise<void> {
  const nova = !(await client.query(`SELECT to_regclass('user_settings') AS t`)).rows[0].t;
  await client.query(`
    ALTER TABLE session ADD COLUMN IF NOT EXISTS last_active_at timestamptz;
    ALTER TABLE verification ADD COLUMN IF NOT EXISTS device_label text;
    CREATE TABLE IF NOT EXISTS user_settings (
      user_id text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
      servings integer NOT NULL DEFAULT 4 CHECK (servings BETWEEN 1 AND 99),
      default_group_id integer REFERENCES groups(id) ON DELETE SET NULL,
      keep_awake boolean NOT NULL DEFAULT true,
      timer_sound boolean NOT NULL DEFAULT true,
      invite_emails boolean NOT NULL DEFAULT true,
      profile_photo bytea,
      photo_version text,
      skip_google_photo boolean NOT NULL DEFAULT false
    );
    ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS skip_google_photo boolean NOT NULL DEFAULT false;
  `);
  await client.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relname = 'account_one_google_per_user'
          AND n.nspname = current_schema()
      ) AND NOT EXISTS (
        SELECT 1
        FROM account
        WHERE provider_id = 'google'
        GROUP BY user_id
        HAVING count(*) > 1
      ) THEN
        CREATE UNIQUE INDEX account_one_google_per_user
          ON account (user_id)
          WHERE provider_id = 'google';
      END IF;
    END $$;
  `);
  // Jen při prvním založení: stávající účty dál zakládají recepty do své skupiny (pořadí jako defaultGroupIdFor).
  if (nova) await client.query(`
    INSERT INTO user_settings (user_id, default_group_id)
    SELECT DISTINCT ON (m.user_id) m.user_id, m.group_id
    FROM group_members m JOIN groups g ON g.id = m.group_id JOIN "user" u ON u.id = m.user_id
    ORDER BY m.user_id, (m.group_id = u.last_group_id) IS TRUE DESC, g.legacy_family DESC, m.joined_at, m.group_id`);
}

export async function migrateCollections(client: PoolClient): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS tags (
      id serial PRIMARY KEY,
      owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      name text NOT NULL,
      key text NOT NULL,
      sort_order integer NOT NULL DEFAULT 0,
      je_sekce boolean NOT NULL DEFAULT false
    );
    CREATE UNIQUE INDEX IF NOT EXISTS tags_owner_key ON tags(owner_id, key);
    CREATE TABLE IF NOT EXISTS collections (
      tag_id integer NOT NULL UNIQUE REFERENCES tags(id) ON DELETE CASCADE,
      id serial PRIMARY KEY,
      owner_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
      description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
      available_from timestamptz,
      available_until timestamptz,
      CONSTRAINT collections_range_check CHECK (available_from < available_until)
    );
    CREATE INDEX IF NOT EXISTS idx_collections_owner ON collections (owner_id);

    CREATE TABLE IF NOT EXISTS collection_access (
      collection_id integer NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      expires_at timestamptz,
      added_by text REFERENCES "user"(id) ON DELETE SET NULL,
      PRIMARY KEY (collection_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_collection_access_user ON collection_access (user_id);

    CREATE TABLE IF NOT EXISTS collection_invites (
      id serial PRIMARY KEY,
      collection_id integer NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      token_hash text NOT NULL UNIQUE,
      created_by text REFERENCES "user"(id) ON DELETE SET NULL,
      expires_at timestamptz NOT NULL,
      max_uses integer NOT NULL DEFAULT 1 CHECK (max_uses BETWEEN 1 AND 20),
      uses integer NOT NULL DEFAULT 0,
      revoked_at timestamptz,
      access_days integer CONSTRAINT collection_invites_days_check CHECK (access_days BETWEEN 1 AND 36500)
    );
    CREATE TABLE IF NOT EXISTS collection_invite_users (
      invite_id integer NOT NULL REFERENCES collection_invites(id) ON DELETE CASCADE,
      user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      PRIMARY KEY (invite_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_collection_invites_collection ON collection_invites (collection_id);
  `);
  // API i kopie ukládají tagKeys. Sjednotíme i staré varianty před porovnáváním v SQL.
  const rows = await client.query<{id: number; user_id: string; tags: string[]}>(
    "SELECT id, user_id, tags FROM recipes WHERE user_id IS NOT NULL AND cardinality(tags)>0 ORDER BY id FOR UPDATE");
  const invalid = rows.rows.filter(row => row.tags.some(tag => !validTag(tag)));
  if (invalid.length) throw new Error("Neplatné štítky u receptů " + invalid.map(row => row.id).join(", "));
  const pairs = new Map<string, {owner: string; key: string; name: string}>();
  const normalized = rows.rows.map(row => ({ ...row, keys: tagKeys(row.tags) }));
  for (const {user_id, keys} of normalized) {
    for (const key of keys) {
      pairs.set(JSON.stringify([user_id,key]), { owner: user_id, key, name: tagLabel(key) });
    }
  }
  if (pairs.size) {
    await client.query(`INSERT INTO tags(owner_id, key, name)
      SELECT owner, key, name FROM jsonb_to_recordset($1::jsonb) AS x(owner text, key text, name text)
      ON CONFLICT (owner_id,key) DO NOTHING`, [JSON.stringify([...pairs.values()])]);
  }
  for (const row of normalized) {
    const keys = row.keys;
    if (JSON.stringify(keys) !== JSON.stringify(row.tags)) {
      const changed = await client.query(
        `SELECT 1 FROM tags t JOIN collections c ON c.tag_id=t.id
         WHERE t.owner_id=$1 AND (t.key=ANY($2::text[])) IS DISTINCT FROM (t.key=ANY($3::text[])) LIMIT 1`,
        [row.user_id, row.tags, keys]);
      if (changed.rowCount) throw new Error('Vlastník musí zkontrolovat změnu sekce receptu ' + row.id);
      await client.query("UPDATE recipes SET tags=$2 WHERE id=$1", [row.id, keys]);
    }
  }
  // Zachytí i starší mobilní klienty a kopie. Prázdné štítky po odebrání zůstávají.
  await client.query(`
    CREATE OR REPLACE FUNCTION register_recipe_tags() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.user_id IS NOT NULL THEN
        INSERT INTO tags(owner_id, key, name, sort_order)
        SELECT NEW.user_id, k, k, (SELECT coalesce(max(sort_order),0)+1 FROM tags WHERE owner_id=NEW.user_id)
        FROM unnest(NEW.tags) k WHERE k <> '' AND NOT EXISTS
          (SELECT 1 FROM tags t WHERE t.owner_id=NEW.user_id AND t.key=k)
        ON CONFLICT (owner_id,key) DO NOTHING;
      END IF;
      RETURN NEW;
    END $$;
    CREATE OR REPLACE TRIGGER register_recipe_tags AFTER INSERT OR UPDATE OF tags,user_id ON recipes
      FOR EACH ROW EXECUTE FUNCTION register_recipe_tags();
  `);
}

/** Placené přístupy: jen nové tabulky a jeden sloupec, opakovatelně; stávající data se nemění. */
export async function migratePlatby(client: PoolClient): Promise<void> {
  await client.query(`
    ALTER TABLE "user" ADD COLUMN IF NOT EXISTS predplatne_zdarma boolean NOT NULL DEFAULT false;
    CREATE TABLE IF NOT EXISTS nabidky (
      id serial PRIMARY KEY,
      nazev text NOT NULL,
      popis text NOT NULL DEFAULT '',
      cena_kc integer NOT NULL DEFAULT 0,
      obdobi text NOT NULL CONSTRAINT nabidky_obdobi_check CHECK (obdobi IN ('zdarma','mesic','rok','jednorazove')),
      zkusebni_dny integer NOT NULL DEFAULT 0,
      psani boolean NOT NULL DEFAULT false,
      prodej_od date,
      prodej_do date,
      zapnuto boolean NOT NULL DEFAULT false
    );
    CREATE TABLE IF NOT EXISTS nabidka_sekce (
      nabidka_id integer NOT NULL REFERENCES nabidky(id) ON DELETE CASCADE,
      collection_id integer NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
      PRIMARY KEY (nabidka_id, collection_id)
    );
    CREATE TABLE IF NOT EXISTS naroky (
      id serial PRIMARY KEY,
      user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      nabidka_id integer NOT NULL REFERENCES nabidky(id),
      collection_id integer REFERENCES collections(id) ON DELETE CASCADE,
      zkusebni boolean NOT NULL,
      zdroj text NOT NULL,
      stripe_id text NOT NULL,
      stripe_platba text,
      plati_do timestamptz,
      dalsi_platba timestamptz,
      stav text NOT NULL DEFAULT '',
      konci boolean NOT NULL DEFAULT false,
      zruseno_at timestamptz,
      upozorneno text,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS idx_naroky_user ON naroky (user_id);
    CREATE UNIQUE INDEX IF NOT EXISTS naroky_predplatne_key ON naroky (stripe_id) WHERE collection_id IS NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS naroky_sekce_key ON naroky (stripe_id, collection_id) WHERE collection_id IS NOT NULL;
    -- Sekce objednaných nabídek nesmí zmizet ani při smazání štítku či vlastníka.
    -- NULL zastupuje nabídku pouze s psaním.
    CREATE TABLE IF NOT EXISTS objednane_sekce (
      nabidka_id integer NOT NULL REFERENCES nabidky(id) ON DELETE CASCADE,
      collection_id integer REFERENCES collections(id) ON DELETE RESTRICT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS objednane_sekce_key ON objednane_sekce (nabidka_id, coalesce(collection_id, 0));
    INSERT INTO objednane_sekce (nabidka_id, collection_id)
      SELECT n.nabidka_id, coalesce(n.collection_id, ns.collection_id)
      FROM naroky n LEFT JOIN nabidka_sekce ns ON ns.nabidka_id=n.nabidka_id
      ON CONFLICT DO NOTHING;
    CREATE TABLE IF NOT EXISTS platby_zakaznici (
      user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      zkusebni boolean NOT NULL,
      stripe_customer text NOT NULL UNIQUE,
      souhlas_at timestamptz,
      PRIMARY KEY (user_id, zkusebni)
    );
    CREATE TABLE IF NOT EXISTS platby_start (
      zkusebni boolean PRIMARY KEY,
      plati_od timestamptz NOT NULL DEFAULT now()
    );
  `);
}

export interface D6Stats {
  /** sloupec recipes.author_name se teď přidal (false = už byl) */
  authorNamePridan: boolean;
  /** sloupec "user".terms_accepted_at se teď přidal */
  termsAcceptedAtPridan: boolean;
}

async function hasColumn(client: PoolClient, table: string, column: string): Promise<boolean> {
  const r = await client.query(
    `SELECT 1 FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name = $1 AND column_name = $2`,
    [table, column]
  );
  return (r.rowCount ?? 0) > 0;
}

/**
 * D6 (PRODUKCE.md kap. 6): GDPR. Jen dva sloupce, data se nemění.
 * - recipes.author_name: snímek jména autora, zapíše ho smazání účtu u receptů, které zůstávají skupině (O2).
 * - "user".terms_accepted_at: souhlas s podmínkami při registraci (zaškrtávátko v D7). Stávající účty NULL.
 */
export async function migrateD6(
  client: PoolClient,
  opts: { log?: (msg: string) => void } = {},
): Promise<D6Stats> {
  const authorNamePridan = !(await hasColumn(client, "recipes", "author_name"));
  await client.query(`ALTER TABLE recipes ADD COLUMN IF NOT EXISTS author_name text`);
  if (authorNamePridan) opts.log?.("D6: sloupec recipes.author_name přidán.");
  const termsAcceptedAtPridan = !(await hasColumn(client, "user", "terms_accepted_at"));
  await client.query(`ALTER TABLE "user" ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz`);
  if (termsAcceptedAtPridan) opts.log?.('D6: sloupec "user".terms_accepted_at přidán.');
  return { authorNamePridan, termsAcceptedAtPridan };
}

export interface D5Stats {
  /** sloupec "user".last_group_id se teď přidal (false = už byl) */
  lastGroupIdPridan: boolean;
}

/**
 * D5 (PRODUKCE.md kap. 4, 9): skupiny a pozvánky. Tabulky groups, group_members a group_invites založila D1.
 * Tady jen sloupec "user".last_group_id (poslední skupina, kam účet uložil skupinový recept; výchozí volba
 * pro nový recept a pro 'public' ze staré appky). Bez FK a bez výchozí hodnoty: NULL = výchozí pravidlo
 * (Rodina, jinak nejstarší členství), neplatnou hodnotu kód ignoruje. Žádná data se nemění, Rodina zůstává, jak je.
 */
export async function migrateD5(
  client: PoolClient,
  opts: { log?: (msg: string) => void } = {},
): Promise<D5Stats> {
  const was = await client.query(
    `SELECT 1 FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name = 'user' AND column_name = 'last_group_id'`
  );
  await client.query(`ALTER TABLE "user" ADD COLUMN IF NOT EXISTS last_group_id integer`);
  const lastGroupIdPridan = was.rowCount === 0;
  if (lastGroupIdPridan) opts.log?.('D5: sloupec "user".last_group_id přidán.');
  return { lastGroupIdPridan };
}

/**
 * D2 (PRODUKCE.md 2.4 „D2“): viditelnost 'group'.
 * - CHECK recipes_visibility_check: ('private', 'group', 'public'), jen když 'group' ještě nezná (DROP + ADD v transakci migrace).
 *   'public' v CHECK zůstává kvůli návratu na build před D2; kód D2 ho nikdy nezapisuje.
 * - Převod public → group (recept má group_id) / private (nemá) při KAŽDÉM běhu: chytí i recepty, které uložil starý build
 *   během nasazení (nasadit.sh migruje před výměnou buildu). Opakovaně idempotentní, po převodu 0 řádků.
 * - Jednorázový záznam 'd2-viditelnost-skupina' v app_migrations: zamkne D1 kroky Rodiny (jednorázový i opakovaný doplněk group_id),
 *   aby už nikdy nepřidávaly účty ani recepty do Rodiny (po D2 má členství význam).
 * - Převod a zámek až po D1 (Rodina zapsaná). Jinak (i v prázdné DB bez účtů) se kromě CHECK nic nemění a nic nezapíše (ceka-na-d1).
 */
export async function migrateD2(
  client: PoolClient,
  opts: { log?: (msg: string) => void } = {},
): Promise<D2Stats> {
  const log = opts.log ?? (() => {});
  const stats: D2Stats = { d2: "uz-bylo", checkRozsiren: false, naSkupinu: 0, naSoukrome: 0 };

  const def = await client.query<{ def: string }>(
    `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
     WHERE conname = 'recipes_visibility_check' AND conrelid = 'recipes'::regclass`
  );
  if (!def.rows[0] || !def.rows[0].def.includes("'group'")) {
    await client.query(`
      ALTER TABLE recipes DROP CONSTRAINT IF EXISTS recipes_visibility_check;
      ALTER TABLE recipes ADD CONSTRAINT recipes_visibility_check CHECK (visibility IN ('private', 'group', 'public'));
    `);
    stats.checkRozsiren = true;
    log("D2: CHECK recipes_visibility_check rozšířen o 'group'.");
  }

  const done = await client.query(`SELECT 1 FROM app_migrations WHERE name = $1`, [MIGRACE_D2]);
  if (done.rowCount === 0) {
    const d1 = await client.query(`SELECT 1 FROM app_migrations WHERE name = $1`, [MIGRACE_RODINA]);
    if (d1.rowCount === 0) {
      stats.d2 = "ceka-na-d1";
      log("D2: Rodina (D1) ještě neproběhla (např. DB bez účtů), převod viditelnosti čeká na další běh.");
      return stats;
    }
  }

  const toGroup = await client.query(
    `UPDATE recipes SET visibility = 'group' WHERE visibility = 'public' AND group_id IS NOT NULL`
  );
  const toPrivate = await client.query(
    `UPDATE recipes SET visibility = 'private' WHERE visibility = 'public' AND group_id IS NULL`
  );
  stats.naSkupinu = toGroup.rowCount ?? 0;
  stats.naSoukrome = toPrivate.rowCount ?? 0;

  if (done.rowCount === 0) {
    await client.query(`INSERT INTO app_migrations (name) VALUES ($1) ON CONFLICT (name) DO NOTHING`, [MIGRACE_D2]);
    stats.d2 = "hotovo";
    log(`D2: viditelnost převedena: public → group ${stats.naSkupinu}, public → private ${stats.naSoukrome}.`);
  } else if (stats.naSkupinu > 0 || stats.naSoukrome > 0) {
    log(`D2: dodatečně převedeno public → group ${stats.naSkupinu}, public → private ${stats.naSoukrome}.`);
  }
  return stats;
}

/** D1: nové tabulky a sloupec recipes.group_id (jen CREATE … IF NOT EXISTS / ADD COLUMN IF NOT EXISTS). */
export async function migrateD1Schema(client: PoolClient): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS groups (
      id serial PRIMARY KEY,
      name text NOT NULL,
      created_by text REFERENCES "user"(id) ON DELETE SET NULL,
      legacy_family boolean NOT NULL DEFAULT false,
      created_at timestamp with time zone NOT NULL DEFAULT NOW(),
      updated_at timestamp with time zone NOT NULL DEFAULT NOW(),
      CONSTRAINT groups_name_check CHECK (char_length(name) BETWEEN 1 AND 80)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS groups_one_legacy_family
      ON groups (legacy_family) WHERE legacy_family;
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS group_members (
      group_id integer NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
      role text NOT NULL DEFAULT 'member',
      joined_at timestamp with time zone NOT NULL DEFAULT NOW(),
      CONSTRAINT group_members_pkey PRIMARY KEY (group_id, user_id),
      CONSTRAINT group_members_role_check CHECK (role IN ('owner', 'admin', 'member'))
    );
    CREATE INDEX IF NOT EXISTS idx_group_members_user ON group_members (user_id);
    CREATE UNIQUE INDEX IF NOT EXISTS group_members_one_owner
      ON group_members (group_id) WHERE role = 'owner';
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS group_invites (
      id serial PRIMARY KEY,
      group_id integer NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      token_hash text NOT NULL UNIQUE,
      email text,
      role text NOT NULL DEFAULT 'member',
      created_by text REFERENCES "user"(id) ON DELETE SET NULL,
      created_at timestamp with time zone NOT NULL DEFAULT NOW(),
      expires_at timestamp with time zone NOT NULL,
      max_uses integer NOT NULL DEFAULT 1,
      uses integer NOT NULL DEFAULT 0,
      revoked_at timestamp with time zone,
      CONSTRAINT group_invites_role_check CHECK (role IN ('admin', 'member')),
      CONSTRAINT group_invites_max_uses_check CHECK (max_uses BETWEEN 1 AND 20)
    );
    CREATE INDEX IF NOT EXISTS idx_group_invites_group ON group_invites (group_id);
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS uploads (
      key text PRIMARY KEY,
      user_id text REFERENCES "user"(id) ON DELETE SET NULL,
      bytes integer NOT NULL,
      placeholder boolean NOT NULL DEFAULT false,
      created_at timestamp with time zone NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_uploads_user ON uploads (user_id);
  `);

  // Víc fotek k receptu: jen přidaná tabulka, hlavní fotka zůstává v recipes.photo_key.
  await client.query(`
    CREATE TABLE IF NOT EXISTS recipe_photos (
      id serial PRIMARY KEY,
      recipe_id integer NOT NULL,
      photo_key text NOT NULL,
      photo_source text,
      photo_credit text,
      sort_order integer NOT NULL DEFAULT 0,
      created_at timestamp with time zone NOT NULL DEFAULT NOW(),
      CONSTRAINT recipe_photos_recipe_id_recipes_id_fk
        FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_recipe_photos_key ON recipe_photos (photo_key);
    CREATE INDEX IF NOT EXISTS idx_recipe_photos_recipe_id ON recipe_photos (recipe_id);
    ALTER TABLE uploads ADD COLUMN IF NOT EXISTS pokus text;
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS app_migrations (
      name text PRIMARY KEY,
      done_at timestamp with time zone NOT NULL DEFAULT NOW()
    );
  `);

  await client.query(`ALTER TABLE recipes ADD COLUMN IF NOT EXISTS group_id integer;`);
  await client.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'recipes_group_id_groups_id_fk') THEN
        ALTER TABLE recipes ADD CONSTRAINT recipes_group_id_groups_id_fk
          FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE SET NULL;
      END IF;
    END $$;
    CREATE INDEX IF NOT EXISTS idx_recipes_group_id
      ON recipes (group_id) WHERE group_id IS NOT NULL;
  `);
}

/**
 * D1: data (PRODUKCE.md 2.4). Žádná ID ani jména účtů v kódu, vše najdou dotazy.
 * 1–3 jednorázově (app_migrations 'skupina-rodina'):
 *   - předpoklad: recepty má nejvýš jeden vlastník, jinak chyba (transakce se vrátí, nic se nezmění);
 *   - prázdná DB bez účtů: krok se přeskočí a nezapíše (proběhne při dalším spuštění, až účty budou);
 *   - skupina „Rodina“ (legacy_family), created_by = vlastník receptů (bez receptů nejstarší admin, jinak nejstarší účet);
 *   - členové: všechny účty v okamžiku migrace, vlastník receptů 'owner', ostatní 'admin';
 *   - recepty: group_id Rodiny, když jsou 'public' nebo patří členovi. visibility beze změny (převod je D2).
 * Opakovaně při každém běhu (idempotentní):
 *   - recept člena Rodiny bez group_id dostane group_id (pojistka pro recepty uložené starým buildem během nasazení;
 *     od D2 zamčeno záznamem MIGRACE_D2, stejně jako jednorázový krok);
 *   - uploads: řádek pro každou fotku, na kterou odkazuje recept nebo variace a ještě v uploads není
 *     (velikost = plná + náhled z disku; chybějící soubor se přeskočí a jen spočítá).
 */
export async function migrateD1Data(
  client: PoolClient,
  opts: { uploadDir?: string; log?: (msg: string) => void } = {},
): Promise<D1Stats> {
  const log = opts.log ?? (() => {});
  const stats: D1Stats = { rodina: "uz-bylo", clenove: 0, receptySkupinou: 0, doplnenoReceptu: 0, uploadsNove: 0, uploadsChybiSoubor: 0 };

  // Po D2 se kroky Rodiny už nespouštějí (jednorázový ani opakovaný): členství má od D2 význam.
  const d2Done = (await client.query(`SELECT 1 FROM app_migrations WHERE name = $1`, [MIGRACE_D2])).rowCount !== 0;
  const done = await client.query(`SELECT 1 FROM app_migrations WHERE name = $1`, [MIGRACE_RODINA]);
  if (done.rowCount === 0 && !d2Done) {
    const users = await client.query<{ n: string }>(`SELECT count(*) AS n FROM "user"`);
    if (Number(users.rows[0].n) === 0) {
      stats.rodina = "preskoceno";
      log("Rodina: v DB není žádný účet, krok se přeskočil (proběhne při dalším spuštění).");
    } else {
      const owners = await client.query<{ user_id: string }>(
        `SELECT DISTINCT user_id FROM recipes WHERE user_id IS NOT NULL`
      );
      if (owners.rows.length > 1) {
        throw new Error(
          `D1 Rodina: recepty mají ${owners.rows.length} vlastníky, návrh počítá s jedním. Nic se nezměnilo, rozhodnout ručně.`
        );
      }
      await client.query(`
        INSERT INTO groups (name, created_by, legacy_family)
        SELECT 'Rodina',
               coalesce(
                 (SELECT user_id FROM recipes WHERE user_id IS NOT NULL LIMIT 1),
                 (SELECT id FROM "user" ORDER BY is_admin DESC, created_at, id LIMIT 1)
               ),
               true
        WHERE NOT EXISTS (SELECT 1 FROM groups WHERE legacy_family)
      `);
      const members = await client.query(`
        INSERT INTO group_members (group_id, user_id, role)
        SELECT g.id, u.id, CASE WHEN u.id = g.created_by THEN 'owner' ELSE 'admin' END
        FROM groups g CROSS JOIN "user" u
        WHERE g.legacy_family
        ON CONFLICT (group_id, user_id) DO NOTHING
      `);
      const recs = await client.query(`
        UPDATE recipes r SET group_id = g.id
        FROM groups g
        WHERE g.legacy_family AND r.group_id IS NULL
          AND (r.visibility = 'public'
               OR EXISTS (SELECT 1 FROM group_members m WHERE m.group_id = g.id AND m.user_id = r.user_id))
      `);
      await client.query(`INSERT INTO app_migrations (name) VALUES ($1) ON CONFLICT (name) DO NOTHING`, [MIGRACE_RODINA]);
      stats.rodina = "hotovo";
      stats.clenove = members.rowCount ?? 0;
      stats.receptySkupinou = recs.rowCount ?? 0;
      log(`Rodina: založena, členů ${stats.clenove}, receptů se skupinou ${stats.receptySkupinou}.`);
    }
  }

  if (!d2Done) {
    const doplnit = await client.query(`
      UPDATE recipes r SET group_id = g.id
      FROM groups g
      WHERE g.legacy_family AND r.group_id IS NULL
        AND EXISTS (SELECT 1 FROM group_members m WHERE m.group_id = g.id AND m.user_id = r.user_id)
    `);
    stats.doplnenoReceptu = doplnit.rowCount ?? 0;
  }
  if (stats.rodina === "uz-bylo" && stats.doplnenoReceptu > 0) {
    log(`Rodina: doplněno group_id u ${stats.doplnenoReceptu} receptů členů.`);
  }

  // uploads ze stávajících fotek (jen klíče, které v uploads ještě nejsou)
  const uploadDir = opts.uploadDir ?? process.env.MIGRATE_UPLOAD_DIR ?? path.join(process.cwd(), "data", "uploads");
  const missing = await client.query<{ key: string; user_id: string | null; placeholder: boolean }>(`
    SELECT DISTINCT ON (k.key) k.key, k.user_id, k.placeholder
    FROM (
      SELECT r.photo_key AS key, r.user_id, r.photo_placeholder AS placeholder, 0 AS pri, r.id AS ord
      FROM recipes r WHERE r.photo_key IS NOT NULL AND r.photo_key <> ''
      UNION ALL
      SELECT v.photo_key, coalesce(v.created_by, r.user_id), false, 1, v.id
      FROM recipe_variations v JOIN recipes r ON r.id = v.recipe_id
      WHERE v.photo_key IS NOT NULL AND v.photo_key <> ''
    ) k
    WHERE NOT EXISTS (SELECT 1 FROM uploads u WHERE u.key = k.key)
    ORDER BY k.key, k.pri, k.ord
  `);
  for (const row of missing.rows) {
    const safe = path.basename(row.key);
    const full = await fileSize(path.join(uploadDir, safe));
    if (full === null) {
      stats.uploadsChybiSoubor++;
      continue;
    }
    const thumb = (await fileSize(path.join(uploadDir, "thumb", safe))) ?? 0;
    const ins = await client.query(
      `INSERT INTO uploads (key, user_id, bytes, placeholder) VALUES ($1, $2, $3, $4) ON CONFLICT (key) DO NOTHING`,
      [row.key, row.user_id, full + thumb, row.placeholder]
    );
    stats.uploadsNove += ins.rowCount ?? 0;
  }
  if (stats.uploadsNove > 0 || stats.uploadsChybiSoubor > 0) {
    log(`uploads: nově ${stats.uploadsNove}, soubor chybí ${stats.uploadsChybiSoubor} (adresář ${uploadDir}).`);
  }
  return stats;
}

async function fileSize(p: string): Promise<number | null> {
  try {
    const st = await fs.stat(p);
    return st.isFile() ? st.size : null;
  } catch {
    return null;
  }
}

async function runStandalone() {
  const { pool } = await import("../db");
  const client = await pool.connect();
  try {
    console.log("[MIGRATE-APPKA] Migrace pro mobilní appku…");
    await client.query("BEGIN");
    await migrateAppka(client, { log: (m) => console.log(`[MIGRATE-APPKA] ${m}`) });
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
