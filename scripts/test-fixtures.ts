/**
 * Testovací data pro scripts/test-bearer.sh a scripts/test-api.sh.
 * Běží jen proti lokální testovací DB (pojistka scripts/test-guard.ts).
 *
 *   node --env-file=.env.test --import tsx scripts/test-fixtures.ts setup <sada> [bez-skupiny]   → JSON na stdout
 *   node --env-file=.env.test --import tsx scripts/test-fixtures.ts cleanup <sada>
 *   node --env-file=.env.test --import tsx scripts/test-fixtures.ts sql "<SELECT …>" → JSON řádky
 *   node --env-file=.env.test --import tsx scripts/test-fixtures.ts img <soubor.jpg>   → testovací fotka
 *   node --env-file=.env.test --import tsx scripts/test-fixtures.ts drz <prefix> "<zámek>" ["<SQL>"]
 *       drží transakci se zámkem (ohlásí <prefix>.ready), po vzniku <prefix>.go provede SQL a potvrdí (testy souběhu)
 *
 * Sada `<sada>` založí účty t_<sada>_a, t_<sada>_b, t_<sada>_c (běžné), t_<sada>_zmena
 * (mustChangePassword) a t_<sada>_cizi (mimo skupinu) a pár receptů (oběd s hovězím, polévka, soukromý recept účtu B).
 * D2: a, b, c a zmena jsou ve skupině „Test <sada>“ (a = owner, ostatní member) a „sdílené“ recepty A mají
 * visibility 'group' v této skupině (dřív 'public' = všichni přihlášení). S `bez-skupiny` se skupina nezaloží a sdílené
 * recepty jsou 'private' bez group_id (stav účtů mimo skupinu, test-model.sh).
 * Úklid smaže právě tyhle účty, skupinu sady, jejich recepty (včetně souborů fotek) a vše, co na ně visí.
 */
import "./test-guard";
import { randomUUID, randomBytes } from "crypto";
import sharp from "sharp";
import { hashPassword } from "@better-auth/utils/password";
import { like, inArray } from "drizzle-orm";
import { db, pool } from "../src/db";
import * as schema from "../src/db/schema";
import { processAndSavePhoto, deletePhotoFile } from "../src/lib/photos";
import { parseIngredientsText } from "../src/lib/ingredients";

type Owner = "a" | "b";
interface FixtureRecipe {
  key: string;
  title: string;
  tags: string[];
  owner: Owner;
  /** "shared" = skupina sady ('group'), bez skupiny 'private' */
  visibility: "shared" | "private";
  ingredients: string;
}

const RECIPES: FixtureRecipe[] = [
  { key: "svickova", title: "Test: svíčková", tags: ["obed", "maso", "nedele"], owner: "a", visibility: "shared",
    ingredients: "1 kg hovězí zadní\n250 ml smetana ke šlehání\n2 ks mrkev\n1 ks cibule" },
  { key: "gulas", title: "Test: hovězí guláš", tags: ["obed", "maso"], owner: "a", visibility: "shared",
    ingredients: "800 g hovězí plec\n3 ks cibule\n2 lžíce sladká paprika" },
  { key: "bramborak", title: "Test: bramboráky", tags: ["obed", "bezmasa"], owner: "a", visibility: "shared",
    ingredients: "1 kg brambory\n2 ks vejce\n3 stroužky česnek\n3 lžíce hladká mouka" },
  { key: "kure", title: "Test: kuře na paprice", tags: ["obed", "maso"], owner: "a", visibility: "shared",
    ingredients: "1 ks kuře\n200 ml smetana\n1 lžíce sladká paprika\n1 ks cibule" },
  { key: "cesnecka", title: "Test: česnečka", tags: ["polevka"], owner: "a", visibility: "shared",
    ingredients: "6 stroužky česnek\n4 ks brambory\n1 l voda" },
  { key: "soukromy_b", title: "Test: soukromý oběd B", tags: ["obed"], owner: "b", visibility: "private",
    ingredients: "500 g hovězí zadní\n1 ks cibule" },
];

async function makePhoto(seed: number): Promise<string> {
  const buf = await sharp({
    create: { width: 320, height: 240, channels: 3, background: { r: 120 + (seed * 17) % 120, g: 80, b: 60 } },
  }).jpeg().toBuffer();
  return processAndSavePhoto(buf);
}

async function createUser(uname: string, opts: { mustChangePassword: boolean }) {
  const id = randomUUID();
  const password = `t-${randomBytes(9).toString("base64url")}`;
  const now = new Date();
  await db.insert(schema.user).values({
    id,
    name: uname,
    email: `${uname}@recepty.local`,
    emailVerified: true,
    username: uname,
    displayUsername: uname,
    isAdmin: false,
    mustChangePassword: opts.mustChangePassword,
    createdAt: now,
    updatedAt: now,
  });
  await db.insert(schema.account).values({
    id: randomUUID(),
    accountId: id,
    providerId: "credential",
    userId: id,
    password: await hashPassword(password),
    createdAt: now,
    updatedAt: now,
  });
  return { id, username: uname, password };
}

