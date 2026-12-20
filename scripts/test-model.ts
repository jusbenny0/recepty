/**
 * D1 datový model (docs/PRODUKCE.md kap. 2.4) bez serveru, proti lokální testovací DB.
 *   node --env-file=.env.test --import tsx scripts/test-model.ts
 *
 * Všechno běží v jedné transakci, která se na konci VRÁTÍ (ROLLBACK): testovací DB zůstane, jak byla.
 * Uvnitř se D1 data smažou a nasimuluje se stav produkce před D1 (jeden vlastník všech receptů, který není admin,
 * a admin), pak se spouští jen D1 část migrace (migrateD1Schema + migrateD1Data; D2 testuje scripts/test-skupiny-pristup.ts):
 *   - migrace 1×: Rodina, členové (vlastník owner, ostatní admin), group_id u všech receptů, uploads podle souborů;
 *   - visibility, updated_at a ostatní sloupce receptů beze změny (md5), CHECK recipes_visibility_check beze změny;
 *   - migrace 2×: stejný stav (idempotence), nic nového;
 *   - nový recept člena Rodiny (výraz familyGroupIdFor) dostane group_id, recept nečlena NULL;
 *   - addToFamilySql přidá účet do Rodiny jen jednou;
 *   - víc vlastníků receptů → chyba; prázdná DB bez účtů → krok se přeskočí a nezapíše.
 */
import "./test-guard";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { randomUUID } from "crypto";
import type { PoolClient } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { pool } from "../src/db";
import * as schema from "../src/db/schema";
import { migrateAppka, migrateD1Data, migrateD1Schema, MIGRACE_D2, MIGRACE_RODINA } from "../src/scripts/migrate-appka";
import { familyGroupIdFor, addToFamilySql } from "../src/lib/rodina";

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    pass++;
    console.log(`  ok   ${name}`);
  } else {
    fail++;
    console.log(`  FAIL ${name}${detail ? ` · ${detail}` : ""}`);
  }
}
const eq = (name: string, got: unknown, want: unknown) =>
  check(`${name} (${JSON.stringify(got)})`, JSON.stringify(got) === JSON.stringify(want), `čekáno ${JSON.stringify(want)}`);

async function one<T = Record<string, unknown>>(c: PoolClient, q: string, p: unknown[] = []): Promise<T> {
  return (await c.query(q, p)).rows[0] as T;
}

/** Otisk receptů bez group_id: změní se, kdyby migrace sáhla na cokoli jiného (visibility, updated_at…). */
const RECIPES_MD5 = `SELECT md5(string_agg(t::text, '|' ORDER BY (t).id)) AS h
  FROM (SELECT r.id, r.title, r.visibility, r.user_id, r.updated_at, r.created_at, r.deleted_at, r.photo_key,
               r.photo_placeholder, r.copied_from, r.tags, r.servings, r.prep_minutes FROM recipes r) t`;
const D1_STATE = `SELECT
  (SELECT count(*) FROM groups)::int AS groups,
  (SELECT count(*) FROM groups WHERE legacy_family)::int AS rodina,
  (SELECT count(*) FROM group_members)::int AS members,
  (SELECT count(*) FROM recipes WHERE group_id IS NOT NULL)::int AS recipes_group,
  (SELECT count(*) FROM uploads)::int AS uploads,
  (SELECT coalesce(sum(bytes), 0) FROM uploads)::bigint::text AS upload_bytes,
  (SELECT count(*) FROM app_migrations)::int AS app_migrations,
  (SELECT md5(string_agg(m.group_id || ':' || m.user_id || ':' || m.role, ',' ORDER BY m.user_id)) FROM group_members m) AS members_md5`;
const VIS_CHECK = `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'recipes_visibility_check'`;

/** Jen D1 část migrace (stav před D2: bez převodu viditelnosti a bez zámku MIGRACE_D2). */
async function d1(c: PoolClient, opts: { uploadDir?: string } = {}) {
  await migrateD1Schema(c);
  return migrateD1Data(c, opts);
}

async function resetD1(c: PoolClient) {
  await c.query(`DELETE FROM app_migrations WHERE name = ANY($1::text[])`, [[MIGRACE_RODINA, MIGRACE_D2]]);
  await c.query(`UPDATE recipes SET group_id = NULL WHERE group_id IS NOT NULL`);
  await c.query(`DELETE FROM uploads`);
  await c.query(`DELETE FROM groups`);
}

async function insertUser(c: PoolClient, uname: string, isAdmin: boolean): Promise<string> {
  const id = randomUUID();
  await c.query(
    `INSERT INTO "user" (id, name, email, email_verified, username, display_username, is_admin)
     VALUES ($1, $2, $3, true, $2, $2, $4)`,
    [id, uname, `${uname}@recepty.local`, isAdmin]
  );
  return id;
}

