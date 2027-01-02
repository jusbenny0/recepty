import { ulozeneSuroviny } from '../lib/suroviny-vstup';
import { ulozeneVazby } from '../lib/vazby-kroku';
import { customType, pgTable, serial, varchar, text, jsonb, timestamp, integer, boolean, date, check, index, uniqueIndex, primaryKey, type AnyPgColumn } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import type { VazbyKroku } from '../lib/vazby-kroku';

export interface Ingredient {
  name: string;
  amount: string;
  unit: string;
}

export type IngredientChange =
  | { type: 'add'; ingredient: Ingredient }
  | { type: 'remove'; name: string }
  | { type: 'replace'; name: string; ingredient: Ingredient };

export interface VariationChanges {
  version: 1;
  ingredients: IngredientChange[];
}

export const PASTEL_COLORS = ['yellow', 'green', 'blue', 'pink', 'orange'] as const;
export type PastelColor = (typeof PASTEL_COLORS)[number];

// ==========================================
// Better Auth Schema Tables
// ==========================================

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  username: text('username').unique(),
  displayUsername: text('display_username'),
  isAdmin: boolean('is_admin').notNull().default(false),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  // „Zapomněla jste heslo?“: čas poslední žádosti o dočasné heslo; reset správcem ji vynuluje.
  passwordResetRequestedAt: timestamp('password_reset_requested_at'),
  // D5: skupina, kam účet naposledy uložil skupinový recept (výchozí volba pro nový recept a pro 'public' ze staré appky).
  // Bez FK: neplatná nebo cizí hodnota se ignoruje (defaultGroupIdFor ověřuje členství). Better Auth ho nezná ani nečte.
  lastGroupId: integer('last_group_id'),
  // D6: kdy účet přijal podmínky a vzal na vědomí zásady (zaškrtávátko u registrace v D7). NULL = účet z doby před registrací.
  termsAcceptedAt: timestamp('terms_accepted_at', { withTimezone: true }),
  // Předplatné zdarma od správce: bez platby a bez konce. Zapisuje jen Správa, Better Auth ho nezná.
  predplatneZdarma: boolean('predplatne_zdarma').notNull().default(false),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const twoFactor = pgTable('two_factor', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().unique().references(() => user.id, { onDelete: 'cascade' }),
  secret: text('secret').notNull(),
  backupCodes: text('backup_codes').notNull(),
  verified: boolean('verified').notNull().default(false),
  failedVerificationCount: integer('failed_verification_count').notNull().default(0),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
});

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at').notNull(),
  updatedAt: timestamp('updated_at').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  lastActiveAt: timestamp('last_active_at', { withTimezone: true }),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
}, (table) => [
  index('idx_session_user_id').on(table.userId),
]);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at'),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at').notNull(),
    updatedAt: timestamp('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('account_one_google_per_user')
      .on(table.userId)
      .where(sql`${table.providerId} = 'google'`),
  ]
);

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  deviceLabel: text('device_label'),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at'),
  updatedAt: timestamp('updated_at'),
});

// ==========================================
// Recepty Schema
// ==========================================

