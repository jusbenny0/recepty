/** node --env-file=.env.test --import tsx scripts/test-slozky.ts [--bez-db] */
import "./test-guard";
import { execFileSync } from "node:child_process";
import { pool } from "../src/db";
import { computeRecipeAccess, loadRecipeAccess } from "../src/lib/recipe-access";
import { deleteAccountWithRecipes } from "../src/lib/ucet-smazani";
import { sestavitExport } from "../src/lib/ucet-export";
import { deletePhotoFile, getPhotoBuffer, processAndSavePhoto } from "../src/lib/photos";
import { hashToken } from "../src/lib/skupiny";
import { migrateCollections } from "../src/scripts/migrate-appka";
import { bezpecnyNavrat } from "../src/lib/navrat";

let passed = 0;
function check(name: string, ok: boolean) {
  if (!ok) throw new Error(`Selhalo: ${name}`);
  passed++;
  console.log(`  ok   ${name}`);
}

function permissions() {
  const r = { user_id: "owner", visibility: "group", group_id: 1, deleted_at: null };
  const viewer = { id: "guest" };
  const guest = computeRecipeAccess(r, viewer, false, null, true);
  check("host vidí skupinový recept", guest.canView && guest.viaCollectionOnly && !guest.isGroupMember);
  check("host nespravuje", !guest.canEdit && !guest.canDelete && !guest.canChangeVisibility && !guest.canManageEditors);
  check("host nevidí editory ani nesdílí", !guest.canSeeEditors && !guest.canCopy && !guest.canShare);
  check("soukromý recept", computeRecipeAccess({ ...r, visibility: "private" }, viewer, false, "owner", true).viaCollectionOnly);
  check("bez složky", !computeRecipeAccess(r, viewer, false).canView);
  check("bez přihlášení", !computeRecipeAccess(r, null, false, null, true).canView);
  check("Koš", !computeRecipeAccess({ ...r, deleted_at: new Date() }, viewer, false, null, true).canView);
  const member = computeRecipeAccess(r, viewer, false, "member", true);
  check("člen dál kopíruje a sdílí", member.canCopy && member.canShare && !member.viaCollectionOnly);
  check("správce skupiny", computeRecipeAccess(r, viewer, false, "admin", true).canEdit);
  const editor = computeRecipeAccess(r, viewer, true, null, true);
  check("editor dál upravuje", editor.canEdit && editor.canSeeEditors && !editor.canDelete && !editor.canShare);
  check("vlastník", computeRecipeAccess(r, { id: "owner" }, false, null, true).canDelete);
  check("admin", computeRecipeAccess(r, { ...viewer, isAdmin: true }, false, null, true).canManageEditors);
  const url = "/slozka-pozvanka/" + "a".repeat(43);
  check("návrat z přihlášení", bezpecnyNavrat(url) === url && !bezpecnyNavrat(url + "/x") && !bezpecnyNavrat("/" + url));
}

