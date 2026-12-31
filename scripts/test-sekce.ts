/** node --env-file=.env.test --import tsx scripts/test-sekce.ts [--bez-db] */
import "./test-guard";
import { execFileSync } from "node:child_process";
import { pool } from "../src/db";
import { computeRecipeAccess, loadRecipeAccess } from "../src/lib/recipe-access";
import { deleteAccountWithRecipes } from "../src/lib/ucet-smazani";
import { exportZip, sestavitExport } from "../src/lib/ucet-export";
import { deletePhotoFile, getPhotoBuffer, processAndSavePhoto } from "../src/lib/photos";
import { visibleSections, type Tag } from "../src/lib/stitky";
import { acceptCollectionInvite } from "../src/lib/sekce";
import { recordDecision } from "../src/lib/cooking";
import { parseTag } from "../src/lib/appka-api";
import { kontrolaTextuReceptu } from "../src/lib/kvoty";
import { zeSnimku } from "../src/lib/recipe-editors";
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
  const long = "x".repeat(80);
  check("filtr přijme celý štítek", parseTag(new URLSearchParams({tag:long}),"obed")===long);
  check("recept odmítne delší klíč", !!kontrolaTextuReceptu({tags:[long+"x"]}));
  const viewer = { id: "guest" };
  const guest = computeRecipeAccess(r, viewer, false, null, true);
  check("host vidí skupinový recept", guest.canView && guest.viaCollectionOnly && !guest.isGroupMember);
  check("host nespravuje", !guest.canEdit && !guest.canDelete && !guest.canChangeVisibility && !guest.canManageEditors);
  check("host nevidí editory ani nesdílí", !guest.canSeeEditors && !guest.canCopy && !guest.canShare);
  check("Jen já má přednost", !computeRecipeAccess({ ...r, visibility: "private" }, viewer, false, "owner", true).canView);
  check("bez skupiny je soukromý", !computeRecipeAccess({ ...r, group_id:null }, viewer, false, null, true).canView);
  check("bez sekce", !computeRecipeAccess(r, viewer, false).canView);
  check("bez přihlášení", !computeRecipeAccess(r, null, false, null, true).canView);
  check("Koš", !computeRecipeAccess({ ...r, deleted_at: new Date() }, viewer, false, null, true).canView);
  const member = computeRecipeAccess(r, viewer, false, "member", true);
  check("člen dál kopíruje a sdílí", member.canCopy && member.canShare && !member.viaCollectionOnly);
  check("správce skupiny", computeRecipeAccess(r, viewer, false, "admin", true).canEdit);
  const editor = computeRecipeAccess(r, viewer, true, null, true);
  check("editor dál upravuje", editor.canEdit && editor.canSeeEditors && !editor.canDelete && !editor.canShare);
  check("vlastník", computeRecipeAccess(r, { id: "owner" }, false, null, true).canDelete);
  check("admin", computeRecipeAccess(r, { ...viewer, isAdmin: true }, false, null, true).canManageEditors);
  const url = "/sekce-pozvanka/" + "a".repeat(43);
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
  return execFileSync("node", ["--env-file=.env.test", "--import", "tsx", "scripts/test-fixtures.ts", action, "sekce"],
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
  const f: Fixture = JSON.parse(fixture("setup"));
  const { a, b, c, cizi: guest } = f.users;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Stav staršího receptu před zavedením katalogu. Změny zůstanou v testovací transakci.
    await client.query("ALTER TABLE recipes DISABLE TRIGGER register_recipe_tags");
    await client.query("UPDATE recipes SET tags=ARRAY[NULL,repeat('x',81)] WHERE id=$1",[f.recipes.gulas.id]);
    const problem = await migrateCollections(client).then(() => "", err => String(err));
    check("migrace označí neplatné štítky", problem.includes("Neplatné štítky u receptů "+f.recipes.gulas.id));
    await client.query("UPDATE recipes SET tags=ARRAY['Vánoce',' #vanoce ','Polívka'] WHERE id=$1",[f.recipes.gulas.id]);
    await client.query("ALTER TABLE recipes ENABLE TRIGGER register_recipe_tags");
    await migrateCollections(client);
    await migrateCollections(client);
    const migrated = await client.query(`SELECT t.id FROM tags t JOIN recipes r ON r.user_id=t.owner_id
      WHERE r.id=$1 AND t.key='vanoce' AND r.tags=ARRAY['vanoce','polevka']`,[f.recipes.gulas.id]);
    check("migrace dvakrát, jediný klíč i pro staré aliasy", migrated.rowCount===1);
    await client.query("INSERT INTO collections(tag_id,owner_id,name) VALUES ($1,$2,'Vánoce')",[migrated.rows[0].id,a.id]);
    await client.query("UPDATE recipes SET tags=ARRAY['# #Vánoce'] WHERE id=$1",[f.recipes.gulas.id]);
    const stopped = await migrateCollections(client).then(() => "", err => String(err));
    check("migrace nepřidá recept do sdílené sekce", stopped.includes("změnu sekce receptu "+f.recipes.gulas.id)
      && (await client.query("SELECT id FROM recipes WHERE id=$1 AND tags=ARRAY['# #Vánoce']",[f.recipes.gulas.id])).rowCount===1);
  } finally {
    await client.query("ROLLBACK");
    client.release();
  }
  await pool.query("DELETE FROM group_members WHERE group_id = $1 AND user_id = $2", [f.group_id, c.id]);
  const owner = await login(a);
  const member = await login(b);
  const other = await login(c);
  const host = await login(guest);
  const { svickova: r, gulas, soukromy_b: priv } = f.recipes;
  const title = "SekceJedinecnyNazev";
  const recipe = `/api/recipes/${r.id}`;
  await pool.query("UPDATE recipes SET title = $2 WHERE id = $1", [r.id, title]);
  const source = await getPhotoBuffer(r.photo_key);
  if (!source) throw new Error("Chybí fotka sady.");
  const extra = await processAndSavePhoto(source);
  await pool.query("INSERT INTO recipe_photos(recipe_id, photo_key) VALUES ($1, $2)", [r.id, extra]);
  const variation = await processAndSavePhoto(source);
  try {
    await pool.query("INSERT INTO recipe_variations(recipe_id, name, description, photo_key) VALUES ($1,'Test','Test',$2)", [r.id, variation]);
    const change = (body: object, call=owner) => call("/api/stitky","POST",body);
    const list = async (): Promise<Tag[]> => (await owner("/api/stitky")).json();
    let sequence = 0;
    async function create(call: Call) {
      const res = await change({action:"create", name:"Sekce " + ++sequence},call);
      check("založení štítku", res.ok);
      const tag = (await res.json()).id;
      const section = await change({action:"share",id:tag},call);
      check("sdílení štítku", section.ok);
      return {id:(await section.json()).id as number, tag};
    }
    const {id,tag} = await create(owner);
    const assign = async (id:number,add:number[],remove:number[]=[],call=owner) => {
      const current = (await list()).find(t => t.id===id)!;
      return change({action:"assign",id,add,remove,confirm:true,confirmedGuests:{[current.key]:current.guests}},call);
    };
    const overview = await (await owner("/stitky")).text();
    check("vstup do správy", overview.includes(`/stitky?stitek=${tag}&`) && overview.includes("Na hlavní stránce"));
    const tagPage = await (await owner(`/stitky?stitek=${tag}`)).text();
    check("detail štítku", tagPage.includes("Přidat recepty") && tagPage.includes("Přejmenovat") && tagPage.includes("Sdílet sekci"));
    check("hromadný výběr", (await (await owner("/recepty")).text()).includes("Vybrat"));

    check("nový recept nabízí štítky", (await (await owner("/recepty/novy")).text()).includes("Nový štítek"));
    check("cizí účet nemůže spravovat", (await change({action:"delete",id:tag,owner:a.id,confirm:true},other)).status===404);
    check("alias už existuje", (await change({action:"create",name:"Bez-masa"})).status===409);
    check("zapnutí sekce", (await change({action:"section",id:tag,enabled:true})).ok);
    check("prázdná se nezobrazuje", !(await visibleSections(a.id)).some(t=>t.id===tag));
    const before = (await list()).findIndex(t=>t.id===tag);
    check("pořadí štítků", before>0 && (await change({action:"up",id:tag})).ok && (await list()).findIndex(t=>t.id===tag)===before-1);
    const folder = `/api/sekce/${id}`;
    const patch = (data: unknown, call = owner) => call(folder, "PATCH", data);
    const link = async (accessDays: number | null, maxUses = 1, url = folder) => {
      const res = await owner(url + "/pozvanky", "POST", { accessDays, maxUses });
      check("vytvoření odkazu", res.status === 201);
      const inv = await res.json();
      const path = new URL(inv.odkaz).pathname;
      return { id: inv.id as number, path, token: path.split("/").pop()!, accept: (who: Call) => who(`/api${path}/prijmout`, "POST") };
    };
    check("sekce bez hostů odmítne starý počet", (await change({action:"assign",id:tag,add:[r.id],remove:[],confirm:true,confirmedGuests:{"sekce 1":1}})).status===409);
    check("hromadné přiřazení", (await assign(tag,[r.id,gulas.id])).ok && (await list()).find(t=>t.id===tag)?.count===2);
    check("cizí recept nelze přidat", (await assign(tag,[priv.id])).status===404);
    check("sekce vlastníka", (await visibleSections(a.id)).find(t=>t.id===tag)?.ids.length===2);
    check("odebrání", (await assign(tag,[],[gulas.id])).ok);
    check("bez potvrzení se sdílený štítek nepřidá", (await change({action:"assign",id:tag,add:[gulas.id],remove:[]})).status===409);
    check("správa cizí sekce", (await patch({ name: "Jiné" }, other)).status === 404 && (await other(folder, "DELETE")).status === 404);
    check("prázdný dokument není pozvánka", (await owner(folder + "/pozvanky", "POST")).status===400);
    check("pole není pozvánka", (await owner(folder + "/pozvanky", "POST", [])).status===400);
    check("neplatná délka", (await owner(folder + "/pozvanky", "POST", { accessDays: -1 })).status === 400);
    const invite = await link(30);
    const stored = (await pool.query("SELECT * FROM collection_invites WHERE id = $1", [invite.id])).rows[0];
    check("jen otisk", stored.token_hash === hashToken(invite.token) && !JSON.stringify(stored).includes(invite.token));
    const anon = await fetch(base + invite.path, { redirect: "manual" });
    check("pozvánka vede na přihlášení s návratem", anon.status === 307 && new URL(anon.headers.get("location")!, base).searchParams.get("navrat") === invite.path);
    check("náhled nemění přístup", (await host(invite.path)).ok && (await host(folder)).status === 404);
    check("přijetí", (await invite.accept(host)).ok);
    check("počet hostů", (await list()).find(t=>t.id===tag)?.guests===1);
    check("host vidí sekci, cizí ne", (await visibleSections(guest.id)).some(t=>t.id===tag) && !(await visibleSections(c.id)).some(t=>t.id===tag));
    check("odebrání hned skryje recept", (await assign(tag,[],[r.id])).ok && (await host(recipe)).status===404);
    check("hromadné přidání s neaktuálním počtem", (await change({action:"assign",id:tag,add:[r.id],remove:[],confirm:true,confirmedGuests:{"sekce 1":0}})).status===409);
    const oldSave = { visibility:"public", tags:["obed","sekce 1"] };
    check("starší klient potřebuje potvrzení nového sdílení", (await owner(recipe,"PATCH",oldSave)).status===409);
    check("neaktuální počet", (await owner(recipe,"PATCH",{...oldSave,confirmedGuests:{"sekce 1":2}})).status===409);
    check("potvrzený počet", (await owner(recipe,"PATCH",{...oldSave,confirmedGuests:{"sekce 1":1}})).ok);
    check("běžný zápis staršího klienta", (await owner(recipe,"PATCH",oldSave)).ok);
    await assign(tag,[],[r.id]);
    await zeSnimku(async snapshot => {
      await snapshot.query("SELECT title FROM recipes WHERE id=$1",[r.id]);
      await pool.query("UPDATE recipes SET tags=array_append(tags,'sekce 1'),title='Nový obsah' WHERE id=$1",[r.id]);
      check("starý snímek nezíská nová práva", !(await loadRecipeAccess(r.id,guest,snapshot))?.access.canView);
    });
    await pool.query("UPDATE recipes SET tags=array_remove(tags,'sekce 1'),title=$2 WHERE id=$1",[r.id,title]);
    check("přiřazení hned zpřístupní recept", (await assign(tag,[r.id])).ok && (await host(recipe)).ok);
    await pool.query("UPDATE recipes SET visibility='private' WHERE id=$1",[r.id]);
    check("Jen já ani se štítkem", (await host(recipe)).status===404 && !(await (await host(folder)).text()).includes(title));
    await pool.query("UPDATE recipes SET visibility='group' WHERE id=$1",[r.id]);
    check("přejmenování vyžaduje souhlas", (await change({action:"rename",id:tag,name:"Svátky"})).status===409);
    check("přejmenování do existujícího zakázáno", (await change({action:"rename",id:tag,name:"Oběd",confirm:true})).status===409);
    check("přejmenování zachová recept", (await change({action:"rename",id:tag,name:"Svátky",confirm:true})).ok && (await host(recipe)).ok);
    const sourceTag = await create(owner);
    check("přidání editora pro druhý recept", (await owner("/api/recipes/"+gulas.id+"/editors","POST",{user_id:b.id})).ok);
    check("editor nepřidá sdílený štítek přes API", (await member("/api/recipes/"+gulas.id,"PATCH",{tags:["svátky"]})).status===403);
    check("zdroj sloučení", (await assign(sourceTag.tag,[gulas.id])).ok);
    const originalInvite = await link(2, 1, `/api/sekce/${sourceTag.id}`);
    check("host původní sekce", (await originalInvite.accept(other)).ok && (await other("/api/recipes/"+gulas.id)).ok);
    const merge = {action:"merge",id:sourceTag.tag,target:tag};
    const gula = "/api/recipes/"+gulas.id;
    check("sloučení bez potvrzení nic neodhalí", (await change(merge)).status===409 && (await host(gula)).status===404);
    check("sloučení bez počtu", (await change({...merge,confirm:true})).status===409);
    check("potvrzené sloučení", (await change({...merge,confirm:true,confirmedGuests:{"svátky":1}})).ok && (await host(gula)).ok);
    check("hosté zdroje nezískají přístup k cíli", (await other(recipe)).status===404 && (await other(gula)).status===404);
    check("zdroj zanikl", (await owner("/api/sekce/"+sourceTag.id)).status===404);
    check("vrácení výběru", (await assign(tag,[],[gulas.id])).ok && (await host(gula)).status===404);
    check("smazání vyžaduje souhlas", (await change({action:"delete",id:tag})).status===409 && (await host(recipe)).ok);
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
    const waiting = await link(2);
    const lock = await pool.connect();
    try {
      await lock.query("BEGIN");
      await lock.query("UPDATE collection_invites SET expires_at=clock_timestamp()+interval '1 second' WHERE id=$1",[waiting.id]);
      const pending = acceptCollectionInvite(waiting.token,c.id).then(() => false, err => err.code==="invalid");
      await lock.query("SELECT pg_sleep(1.1)");
      await lock.query("COMMIT");
      check("platnost po čekání na zámek", await pending);
    } finally { await lock.query("ROLLBACK"); lock.release(); }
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
      check("sekce přes API", (await who(folder)).status === 404);
    }
    await invisible(other);
    check("cizí účet nevidí sekci", !(await (await other(`/sekce/${id}`)).text()).includes(title));
    check("host nespravuje", (await patch({ name: "Jiné" }, host)).status === 404);
    check("host nezve", (await host(folder + "/pozvanky", "POST", {})).status === 404);
    check("host nemá data správy", (await (await host(folder)).json()).management === null);
    check("vlastník vytvoří veřejný odkaz", (await owner(recipe + "/share", "POST")).ok);
    const url = (await (await owner(recipe)).json()).share.url;
    // Dříve přidaný editor si po odchodu ze skupiny ponechal editorství.
    await pool.query("INSERT INTO recipe_editors(recipe_id,user_id,added_by) VALUES ($1,$2,$3)", [r.id,c.id,a.id]);
    check("editor mimo skupinu", (await other(recipe+"/share","POST")).status===403);
    const editorDetail = await (await other(recipe)).json();
    check("editor bez veřejné adresy", editorDetail.can_edit && editorDetail.share===null &&
      !(await (await other("/recepty/"+r.id)).text()).includes(url));
    check("odebrání editora mimo skupinu", (await owner(recipe+"/editors","DELETE",{user_id:c.id})).ok);
    check("po odebrání už nemá přístup", (await other(recipe)).status===404);
    const note = "ListecekProSkupinu";
    check("vlastník píše lísteček", (await owner(recipe+"/notes","POST",{text:note})).ok);
    check("člen bez editorství čte lísteček", (await (await member(recipe+"/notes")).text()).includes(note)
      && (await (await member(recipe)).text()).includes(note));
    const noteCount = async (call: Call) => (await (await call("/api/recipes?q="+title)).json())[0].notes_count;
    check("počet lístečků podle práv", await noteCount(host)===0 && await noteCount(member)>0);
    check("host nečte lísteček", !(await (await host(recipe)).text()).includes(note)
      && !(await (await host("/recepty/"+r.id)).text()).includes(note));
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

    const cookingLock = await pool.connect();
    try {
      await cookingLock.query("BEGIN");
      await cookingLock.query("SELECT pg_advisory_xact_lock(hashtext($1), $2)",[guest.id,r.id]);
      const pending = recordDecision(guest.id,r.id,"like",new Date());
      for (let i=0;i<100;i++) {
        if ((await cookingLock.query("SELECT 1 FROM pg_stat_activity WHERE pg_backend_pid()=ANY(pg_blocking_pids(pid))")).rowCount) break;
        await cookingLock.query("SELECT pg_sleep(0.02)");
      }
      await cookingLock.query("UPDATE collection_access SET expires_at = clock_timestamp() WHERE collection_id = $1", [id]);
      await cookingLock.query("COMMIT");
      check("po čekání už nelze zapsat vaření", (await pending).kind==="not_found");
    } finally { await cookingLock.query("ROLLBACK"); cookingLock.release(); }
    await invisible(host);
    check("nelze vrátit vaření", (await host(`/api/decisions/${cook.id}`, "DELETE")).status === 404);
    await pool.query("UPDATE collections SET name='NovyNazevSekce', description='NovyPopisSekce' WHERE id=$1",[id]);
    const inactive = await (await host("/api/sekce")).text();
    check("neaktivní přístup bez nových údajů", !inactive.includes("NovyNazevSekce") && !inactive.includes("NovyPopisSekce"));
    check("správce dál vidí popis", (await (await owner("/api/sekce")).text()).includes("NovyPopisSekce"));
    const expired = await (await host(`/sekce/${id}`)).text();
    check("vypršení bez receptů", expired.includes("Přístup do této sekce skončil.") && !expired.includes(title));
    await pool.query("UPDATE recipe_variations SET created_by=$1, instructions_override='NovyPostupVlastnika' WHERE recipe_id=$2 AND photo_key=$3", [guest.id, r.id, variation]);
    const zip = Buffer.from(await new Response(await exportZip(guest.id)).arrayBuffer());
    check("ZIP bez pozdějšího postupu a fotky cizí variace", zip.includes("data.json") && !zip.includes("NovyPostupVlastnika") && !zip.includes(variation));
    const exported = await sestavitExport(guest.id);
    check("export po vypršení", !JSON.stringify(exported).includes(title) && !exported.fotky.includes(r.photo_key));
    check("obnovení přístupu správcem", (await patch({ userId: guest.id, expires_at: null })).ok);
    await pool.query("UPDATE collections SET available_from = now() + interval '1 day' WHERE id = $1", [id]);
    check("budoucí začátek", (await host(folder)).status === 404 && (await host(recipe)).status === 404);
    await pool.query("UPDATE collections SET available_from = NULL, available_until = now() WHERE id = $1", [id]);
    check("konec sekce", (await host(folder)).status === 404 && (await host(recipe)).status === 404);

    const another = await create(owner);
    const second = `/api/sekce/${another.id}`;
    check("stejný recept ve druhé sekci", (await assign(another.tag,[r.id])).ok);
    const repeated = await link(2, 2, second);
    const expiry = async () => (await pool.query("SELECT expires_at::text AS until FROM collection_access WHERE collection_id=$1 AND user_id=$2",[another.id,guest.id])).rows[0].until;
    check("první použití", (await repeated.accept(host)).ok);
    const until = await expiry();
    check("opakování neprodlouží přístup", (await repeated.accept(host)).ok && await expiry()===until);
    check("jedno použití na účet", (await pool.query("SELECT uses FROM collection_invites WHERE id=$1",[repeated.id])).rows[0].uses===1);
    await pool.query("DELETE FROM collection_access WHERE collection_id=$1 AND user_id=$2",[another.id,guest.id]);
    check("použitý odkaz po odebrání nehlásí úspěch", await acceptCollectionInvite(repeated.token,guest.id).then(() => false, err => err.code==="invalid") && (await host(recipe)).status===404);
    const single = await link(10, 1, second);
    const results = await Promise.all([single.accept(member), single.accept(other)]);
    check("souběh jednorázového odkazu", results.filter(res => res.ok).length === 1);
    check("jiná sekce stačí", (await (await link(5, 2, second)).accept(host)).ok && (await host(recipe)).ok);
    check("smazání sekce neruší recept", (await owner(second, "DELETE")).ok && (await host(recipe)).status === 404 && (await owner(recipe)).ok);
    check("smazání štítku zachová recept", (await change({action:"delete",id:another.tag,confirm:true})).ok && (await owner(recipe)).ok);
    const temporary = await create(owner);
    check("sdílení před smazáním štítku", (await assign(temporary.tag,[r.id])).ok &&
      (await (await link(2,1,`/api/sekce/${temporary.id}`)).accept(host)).ok && (await host(recipe)).ok);
    check("smazání sdíleného štítku odebere přístup", (await change({action:"delete",id:temporary.tag,confirm:true})).ok &&
      (await host(recipe)).status===404 && (await owner(recipe)).ok);
    check("skupina se nezměnila", (await loadRecipeAccess(r.id, b))?.recipe.group_id === f.group_id);
    check("obnovení dostupnosti", (await patch({ available_until: null })).ok);
    check("člen přijme pozvánku", (await (await link(3)).accept(member)).ok);
    const rights = (await loadRecipeAccess(r.id, b))!.access;
    check("editor a člen má vyšší práva", rights.canEdit && rights.canSeeEditors && rights.canShare && rights.canCopy);
    await pool.query('UPDATE "user" SET is_admin = true WHERE id = $1', [c.id]);
    check("admin nespojí vlastníky", (await change({owner:a.id,action:"assign",id:tag,add:[priv.id],remove:[],confirm:true},other)).status===404);
    const adminTag = await change({owner:b.id,action:"create",name:"Svátky"},other);
    check("admin vytvoří štítek za vlastníka", adminTag.ok);
    check("admin přiřadí soukromý recept bez sdílení", (await change({action:"assign",owner:b.id,id:(await adminTag.json()).id,add:[priv.id],remove:[]},other)).ok && (await host(`/api/recipes/${priv.id}`)).status===404);
    check("editor nemění sdílený štítek", (await member(recipe,"PATCH",{tags:["jiný"]})).status===403);
    const revoke = await pool.connect();
    try {
      await revoke.query("BEGIN");
      await revoke.query("SELECT id FROM recipes WHERE id=$1 FOR UPDATE",[r.id]);
      await revoke.query("DELETE FROM recipe_editors WHERE recipe_id=$1 AND user_id=$2",[r.id,b.id]);
      const pending = member(recipe+"/notes","POST",{text:"Pozdní zápis"});
      for (let i=0;i<100;i++) {
        if ((await revoke.query("SELECT 1 FROM pg_stat_activity WHERE pg_backend_pid()=ANY(pg_blocking_pids(pid))")).rowCount) break;
        await revoke.query("SELECT pg_sleep(0.02)");
      }
      await revoke.query("COMMIT");
      check("po odebrání editorství nelze dokončit zápis", (await pending).status===403);
    } finally { await revoke.query("ROLLBACK"); revoke.release(); }
    await pool.query("UPDATE recipes SET deleted_at = now() WHERE id = $1", [r.id]);
    check("Koš pro hosta", (await host(recipe)).status === 404 && (await host("/api/photos/" + r.photo_key)).status === 404);
    check("Koš v sekci", !(await (await host(folder)).text()).includes(title) && !(await (await owner(folder)).text()).includes(title));
    check("odebrání hosta", (await patch({ userId: guest.id, remove: true })).ok && (await host(folder)).status === 404);
    check("nový přístup", (await (await link(null)).accept(host)).ok);
    const {id:own} = await create(host);
    await deleteAccountWithRecipes(guest.id);
    check("zánik sekce s účtem", !(await pool.query("SELECT 1 FROM collections WHERE id = $1", [own])).rowCount);
    check("zánik přístupu s účtem", !(await pool.query("SELECT 1 FROM collection_access WHERE user_id = $1", [guest.id])).rowCount);
  } finally {
    await deletePhotoFile(variation);
  }
}

async function main() {
  permissions();
  const synthetic = Array.from({length:156}, (_, id) => ({id, user_id:"owner",tags:["obed","vlastní "+id]}));
  let batches = 0;
  const fake = { query: async (sql: string, values: string[]) => {
    if (sql.startsWith("INSERT INTO tags")) {
      batches++;
      check("157 různých klíčů", JSON.parse(values[0]).length===157);
    }
    return { rows: sql.startsWith("SELECT id, user_id, tags") ? synthetic : [] };
  }};
  await migrateCollections(fake as unknown as import("pg").PoolClient);
  check("katalog 156 receptů jediným zápisem", batches===1);
  if (!process.argv.includes("--bez-db")) {
    try { await integration(); } finally { fixture("cleanup"); }
  }
  console.log(`Sekce: ${passed} prošlo, 0 selhalo.`);
}

main().catch(err => {
  console.error(err instanceof Error ? err.message : "Chyba testu.");
  process.exitCode = 1;
}).finally(() => pool.end());