export const recipes = pgTable('recipes', {
  id: serial('id').primaryKey(),
  title: varchar('title', { length: 1000 }).notNull(),
  description: text('description'),
  ingredients: customType<{ data: Ingredient[]; driverData: unknown }>({
    dataType: () => 'jsonb', fromDriver: ulozeneSuroviny, toDriver: (value) => JSON.stringify(value),
  })('ingredients').notNull(),
  instructions: text('instructions').notNull(),
  photo_key: text('photo_key').notNull(),
  tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
  servings: integer('servings').notNull().default(4),
  is_favorite: boolean('is_favorite').notNull().default(false),
  user_id: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  visibility: text('visibility').notNull().default('private'),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  // Mobilní appka (migrace src/scripts/migrate-appka.ts): doba přípravy v minutách (NULL = neznámá)
  prep_minutes: integer('prep_minutes'),
  // true = recept nemá vlastní fotku, photo_key je vygenerovaná zástupná
  photo_placeholder: boolean('photo_placeholder').notNull().default(false),
  // Odkud je fotka, když ji doplnil skript scripts/fotky-z-webu.ts (stránka souboru na Commons / receptu);
  // NULL = fotka nahraná v appce nebo zástupná. Migrace migrate-appka.ts.
  photo_source: text('photo_source'),
  // Hotový text autorství k photo_source, např. „Jan Sapák, CC BY-SA 4.0“ (řádek „Foto: …“ pod fotkou). NULL s photo_source.
  photo_credit: text('photo_credit'),
  // Kopie receptu (migrace migrate-appka.ts): z jakého receptu vznikla; po smazání originálu NULL
  copied_from: integer('copied_from').references((): AnyPgColumn => recipes.id, { onDelete: 'set null' }),
  // Snímek názvu a autora originálu v okamžiku kopie (věta „Podle receptu …“ i po smazání originálu)
  copied_from_title: text('copied_from_title'),
  copied_from_owner: text('copied_from_owner'),
  // Koš (migrace migrate-appka.ts): čas odstranění; NULL = recept žije. Po TRASH_DAYS se smaže natrvalo.
  deleted_at: timestamp('deleted_at', { withTimezone: true }),
  // Skupina receptu (D1, migrace migrate-appka.ts). Od D2: visibility 'group' = recept vidí členové této skupiny.
  // U soukromého receptu je to „domovská“ skupina autora (kam recept půjde, když ho přepne na skupinu).
  group_id: integer('group_id').references((): AnyPgColumn => groups.id, { onDelete: 'set null' }),
  // D6 (O2): jméno autora v okamžiku smazání jeho účtu; skupinový recept pak má user_id NULL a ukazuje tohle jméno.
  author_name: text('author_name'),
  // Ruční přiřazení surovin ke krokům postupu (lib/vazby-kroku.ts); NULL = všude platí automatický odhad.
  step_ingredients: customType<{ data: VazbyKroku | null; driverData: unknown }>({
    dataType: () => 'jsonb', fromDriver: ulozeneVazby, toDriver: (value) => JSON.stringify(value),
  })('step_ingredients'),
}, (table) => [
  // D2: 'group' = členové skupiny group_id. 'public' (dřív „všichni přihlášení“) jen kvůli návratu na starší build;
  // kód D2 ho nezapisuje a čte jako 'group' (migrate-appka.ts ho převádí).
  check('recipes_visibility_check', sql`${table.visibility} IN ('private', 'group', 'public')`),
  check('recipes_prep_minutes_check', sql`${table.prep_minutes} IS NULL OR (${table.prep_minutes} BETWEEN 1 AND 1440)`),
  index('idx_recipes_user_id').on(table.user_id),
  index('idx_recipes_visibility').on(table.visibility),
  index('idx_recipes_deleted_at').on(table.deleted_at).where(sql`${table.deleted_at} IS NOT NULL`),
  index('idx_recipes_group_id').on(table.group_id).where(sql`${table.group_id} IS NOT NULL`),
]);

export const recipeVariations = pgTable('recipe_variations', {
  id: serial('id').primaryKey(),
  recipe_id: integer('recipe_id')
    .notNull()
    .references(() => recipes.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 200 }).notNull(),
  description: text('description').notNull(),
  changes: jsonb('changes').$type<VariationChanges>().notNull().default(sql`'{"version":1,"ingredients":[]}'::jsonb`),
  instructions_override: text('instructions_override'),
  photo_key: text('photo_key'),
  sort_order: integer('sort_order').notNull().default(0),
  created_by: text('created_by').references(() => user.id, { onDelete: 'set null' }),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index('idx_recipe_variations_recipe_id').on(table.recipe_id),
]);