async function main() {
  const c = await pool.connect();
  const uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), "recepty-model-"));
  try {
    await c.query("BEGIN");
    // tx-local drizzle (výrazy z src/lib/rodina.ts jako v API)
    const tx = drizzle(c, { schema });

    console.log("== Příprava: stav jako na produkci (v transakci, na konci ROLLBACK)");
    await migrateAppka(c); // schéma D1 musí existovat (na testovací DB už je, tohle je jen pojistka)
    await resetD1(c);
    const lenka = await insertUser(c, `t_model_vlastnik_${Date.now()}`, false);
    const adam = await insertUser(c, `t_model_admin_${Date.now()}`, true);
    await c.query(`UPDATE recipes SET user_id = $1`, [lenka]);
    // jeden soukromý recept vlastníka (dostane group_id, protože patří členovi; visibility zůstane)
    await c.query(
      `INSERT INTO recipes (title, ingredients, instructions, photo_key, user_id, visibility)
       VALUES ('Test model: soukromý', '[]'::jsonb, 'x', $1, $2, 'private')`,
      [`${randomUUID()}.webp`, lenka]
    );
    // jedna variace s fotkou
    const someRecipe = await one<{ id: number }>(c, `SELECT id FROM recipes ORDER BY id LIMIT 1`);
    const varKey = `${randomUUID()}.webp`;
    await c.query(
      `INSERT INTO recipe_variations (recipe_id, name, description, photo_key, created_by) VALUES ($1, 'Test model', 'x', $2, $3)`,
      [someRecipe.id, varKey, adam]
    );
    // soubory: první 3 fotky receptů + fotka variace (s náhledem), zbytek chybí
    await fs.mkdir(path.join(uploadDir, "thumb"));
    const keys = (await c.query<{ photo_key: string }>(`SELECT DISTINCT photo_key FROM recipes ORDER BY photo_key LIMIT 3`)).rows.map((r) => r.photo_key);
    let expectBytes = 0;
    for (const [i, k] of [...keys, varKey].entries()) {
      await fs.writeFile(path.join(uploadDir, k), Buffer.alloc(1000 + i));
      await fs.writeFile(path.join(uploadDir, "thumb", k), Buffer.alloc(100));
      expectBytes += 1100 + i;
    }
    const totalKeys = Number((await one<{ n: string }>(c, `SELECT count(DISTINCT k) AS n FROM (SELECT photo_key k FROM recipes UNION SELECT photo_key FROM recipe_variations WHERE photo_key IS NOT NULL) x`)).n);
    const nUsers = Number((await one<{ n: string }>(c, `SELECT count(*) AS n FROM "user"`)).n);
    const nRecipes = Number((await one<{ n: string }>(c, `SELECT count(*) AS n FROM recipes`)).n);
    const md5Before = (await one<{ h: string }>(c, RECIPES_MD5)).h;
    const visBefore = (await one<{ def: string }>(c, VIS_CHECK)).def;

    console.log("== Migrace 1×");
    const s1 = await d1(c, { uploadDir });
    eq("Rodina: krok proběhl", s1.rodina, "hotovo");
    eq("členů = všechny účty", s1.clenove, nUsers);
    eq("receptů se skupinou = všechny", s1.receptySkupinou, nRecipes);
    eq("uploads nově = soubory na disku", s1.uploadsNove, 4);
    eq("uploads: chybějící soubory spočítané", s1.uploadsChybiSoubor, totalKeys - 4);
    const st1 = await one<Record<string, unknown>>(c, D1_STATE);
    eq("jedna skupina Rodina", [st1.groups, st1.rodina], [1, 1]);
    eq("velikost uploads = plná + náhled", st1.upload_bytes, String(expectBytes));
    const fam = await one<{ id: number; name: string; created_by: string }>(c, `SELECT id, name, created_by FROM groups WHERE legacy_family`);
    eq("Rodina: jméno a zakladatel = vlastník receptů", [fam.name, fam.created_by === lenka], ["Rodina", true]);
    eq("role vlastníka receptů", (await one<{ role: string }>(c, `SELECT role FROM group_members WHERE user_id = $1`, [lenka])).role, "owner");
    eq("role admina", (await one<{ role: string }>(c, `SELECT role FROM group_members WHERE user_id = $1`, [adam])).role, "admin");
    eq("ostatní účty admin, owner právě jeden", (await one<{ o: number; a: number }>(c, `SELECT count(*) FILTER (WHERE role='owner')::int o, count(*) FILTER (WHERE role='admin')::int a FROM group_members`)), { o: 1, a: nUsers - 1 });
    eq("všechny recepty mají group_id Rodiny", Number((await one<{ n: string }>(c, `SELECT count(*) n FROM recipes WHERE group_id IS DISTINCT FROM $1`, [fam.id])).n), 0);
    eq("soukromý recept zůstal soukromý", (await one<{ v: string }>(c, `SELECT visibility v FROM recipes WHERE title = 'Test model: soukromý'`)).v, "private");
    eq("uploads variace: vlastník = autor variace", (await one<{ u: string }>(c, `SELECT user_id u FROM uploads WHERE key = $1`, [varKey])).u === adam, true);
    eq("recepty beze změny kromě group_id (md5)", (await one<{ h: string }>(c, RECIPES_MD5)).h, md5Before);
    eq("CHECK recipes_visibility_check beze změny", (await one<{ def: string }>(c, VIS_CHECK)).def, visBefore);
    eq("app_migrations zapsáno", (await one<{ n: string }>(c, `SELECT count(*) n FROM app_migrations WHERE name = $1`, [MIGRACE_RODINA])).n, "1");

    console.log("== Migrace 2× (idempotence)");
    const s2 = await d1(c, { uploadDir });
    eq("Rodina: už bylo", s2.rodina, "uz-bylo");
    eq("nic nového", [s2.clenove, s2.receptySkupinou, s2.doplnenoReceptu, s2.uploadsNove], [0, 0, 0, 0]);
    eq("stav D1 stejný jako po 1. běhu", await one(c, D1_STATE), st1);
    eq("recepty pořád beze změny (md5)", (await one<{ h: string }>(c, RECIPES_MD5)).h, md5Before);

    console.log("== Nový recept a nový účet (kód aplikace, výrazy z src/lib/rodina.ts)");
    const [r1] = await tx.insert(schema.recipes).values({
      title: "Test model: nový", ingredients: [], instructions: "x", photo_key: `${randomUUID()}.webp`,
      user_id: lenka, visibility: "public", group_id: familyGroupIdFor(lenka),
    }).returning({ id: schema.recipes.id, group_id: schema.recipes.group_id, visibility: schema.recipes.visibility });
    eq("nový recept člena: group_id Rodiny, visibility beze změny", [r1.group_id, r1.visibility], [fam.id, "public"]);
    const cizi = await insertUser(c, `t_model_cizi_${Date.now()}`, false);
    const [r2] = await tx.insert(schema.recipes).values({
      title: "Test model: cizí", ingredients: [], instructions: "x", photo_key: `${randomUUID()}.webp`,
      user_id: cizi, visibility: "private", group_id: familyGroupIdFor(cizi),
    }).returning({ group_id: schema.recipes.group_id });
    eq("nový recept nečlena: group_id NULL", r2.group_id, null);
    await tx.execute(addToFamilySql(cizi, "member"));
    await tx.execute(addToFamilySql(cizi, "admin"));
    eq("addToFamilySql: člen jednou, role member", (await c.query(`SELECT role FROM group_members WHERE user_id = $1`, [cizi])).rows, [{ role: "member" }]);
    const s3 = await d1(c, { uploadDir });
    eq("opakovaný krok doplní recept nového člena", s3.doplnenoReceptu, 1);

    console.log("== Předpoklady");
    await c.query("SAVEPOINT vic_vlastniku");
    await resetD1(c);
    let err = "";
    try {
      await d1(c, { uploadDir });
    } catch (e) {
      err = e instanceof Error ? e.message : String(e);
    }
    check("víc vlastníků receptů → chyba", /vlastník/.test(err), err || "bez chyby");
    await c.query("ROLLBACK TO SAVEPOINT vic_vlastniku");

    await c.query("SAVEPOINT prazdna");
    await resetD1(c);
    await c.query(`DELETE FROM "user"`);
    const s4 = await d1(c, { uploadDir });
    eq("bez účtů: krok přeskočen", s4.rodina, "preskoceno");
    eq("bez účtů: nic nezapsáno", [(await one(c, `SELECT count(*)::int n FROM groups`)), (await one(c, `SELECT count(*)::int n FROM app_migrations WHERE name = $1`, [MIGRACE_RODINA]))], [{ n: 0 }, { n: 0 }]);
    await c.query("ROLLBACK TO SAVEPOINT prazdna");
  } finally {
    await c.query("ROLLBACK").catch(() => {});
    c.release();
    await pool.end();
    await fs.rm(uploadDir, { recursive: true, force: true });
  }
  console.log(`\n${pass} ok, ${fail} chyb`);
  if (fail > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
