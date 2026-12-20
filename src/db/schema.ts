import { pgTable, serial, varchar, text, jsonb, timestamp, integer, boolean, check, index, uniqueIndex, type AnyPgColumn } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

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
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  username: text('username').unique(),
  displayUsername: text('display_username'),
  isAdmin: boolean('is_admin').notNull().default(false),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  // „Zapomněla jste heslo?“: čas poslední žádosti o dočasné heslo; reset správcem ji vynuluje.
  passwordResetRequestedAt: timestamp('password_reset_requested_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at').notNull(),
  updatedAt: timestamp('updated_at').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
}, (table) => [
  index('idx_session_user_id').on(table.userId),
]);

export const account = pgTable('account', {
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
});

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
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
  ingredients: jsonb('ingredients').$type<Ingredient[]>().notNull(),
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
  // Kopie receptu (migrace migrate-appka.ts): z jakého receptu vznikla; po smazání originálu NULL
  copied_from: integer('copied_from').references((): AnyPgColumn => recipes.id, { onDelete: 'set null' }),
  // Snímek názvu a autora originálu v okamžiku kopie (věta „Podle receptu …“ i po smazání originálu)
  copied_from_title: text('copied_from_title'),
  copied_from_owner: text('copied_from_owner'),
  // Koš (migrace migrate-appka.ts): čas odstranění; NULL = recept žije. Po TRASH_DAYS se smaže natrvalo.
  deleted_at: timestamp('deleted_at', { withTimezone: true }),
}, (table) => [
  check('recipes_visibility_check', sql`${table.visibility} IN ('private', 'public')`),
  check('recipes_prep_minutes_check', sql`${table.prep_minutes} IS NULL OR (${table.prep_minutes} BETWEEN 1 AND 1440)`),
  index('idx_recipes_user_id').on(table.user_id),
  index('idx_recipes_visibility').on(table.visibility),
  index('idx_recipes_deleted_at').on(table.deleted_at).where(sql`${table.deleted_at} IS NOT NULL`),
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