function groupNameOf(set: string) {
  return `Test ${set}`;
}

async function cleanup(set: string) {
  await pool.query(`DELETE FROM groups WHERE name = $1 AND NOT legacy_family`, [groupNameOf(set)]);
  const users = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(like(schema.user.username, `t_${set}_%`));
  const ids = users.map((u) => u.id);
  if (ids.length === 0) return 0;
  const owned = await db
    .select({ id: schema.recipes.id, photo_key: schema.recipes.photo_key })
    .from(schema.recipes)
    .where(inArray(schema.recipes.user_id, ids));
  if (owned.length > 0) {
    const extras = await db
      .select({ photo_key: schema.recipePhotos.photo_key })
      .from(schema.recipePhotos)
      .where(inArray(schema.recipePhotos.recipe_id, owned.map((r) => r.id)));
    for (const r of extras) await deletePhotoFile(r.photo_key).catch(() => {});
    await db.delete(schema.recipes).where(inArray(schema.recipes.id, owned.map((r) => r.id)));
    for (const r of owned) await deletePhotoFile(r.photo_key).catch(() => {});
  }
  await db.delete(schema.user).where(inArray(schema.user.id, ids));
  return ids.length;
}

async function setup(set: string, opts: { group: boolean }) {
  if (!/^[a-z0-9]+$/.test(set)) throw new Error("Jméno sady: jen a-z a 0-9.");
  await cleanup(set);
  const a = await createUser(`t_${set}_a`, { mustChangePassword: false });
  const b = await createUser(`t_${set}_b`, { mustChangePassword: false });
  const c = await createUser(`t_${set}_c`, { mustChangePassword: false });
  const zmena = await createUser(`t_${set}_zmena`, { mustChangePassword: true });
  const cizi = await createUser(`t_${set}_cizi`, { mustChangePassword: false });
  let groupId: number | null = null;
  if (opts.group) {
    const g = await pool.query<{ id: number }>(`INSERT INTO groups (name, created_by) VALUES ($1, $2) RETURNING id`, [groupNameOf(set), a.id]);
    groupId = g.rows[0].id;
    await pool.query(
      `INSERT INTO group_members (group_id, user_id, role)
       SELECT $1, u, CASE WHEN u = $2 THEN 'owner' ELSE 'member' END FROM unnest($3::text[]) AS u`,
      [groupId, a.id, [a.id, b.id, c.id, zmena.id]]
    );
  }
  const recipes: Record<string, { id: number; photo_key: string }> = {};
  let i = 0;
  for (const r of RECIPES) {
    const photo_key = await makePhoto(i++);
    const [row] = await db
      .insert(schema.recipes)
      .values({
        title: r.title,
        description: `Testovací recept (${set})`,
        ingredients: parseIngredientsText(r.ingredients),
        instructions: "Uvařit.\nPodávat.",
        photo_key,
        // „tfix“: testy, které potřebují jen fixture recepty (i když DB obsahuje seed), volají tag=tfix
        tags: [...r.tags, "tfix"],
        servings: 4,
        user_id: r.owner === "a" ? a.id : b.id,
        visibility: r.visibility === "shared" && groupId !== null ? "group" : "private",
        group_id: groupId,
      })
      .returning({ id: schema.recipes.id });
    recipes[r.key] = { id: row.id, photo_key };
  }
  return { users: { a, b, c, zmena, cizi }, recipes, group_id: groupId };
}

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  try {
    if (cmd === "setup" && arg) {
      console.log(JSON.stringify(await setup(arg, { group: process.argv[4] !== "bez-skupiny" })));
    } else if (cmd === "cleanup" && arg) {
      const n = await cleanup(arg);
      console.error(`Uklizeno účtů: ${n}`);
    } else if (cmd === "img" && arg) {
      // malá testovací fotka JPEG do souboru (pro nahrávání v test-api.sh)
      const buf = await sharp({ create: { width: 640, height: 480, channels: 3, background: { r: 40, g: 120, b: 80 } } }).jpeg().toBuffer();
      (await import("fs")).writeFileSync(arg, buf);
    } else if (cmd === "drz" && arg) {
      const fs = await import("fs");
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        await c.query(process.argv[4]);
        fs.writeFileSync(`${arg}.ready`, "");
        for (let i = 0; i < 600 && !fs.existsSync(`${arg}.go`); i++) await new Promise((r) => setTimeout(r, 100));
        if (process.argv[5]) await c.query(process.argv[5]);
        await c.query("COMMIT");
      } finally {
        c.release(true);
      }
    } else if (cmd === "sql" && arg) {
      const res = await pool.query(arg);
      console.log(JSON.stringify(res.rows));
    } else {
      console.error("Použití: test-fixtures.ts setup|cleanup <sada> | sql \"<dotaz>\"");
      process.exitCode = 1;
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