const base = process.env.TEST_BASE_URL || `http://localhost:${process.env.TEST_PORT || 3011}`;
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base)) throw new Error("Test potřebuje místní server.");
type User = { id: string; username: string; password: string };
type Fixture = {
  users: Record<"a" | "b" | "c" | "cizi", User>;
  group_id: number;
  recipes: Record<string, { id: number; photo_key: string }>;
};
function fixture(action: string) {
  return execFileSync("node", ["--env-file=.env.test", "--import", "tsx", "scripts/test-fixtures.ts", action, "slozky"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
}
async function login({ username, password }: User) {
  const res = await fetch(base + "/api/auth/sign-in/username", {
    method: "POST", headers: { "Content-Type": "application/json", Origin: base }, body: JSON.stringify({ username, password }),
  });
  const cookie = res.headers.getSetCookie().map(s => s.split(";")[0]).join("; ");
  if (!cookie || !res.ok) throw new Error(`Přihlášení selhalo (${res.status}).`);
  return (path: string, method = "GET", data?: unknown) => fetch(base + path, {
    method, redirect: "manual", headers: { Cookie: cookie, Origin: base, "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
}
type Call = Awaited<ReturnType<typeof login>>;

async function integration() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await migrateCollections(client);
    await migrateCollections(client);
    check("migrace dvakrát", true);
  } finally {
    await client.query("ROLLBACK");
    client.release();
  }
  const f: Fixture = JSON.parse(fixture("setup"));
  const { a, b, c, cizi: guest } = f.users;
  await pool.query("DELETE FROM group_members WHERE group_id = $1 AND user_id = $2", [f.group_id, c.id]);
  const owner = await login(a);
  const member = await login(b);
  const other = await login(c);
  const host = await login(guest);
  const { svickova: r, gulas, soukromy_b: priv } = f.recipes;
  const title = "SlozkyJedinecnyNazev";
  const recipe = `/api/recipes/${r.id}`;
  await pool.query("UPDATE recipes SET title = $2 WHERE id = $1", [r.id, title]);
  const source = await getPhotoBuffer(r.photo_key);
  if (!source) throw new Error("Chybí fotka sady.");
  const extra = await processAndSavePhoto(source);
  await pool.query("INSERT INTO recipe_photos(recipe_id, photo_key) VALUES ($1, $2)", [r.id, extra]);
  const variation = await processAndSavePhoto(source);
  try {
    await pool.query("INSERT INTO recipe_variations(recipe_id, name, description, photo_key) VALUES ($1,'Test','Test',$2)", [r.id, variation]);
    const create = async (call: Call) => {
      const res = await call("/api/slozky", "POST", { name: "Test složek" });
      check("založení", res.status === 201);
      return (await res.json()).id as number;
    };
    const id = await create(owner);
    const folder = `/api/slozky/${id}`;
    const patch = (data: unknown, call = owner) => call(folder, "PATCH", data);
    const link = async (accessDays: number | null, maxUses = 1, url = folder) => {
      const res = await owner(url + "/pozvanky", "POST", { accessDays, maxUses });
      check("vytvoření odkazu", res.status === 201);
      const inv = await res.json();
      const path = new URL(inv.odkaz).pathname;
      return { id: inv.id as number, path, token: path.split("/").pop()!, accept: (who: Call) => who(`/api${path}/prijmout`, "POST") };
    };
    const add = (recipeId: number, call = owner) => patch({ action: "add", recipeId }, call);
    check("vlastní recept", (await add(r.id)).ok);
    check("cizí recept nelze přidat", (await add(priv.id)).status === 404);
    check("další vlastní recept", (await add(gulas.id)).ok);
    check("změna pořadí", (await patch({ recipeId: gulas.id, action: "up" })).ok);
    check("pořadí karet", (await (await owner(folder)).json()).recipes[0].id === gulas.id);
    check("odebrání", (await patch({ recipeId: gulas.id, action: "remove" })).ok);
    check("správa cizí složky", (await patch({ name: "Jiné" }, other)).status === 404 && (await other(folder, "DELETE")).status === 404);
    check("neplatná délka", (await owner(folder + "/pozvanky", "POST", { accessDays: -1 })).status === 400);
    const invite = await link(30);
    const stored = (await pool.query("SELECT * FROM collection_invites WHERE id = $1", [invite.id])).rows[0];
    check("jen otisk", stored.token_hash === hashToken(invite.token) && !JSON.stringify(stored).includes(invite.token));
    const anon = await fetch(base + invite.path, { redirect: "manual" });
    check("pozvánka vede na přihlášení s návratem", anon.status === 307 && new URL(anon.headers.get("location")!).searchParams.get("navrat") === invite.path);
    check("náhled nemění přístup", (await host(invite.path)).ok && (await host(folder)).status === 404);
    check("přijetí", (await invite.accept(host)).ok);
    check("vyčerpáno", (await invite.accept(other)).status === 404);
    const access = async () => (await pool.query(
      `SELECT added_by, expires_at, round(extract(epoch FROM expires_at - now()) / 86400) AS days
       FROM collection_access WHERE collection_id = $1 AND user_id = $2`, [id, guest.id])).rows[0];
    const first = await access();
    check("30 dní od přijetí a kdo přidal", Number(first.days) === 30 && first.added_by === a.id);
    check("kratší nezkrátí", (await (await link(1)).accept(host)).ok && +first.expires_at === +(await access()).expires_at);
    check("delší prodlouží", (await (await link(40)).accept(host)).ok && Number((await access()).days) === 40);
    check("bez konce vítězí", (await (await link(null)).accept(host)).ok && (await (await link(1)).accept(host)).ok && (await access()).expires_at === null);
    const revoked = await link(2);
    check("zrušení", (await owner(folder + "/pozvanky?id=" + revoked.id, "DELETE")).ok && (await revoked.accept(other)).status === 404);
    const old = await link(2);
    await pool.query("UPDATE collection_invites SET expires_at = now() WHERE id = $1", [old.id]);
    check("prošlý odkaz", (await old.accept(other)).status === 404);

    const denied = [
      ["PATCH", ""], ["DELETE", ""], ["POST", "/share"], ["DELETE", "/share"], ["POST", "/copy"],
      ["GET", "/editors"], ["POST", "/editors"], ["DELETE", "/editors"], ["POST", "/photos"],
      ["POST", "/variations"], ["PATCH", "/variations/1"], ["DELETE", "/variations/1"],
      ["GET", "/notes"], ["POST", "/notes"], ["PATCH", "/notes/1"], ["DELETE", "/notes/1"],
    ];
    async function invisible(who: Call) {
      for (const [method, suffix] of [...denied, ["GET", ""], ["GET", "/variations"], ["POST", "/decision"],
        ["POST", "/favorite"], ["GET", "/favorite"], ["DELETE", "/favorite"]]) {
        const res = await who(recipe + suffix, method, method === "POST" ? { decision: "cook" } : undefined);
        check(`bez přístupu ${method} ${suffix} (${res.status})`, res.status === 404);
      }
      for (const key of [r.photo_key, extra, variation]) {
        for (const size of ["", "?thumb"]) check("fotka 404", (await who(`/api/photos/${key}${size}`)).status === 404);
      }
      for (const path of ["/recepty", "/api/recipes", "/api/recipes?q=" + title, "/api/recipes?favorite=1",
        "/api/history", "/api/swipe?scope=all", "/api/recipes/match?have=cibule"]) {
        const res = await who(path);
        check(`bez názvu ${path}`, res.ok && !(await res.text()).includes(title));
      }
      for (const path of [`/recepty/${r.id}`, `/recepty/${r.id}/upravit`]) {
        const res = await who(path);
        const html = await res.text();
        check(`nenalezeno včetně metadat a tisku ${path}`, (res.status === 404 || html.includes("NEXT_HTTP_ERROR_FALLBACK;404")) && !html.includes(title));
      }
      check("náhodný recept", (await who("/api/recipes/random")).status === 404);
      check("web nelosuje", (await who("/recepty/nahodny")).headers.get("location")?.endsWith("/recepty") === true);
      check("složka přes API", (await who(folder)).status === 404);
    }
    await invisible(other);
    check("cizí účet nevidí složku", !(await (await other(`/slozky/${id}`)).text()).includes(title));
    check("host nespravuje", (await patch({ name: "Jiné" }, host)).status === 404);
    check("host nezve", (await host(folder + "/pozvanky", "POST", {})).status === 404);
    check("host nemá data správy", (await (await host(folder)).json()).management === null);
    check("vlastník vytvoří veřejný odkaz", (await owner(recipe + "/share", "POST")).ok);
    check("editor přidán", (await owner(recipe + "/editors", "POST", { user_id: b.id })).ok);
    const detail = await (await host(recipe)).json();
    check("host bez editorů, úprav a odkazu", detail.id === r.id && !detail.can_edit && !detail.can_delete && detail.editors.length === 0 && detail.share === null);
    const html = await (await host(`/recepty/${r.id}`)).text();
    check("detail hosta", html.includes(title) && !/Uložit kopii|Sdílet recept|Upravit recept|Smazat recept|Upravují také/.test(html));
    for (const [method, suffix] of denied) check(`host ${method} ${suffix}`, (await host(recipe + suffix, method)).status === 403);
    for (const key of [r.photo_key, extra, variation]) {
      const photo = await host(`/api/photos/${key}`);
      check("fotka bez ukládání", photo.ok && !!photo.headers.get("cache-control")?.includes("no-store"));
    }
    check("vyhledání", (await (await host("/api/recipes?q=" + title)).text()).includes(title));
    check("losování", (await (await host("/api/recipes/random")).json()).recipe.id === r.id);
    check("oblíbené", (await host(recipe + "/favorite", "POST", { is_favorite: true })).ok);
    const cook = await (await host(recipe + "/decision", "POST", { decision: "cook" })).json();
    check("vaření a historie", !!cook.id && (await (await host("/api/history")).text()).includes(title));
    check("export s přístupem", JSON.stringify((await sestavitExport(guest.id)).data).includes(title));

    await pool.query("UPDATE collection_access SET expires_at = now() WHERE collection_id = $1", [id]);
    await invisible(host);
    check("nelze vrátit vaření", (await host(`/api/decisions/${cook.id}`, "DELETE")).status === 404);
    const expired = await (await host(`/slozky/${id}`)).text();
    check("vypršení bez receptů", expired.includes("Přístup do této složky skončil.") && !expired.includes(title));
    const exported = await sestavitExport(guest.id);
    check("export po vypršení", !JSON.stringify(exported).includes(title) && !exported.fotky.includes(r.photo_key));
    check("obnovení přístupu správcem", (await patch({ userId: guest.id, expires_at: null })).ok);
    await pool.query("UPDATE collections SET available_from = now() + interval '1 day' WHERE id = $1", [id]);
    check("budoucí začátek", (await host(folder)).status === 404 && (await host(recipe)).status === 404);
    await pool.query("UPDATE collections SET available_from = NULL, available_until = now() WHERE id = $1", [id]);
    check("konec složky", (await host(folder)).status === 404 && (await host(recipe)).status === 404);

    const second = `/api/slozky/${await create(owner)}`;
    check("stejný recept ve druhé složce", (await owner(second, "PATCH", { action: "add", recipeId: r.id })).ok);
    const single = await link(10, 1, second);
    const results = await Promise.all([single.accept(member), single.accept(other)]);
    check("souběh jednorázového odkazu", results.filter(res => res.ok).length === 1);
    check("jiná složka stačí", (await (await link(5, 2, second)).accept(host)).ok && (await host(recipe)).ok);
    check("smazání složky neruší recept", (await owner(second, "DELETE")).ok && (await host(recipe)).status === 404 && (await owner(recipe)).ok);
    check("skupina se nezměnila", (await loadRecipeAccess(r.id, b))?.recipe.group_id === f.group_id);
    check("obnovení dostupnosti", (await patch({ available_until: null })).ok);
    check("člen přijme pozvánku", (await (await link(3)).accept(member)).ok);
    const rights = (await loadRecipeAccess(r.id, b))!.access;
    check("editor a člen má vyšší práva", rights.canEdit && rights.canSeeEditors && rights.canShare && rights.canCopy);
    await pool.query('UPDATE "user" SET is_admin = true WHERE id = $1', [c.id]);
    check("admin přidá cizí soukromý recept", (await add(priv.id, other)).ok && (await host(`/api/recipes/${priv.id}`)).ok);
    await pool.query("UPDATE recipes SET deleted_at = now() WHERE id = $1", [r.id]);
    check("Koš pro hosta", (await host(recipe)).status === 404 && (await host("/api/photos/" + r.photo_key)).status === 404);
    check("Koš ve složce", !(await (await host(folder)).text()).includes(title) && !(await (await owner(folder)).text()).includes(title));
    check("odebrání hosta", (await patch({ userId: guest.id, remove: true })).ok && (await host(folder)).status === 404);
    check("nový přístup", (await (await link(null)).accept(host)).ok);
    const own = await create(host);
    await deleteAccountWithRecipes(guest.id);
    check("zánik složky s účtem", !(await pool.query("SELECT 1 FROM collections WHERE id = $1", [own])).rowCount);
    check("zánik přístupu s účtem", !(await pool.query("SELECT 1 FROM collection_access WHERE user_id = $1", [guest.id])).rowCount);
  } finally {
    await deletePhotoFile(variation);
  }
}

async function main() {
  permissions();
  if (!process.argv.includes("--bez-db")) {
    try { await integration(); } finally { fixture("cleanup"); }
  }
  console.log(`Složky: ${passed} prošlo, 0 selhalo.`);
}

main().catch(err => {
  console.error(err instanceof Error ? err.message : "Chyba testu.");
  process.exitCode = 1;
}).finally(() => pool.end());