/** Další fotky receptu v pořadí; hlavní zůstává v recipes.photo_key (kvůli návratu na starší verzi). */
export const recipePhotos = pgTable('recipe_photos', {
  id: serial('id').primaryKey(),
  recipe_id: integer('recipe_id')
    .notNull()
    .references(() => recipes.id, { onDelete: 'cascade' }),
  photo_key: text('photo_key').notNull(),
  photo_source: text('photo_source'),
  photo_credit: text('photo_credit'),
  sort_order: integer('sort_order').notNull().default(0),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex('idx_recipe_photos_key').on(table.photo_key),
  index('idx_recipe_photos_recipe_id').on(table.recipe_id),
]);

export const stickyNotes = pgTable('sticky_notes', {
  id: serial('id').primaryKey(),
  recipe_id: integer('recipe_id')
    .notNull()
    .references(() => recipes.id, { onDelete: 'cascade' }),
  color: text('color').notNull(),
  text: text('text').notNull(),
  sort_order: integer('sort_order').notNull(),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  check('sticky_notes_color_check', sql`${table.color} IN ('yellow', 'green', 'blue', 'pink', 'orange')`),
  index('idx_sticky_notes_recipe_id').on(table.recipe_id),
]);

export const userFavorites = pgTable('user_favorites', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  recipeId: integer('recipe_id')
    .notNull()
    .references(() => recipes.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex('user_favorites_user_recipe_idx').on(table.userId, table.recipeId),
]);

// ==========================================
// Mobilní appka (SQL v src/scripts/migrate-appka.ts)
// ==========================================

export const DECISION_KINDS = ['cook', 'skip', 'like', 'nope'] as const;
export type DecisionKind = (typeof DECISION_KINDS)[number];

/** Log rozhodnutí: „Vařím“ (cook), „Jiný recept“ (skip), Líbí se (like / nope). */
export const recipeDecisions = pgTable('recipe_decisions', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  recipeId: integer('recipe_id')
    .notNull()
    .references(() => recipes.id, { onDelete: 'cascade' }),
  decision: text('decision').$type<DecisionKind>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  check('recipe_decisions_decision_check', sql`${table.decision} IN ('cook', 'skip', 'like', 'nope')`),
  index('idx_recipe_decisions_user_recipe_created').on(table.userId, table.recipeId, table.createdAt.desc()),
  index('idx_recipe_decisions_recipe_created').on(table.recipeId, table.createdAt.desc()),
  index('idx_recipe_decisions_cook_created').on(table.createdAt.desc()).where(sql`${table.decision} = 'cook'`),
]);

/** Sdílecí odkazy /s/<token>; zrušení = revoked_at, nic se nemaže. */
export const recipeShares = pgTable('recipe_shares', {
  id: serial('id').primaryKey(),
  recipeId: integer('recipe_id')
    .notNull()
    .references(() => recipes.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
}, (table) => [
  uniqueIndex('idx_recipe_shares_active').on(table.recipeId).where(sql`${table.revokedAt} IS NULL`),
]);

// Editoři receptu (migrace migrate-appka.ts): smějí recept upravovat, ne mazat, měnit viditelnost ani editory
export const recipeEditors = pgTable('recipe_editors', {
  id: serial('id').primaryKey(),
  recipe_id: integer('recipe_id')
    .notNull()
    .references(() => recipes.id, { onDelete: 'cascade' }),
  user_id: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  added_by: text('added_by').references(() => user.id, { onDelete: 'set null' }),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  uniqueIndex('recipe_editors_recipe_user_unique').on(table.recipe_id, table.user_id),
  index('idx_recipe_editors_user_id').on(table.user_id),
]);

// ==========================================
// Skupiny, pozvánky, nahrané fotky (D1, docs/PRODUKCE.md kap. 2.2; SQL v src/scripts/migrate-appka.ts)
// D1 tabulky založila a naplnila; od D2 z group_members čte oprávnění src/lib/recipe-access.ts (visibility 'group').
// ==========================================

export const GROUP_ROLES = ['owner', 'admin', 'member'] as const;
export type GroupRole = (typeof GROUP_ROLES)[number];

export const groups = pgTable('groups', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  created_by: text('created_by').references(() => user.id, { onDelete: 'set null' }),
  // true = skupina „Rodina“ z migrace stávajících dat (nejvýš jedna, hledá se podle příznaku, ne podle jména)
  legacy_family: boolean('legacy_family').notNull().default(false),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  check('groups_name_check', sql`char_length(${table.name}) BETWEEN 1 AND 80`),
  uniqueIndex('groups_one_legacy_family').on(table.legacy_family).where(sql`${table.legacy_family}`),
]);

export const groupMembers = pgTable('group_members', {
  group_id: integer('group_id')
    .notNull()
    .references(() => groups.id, { onDelete: 'cascade' }),
  user_id: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  role: text('role').$type<GroupRole>().notNull().default('member'),
  joined_at: timestamp('joined_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  primaryKey({ name: 'group_members_pkey', columns: [table.group_id, table.user_id] }),
  check('group_members_role_check', sql`${table.role} IN ('owner', 'admin', 'member')`),
  index('idx_group_members_user').on(table.user_id),
  uniqueIndex('group_members_one_owner').on(table.group_id).where(sql`${table.role} = 'owner'`),
]);

/** Pozvánky do skupiny (API přijde v D5). V DB jen sha256 tokenu, samotný token je jen v odkazu. */
export const groupInvites = pgTable('group_invites', {
  id: serial('id').primaryKey(),
  group_id: integer('group_id')
    .notNull()
    .references(() => groups.id, { onDelete: 'cascade' }),
  token_hash: text('token_hash').notNull().unique(),
  // NULL = odkaz pro kohokoli, jinak jen pro tuhle adresu
  email: text('email'),
  role: text('role').$type<Exclude<GroupRole, 'owner'>>().notNull().default('member'),
  created_by: text('created_by').references(() => user.id, { onDelete: 'set null' }),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  expires_at: timestamp('expires_at', { withTimezone: true }).notNull(),
  max_uses: integer('max_uses').notNull().default(1),
  uses: integer('uses').notNull().default(0),
  revoked_at: timestamp('revoked_at', { withTimezone: true }),
}, (table) => [
  check('group_invites_role_check', sql`${table.role} IN ('admin', 'member')`),
  check('group_invites_max_uses_check', sql`${table.max_uses} BETWEEN 1 AND 20`),
  index('idx_group_invites_group').on(table.group_id),
]);

export const tags = pgTable('tags', {
  id: serial('id').primaryKey(),
  owner_id: text('owner_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  key: text('key').notNull(),
  sort_order: integer('sort_order').notNull().default(0),
  je_sekce: boolean('je_sekce').notNull().default(false),
}, t => [uniqueIndex('tags_owner_key').on(t.owner_id, t.key)]);

/** Sekce zpřístupňuje recepty ke čtení bez změny jejich skupiny. */
export const collections = pgTable('collections', {
  tag_id: integer('tag_id').notNull().unique().references(() => tags.id, { onDelete: 'cascade' }),
  id: serial('id').primaryKey(),
  owner_id: text('owner_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  available_from: timestamp('available_from', { withTimezone: true }),
  available_until: timestamp('available_until', { withTimezone: true }),
}, (t) => [
  index('idx_collections_owner').on(t.owner_id),
  check('collections_name_check', sql`char_length(${t.name}) BETWEEN 1 AND 80`),
  check('collections_description_check', sql`char_length(${t.description}) <= 500`),
  check('collections_range_check', sql`${t.available_from} < ${t.available_until}`),
]);

export const collectionAccess = pgTable('collection_access', {
  collection_id: integer('collection_id').notNull().references(() => collections.id, { onDelete: 'cascade' }),
  user_id: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  expires_at: timestamp('expires_at', { withTimezone: true }),
  added_by: text('added_by').references(() => user.id, { onDelete: 'set null' }),
}, (t) => [
  primaryKey({ columns: [t.collection_id, t.user_id] }),
  index('idx_collection_access_user').on(t.user_id),
]);

export const collectionInvites = pgTable('collection_invites', {
  id: serial('id').primaryKey(),
  collection_id: integer('collection_id').notNull().references(() => collections.id, { onDelete: 'cascade' }),
  token_hash: text('token_hash').notNull().unique(),
  created_by: text('created_by').references(() => user.id, { onDelete: 'set null' }),
  expires_at: timestamp('expires_at', { withTimezone: true }).notNull(),
  max_uses: integer('max_uses').notNull().default(1),
  uses: integer('uses').notNull().default(0),
  revoked_at: timestamp('revoked_at', { withTimezone: true }),
  access_days: integer('access_days'),
}, (t) => [
  index('idx_collection_invites_collection').on(t.collection_id),
  check('collection_invites_max_uses_check', sql`${t.max_uses} BETWEEN 1 AND 20`),
  check('collection_invites_days_check', sql`${t.access_days} BETWEEN 1 AND 36500`),
]);

/** Nahrané fotky s vlastníkem a velikostí (kvóty, export, smazání účtu). key = photo_key (<uuid>.webp). */
export const uploads = pgTable('uploads', {
  key: text('key').primaryKey(),
  user_id: text('user_id').references(() => user.id, { onDelete: 'set null' }),
  // plná fotka + náhled v bajtech
  bytes: integer('bytes').notNull(),
  // zástupná (vygenerovaná) fotka, do kvóty se nepočítá
  placeholder: boolean('placeholder').notNull().default(false),
  // identifikátor pokusu z formuláře: opakované odeslání po ztracené odpovědi nic nezdvojí
  pokus: text('pokus'),
  created_at: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index('idx_uploads_user').on(table.user_id),
]);

/** Jednorázové datové migrace: zapsaný název = krok proběhl a migrate-appka.ts ho přeskočí. */
export const appMigrations = pgTable('app_migrations', {
  name: text('name').primaryKey(),
  done_at: timestamp('done_at', { withTimezone: true }).defaultNow().notNull(),
});

export type User = typeof user.$inferSelect;
export type NewUser = typeof user.$inferInsert;
export type Recipe = typeof recipes.$inferSelect;
export type NewRecipe = typeof recipes.$inferInsert;
export type RecipeVariation = typeof recipeVariations.$inferSelect;
export type NewRecipeVariation = typeof recipeVariations.$inferInsert;
export type StickyNote = typeof stickyNotes.$inferSelect;
export type NewStickyNote = typeof stickyNotes.$inferInsert;
export type UserFavorite = typeof userFavorites.$inferSelect;
export type NewUserFavorite = typeof userFavorites.$inferInsert;
export type RecipeDecision = typeof recipeDecisions.$inferSelect;
export type NewRecipeDecision = typeof recipeDecisions.$inferInsert;
export type RecipeShare = typeof recipeShares.$inferSelect;
export type NewRecipeShare = typeof recipeShares.$inferInsert;
export type RecipeEditor = typeof recipeEditors.$inferSelect;
export type NewRecipeEditor = typeof recipeEditors.$inferInsert;
export type Group = typeof groups.$inferSelect;
export type NewGroup = typeof groups.$inferInsert;
export type GroupMember = typeof groupMembers.$inferSelect;
export type NewGroupMember = typeof groupMembers.$inferInsert;
export type GroupInvite = typeof groupInvites.$inferSelect;
export type NewGroupInvite = typeof groupInvites.$inferInsert;
export type Upload = typeof uploads.$inferSelect;
export type NewUpload = typeof uploads.$inferInsert;

export const userSettings = pgTable('user_settings', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  servings: integer('servings').notNull().default(4),
  defaultGroupId: integer('default_group_id').references(() => groups.id, { onDelete: 'set null' }),
  keepAwake: boolean('keep_awake').notNull().default(true),
  timerSound: boolean('timer_sound').notNull().default(true),
  inviteEmails: boolean('invite_emails').notNull().default(true),
  profilePhoto: customType<{ data: Buffer }>({ dataType: () => 'bytea' })('profile_photo'),
  photoVersion: text('photo_version'),
  skipGooglePhoto: boolean('skip_google_photo').notNull().default(false),
}, (table) => [
  check('user_settings_servings_check', sql`${table.servings} BETWEEN 1 AND 99`),
]);

/** Placené přístupy: nabídky (data ze Správy), nároky a zákazníci u platební brány. Rozhoduje recipe-access.ts. */
export const nabidky = pgTable('nabidky', {
  id: serial('id').primaryKey(),
  nazev: text('nazev').notNull(),
  popis: text('popis').notNull().default(''),
  cena_kc: integer('cena_kc').notNull().default(0),
  obdobi: text('obdobi').notNull(),
  zkusebni_dny: integer('zkusebni_dny').notNull().default(0),
  psani: boolean('psani').notNull().default(false),
  prodej_od: date('prodej_od'),
  prodej_do: date('prodej_do'),
  zapnuto: boolean('zapnuto').notNull().default(false),
}, (t) => [check('nabidky_obdobi_check', sql`${t.obdobi} IN ('zdarma','mesic','rok','jednorazove')`)]);

export const nabidkaSekce = pgTable('nabidka_sekce', {
  nabidka_id: integer('nabidka_id').notNull().references(() => nabidky.id, { onDelete: 'cascade' }),
  collection_id: integer('collection_id').notNull().references(() => collections.id, { onDelete: 'cascade' }),
}, (t) => [primaryKey({ columns: [t.nabidka_id, t.collection_id] })]);

export const naroky = pgTable('naroky', {
  id: serial('id').primaryKey(),
  user_id: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  nabidka_id: integer('nabidka_id').notNull().references(() => nabidky.id),
  /** jen u jednorázové koupě; předplatné má sekce podle nabídky */
  collection_id: integer('collection_id').references(() => collections.id, { onDelete: 'cascade' }),
  zkusebni: boolean('zkusebni').notNull(),
  zdroj: text('zdroj').notNull(),
  stripe_id: text('stripe_id').notNull(),
  stripe_platba: text('stripe_platba'),
  plati_do: timestamp('plati_do', { withTimezone: true }),
  dalsi_platba: timestamp('dalsi_platba', { withTimezone: true }),
  stav: text('stav').notNull().default(''),
  konci: boolean('konci').notNull().default(false),
  zruseno_at: timestamp('zruseno_at', { withTimezone: true }),
  upozorneno: text('upozorneno'),
  created_at: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('idx_naroky_user').on(t.user_id),
  uniqueIndex('naroky_predplatne_key').on(t.stripe_id).where(sql`collection_id IS NULL`),
  uniqueIndex('naroky_sekce_key').on(t.stripe_id, t.collection_id).where(sql`collection_id IS NOT NULL`),
]);

export const platbyZakaznici = pgTable('platby_zakaznici', {
  user_id: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
  zkusebni: boolean('zkusebni').notNull(),
  stripe_customer: text('stripe_customer').notNull().unique(),
  souhlas_at: timestamp('souhlas_at', { withTimezone: true }),
}, (t) => [primaryKey({ columns: [t.user_id, t.zkusebni] })]);

/** Od kdy je nabídka s psaním vidět (zvlášť pro zkušební a ostrý režim). */
export const platbyStart = pgTable('platby_start', {
  zkusebni: boolean('zkusebni').primaryKey(),
  plati_od: timestamp('plati_od', { withTimezone: true }).notNull().defaultNow(),
});
