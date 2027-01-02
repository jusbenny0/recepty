/**
 * Export dat účtu (D6, docs/PRODUKCE.md kap. 6.2): ZIP s `data.json` a `fotky/<klíč>.webp`.
 * Jen data přihlášeného účtu: žádné heslo, tokeny relací ani ověřovací tokeny, žádná jména a e-maily jiných lidí
 * (členové skupin, editoři, autor originálu u kopie). U cizích receptů (oblíbené, vaření, editor) jen id a název,
 * a název jen tehdy, když recept dnes vidím.
 */
import { nastaveniUctu } from "@/lib/nastaveni";
import { pool } from "@/db";
import { maSkutecnyEmail } from "@/lib/email";
import { getPhotoBuffer } from "@/lib/photos";
import { visibleRecipeSql } from "@/lib/recipe-access";
import { zipStream, type ZipPolozka } from "@/lib/zip";

type Row = Record<string, unknown>;

const fotka = (key: unknown) => (typeof key === "string" && key ? `fotky/${key}` : null);

/** data.json + seznam klíčů fotek, které patří do archivu. */
export async function sestavitExport(userId: string): Promise<{ data: Row; fotky: string[] }> {
  const q = async (sql: string) => (await pool.query(sql, [userId])).rows as Row[];
  const vidim = visibleRecipeSql("r", "$1");

  const [ucet] = await q(
    `SELECT id, name, username, display_username, email, email_verified, is_admin, created_at, updated_at, terms_accepted_at
     FROM "user" WHERE id = $1`
  );
  if (!ucet) throw new Error("Účet nebyl nalezen.");

  const nastaveni = await nastaveniUctu(userId);
  const ucty = await q(
    `SELECT provider_id, created_at FROM account WHERE user_id = $1 ORDER BY created_at, id`
  );
  const relace = await q(
    `SELECT created_at, updated_at, last_active_at, expires_at, ip_address, user_agent FROM session WHERE user_id = $1 ORDER BY created_at`
  );

  const recepty = await q(
    `SELECT r.id, r.title, r.description, r.ingredients, r.instructions, r.step_ingredients, r.tags, r.servings, r.prep_minutes,
            r.visibility, r.photo_key, r.photo_placeholder, r.created_at, r.updated_at, r.deleted_at,
            r.copied_from, r.copied_from_title,
            (SELECT g.name FROM groups g JOIN group_members m ON m.group_id = g.id AND m.user_id = $1 WHERE g.id = r.group_id) AS skupina
     FROM recipes r WHERE r.user_id = $1 ORDER BY r.created_at, r.id`
  );
  const mojeIds = recepty.map((r) => r.id as number);
  const verze = mojeIds.length
    ? (
        await pool.query(
          `SELECT recipe_id, description, changes, instructions_override, photo_key, sort_order, created_at, updated_at,
                  (created_by = $2) AS moje
           FROM recipe_variations WHERE recipe_id = ANY($1::int[]) ORDER BY recipe_id, sort_order, id`,
          [mojeIds, userId]
        )
      ).rows
    : [];
  const dalsiFotky = mojeIds.length
    ? (
        await pool.query(
          `SELECT recipe_id, photo_key, photo_source, photo_credit, sort_order, created_at
           FROM recipe_photos WHERE recipe_id = ANY($1::int[]) ORDER BY recipe_id, sort_order, id`,
          [mojeIds]
        )
      ).rows
    : [];
  const listecky = mojeIds.length
    ? (
        await pool.query(
          `SELECT recipe_id, color, text, sort_order, created_at FROM sticky_notes WHERE recipe_id = ANY($1::int[]) ORDER BY recipe_id, sort_order, id`,
          [mojeIds]
        )
      ).rows
    : [];

  const verzeJinde = await q(
    `SELECT v.recipe_id, r.title AS nazev_receptu, v.description, v.changes,
            v.instructions_override, v.photo_key, v.created_at, v.updated_at
     FROM recipe_variations v JOIN recipes r ON r.id = v.recipe_id
     WHERE v.created_by = $1 AND (r.user_id IS DISTINCT FROM $1) AND ${vidim} ORDER BY v.created_at, v.id`
  );
  const oblibene = await q(
    `SELECT f.recipe_id, r.title AS nazev_receptu, f.created_at
     FROM user_favorites f JOIN recipes r ON r.id = f.recipe_id WHERE f.user_id = $1 AND ${vidim} ORDER BY f.created_at, f.id`
  );
  const vareni = await q(
    `SELECT d.recipe_id, r.title AS nazev_receptu, d.decision, d.created_at
     FROM recipe_decisions d JOIN recipes r ON r.id = d.recipe_id WHERE d.user_id = $1 AND ${vidim} ORDER BY d.created_at, d.id`
  );
  const skupiny = await q(
    `SELECT g.name, m.role, m.joined_at FROM group_members m JOIN groups g ON g.id = m.group_id WHERE m.user_id = $1 ORDER BY m.joined_at`
  );
  const editor = await q(
    `SELECT e.recipe_id, CASE WHEN ${vidim} THEN r.title END AS nazev_receptu, e.created_at
     FROM recipe_editors e JOIN recipes r ON r.id = e.recipe_id WHERE e.user_id = $1 ORDER BY e.created_at, e.id`
  );
  const odkazy = await q(
    `SELECT recipe_id, created_at, revoked_at FROM recipe_shares WHERE created_by = $1 ORDER BY created_at, id`
  );
  const nahrane = await q(
    `SELECT key, bytes, placeholder, created_at FROM uploads WHERE user_id = $1 ORDER BY created_at, key`
  );

  const fotky = new Set<string>();
  const pridat = (key: unknown) => {
    if (typeof key === "string" && /^[A-Za-z0-9._-]{1,200}$/.test(key)) fotky.add(key);
  };
  for (const r of recepty) if (!r.photo_placeholder) pridat(r.photo_key);
  for (const f of dalsiFotky) pridat(f.photo_key);
  for (const v of verze) pridat(v.photo_key);
  for (const v of verzeJinde) pridat(v.photo_key);
  for (const u of nahrane) if (!u.placeholder) pridat(u.key);

  const verzePodle = new Map<number, Row[]>();
  for (const v of verze) {
    const list = verzePodle.get(v.recipe_id as number) ?? [];
    list.push({
      popis: v.description,
      zmeny: v.changes,
      postup: v.instructions_override,
      fotka: fotky.has(v.photo_key as string) ? fotka(v.photo_key) : null,
      poradi: v.sort_order,
      zalozeno: v.created_at,
      upraveno: v.updated_at,
      zalozil_jsem: Boolean(v.moje),
    });
    verzePodle.set(v.recipe_id as number, list);
  }
  const fotkyPodle = new Map<number, Row[]>();
  for (const f of dalsiFotky) {
    const list = fotkyPodle.get(f.recipe_id as number) ?? [];
    list.push({
      soubor: fotky.has(f.photo_key as string) ? fotka(f.photo_key) : null,
      zdroj: f.photo_source,
      autor: f.photo_credit,
      poradi: f.sort_order,
      pridano: f.created_at,
    });
    fotkyPodle.set(f.recipe_id as number, list);
  }
  const listeckyPodle = new Map<number, Row[]>();
  for (const l of listecky) {
    const list = listeckyPodle.get(l.recipe_id as number) ?? [];
    list.push({ barva: l.color, text: l.text, poradi: l.sort_order, zalozeno: l.created_at });
    listeckyPodle.set(l.recipe_id as number, list);
  }

  const data: Row = {
    o_exportu: {
      aplikace: "Receptář",
      vytvoreno: new Date().toISOString(),
      popis:
        "Všechna data, která Receptář ukládá k vašemu účtu. Fotky jsou ve složce fotky/. Heslo se neukládá v čitelné podobě a v exportu není.",
    },
    nastaveni: {
      porce: nastaveni.servings, skupina: nastaveni.group_id, zvuk_minutky: nastaveni.timer_sound,
      rozsvicena_obrazovka: nastaveni.keep_awake, pozvanky_emailem: nastaveni.invite_emails,
      profilova_fotka: nastaveni.photo_version ? "fotky/profil.webp" : null,
    },
    ucet: {
      id: ucet.id,
      jmeno: ucet.name,
      uzivatelske_jmeno: ucet.username,
      zobrazovane_jmeno: ucet.display_username,
      email: maSkutecnyEmail(ucet.email as string) ? ucet.email : null,
      email_overen: maSkutecnyEmail(ucet.email as string) ? ucet.email_verified : null,
      spravce_aplikace: ucet.is_admin,
      zalozeno: ucet.created_at,
      upraveno: ucet.updated_at,
      podminky_prijaty: ucet.terms_accepted_at,
    },
    zpusoby_prihlaseni: ucty.map((a) => ({
      poskytovatel: a.provider_id === "credential" ? "heslo" : a.provider_id,
      pripojeno: a.created_at,
    })),
    prihlaseni_zarizeni: relace.map((s) => ({
      prihlaseno: s.created_at,
      naposledy_aktivni: s.last_active_at,
      naposledy_obnoveno: s.updated_at,
      platnost_do: s.expires_at,
      ip_adresa: s.ip_address,
      prohlizec: s.user_agent,
    })),
    recepty: recepty.map((r) => ({
      id: r.id,
      nazev: r.title,
      popis: r.description,
      suroviny: r.ingredients,
      postup: r.instructions,
      suroviny_u_kroku: r.step_ingredients ?? null,
      stitky: r.tags,
      porce: r.servings,
      doba_minut: r.prep_minutes,
      kdo_vidi: r.visibility === "private" ? "jen já" : r.skupina ? `skupina ${r.skupina}` : "skupina",
      fotka: !r.photo_placeholder && fotky.has(r.photo_key as string) ? fotka(r.photo_key) : null,
      dalsi_fotky: fotkyPodle.get(r.id as number) ?? [],
      zalozeno: r.created_at,
      upraveno: r.updated_at,
      v_kosi_od: r.deleted_at,
      kopie_receptu: r.copied_from_title ?? null,
      verze: verzePodle.get(r.id as number) ?? [],
      listecky: listeckyPodle.get(r.id as number) ?? [],
    })),
    verze_u_jinych_receptu: verzeJinde.map((v) => ({
      recept_id: v.recipe_id,
      nazev_receptu: v.nazev_receptu,
      popis: v.description,
      zmeny: v.changes,
      postup: v.instructions_override,
      fotka: fotky.has(v.photo_key as string) ? fotka(v.photo_key) : null,
      zalozeno: v.created_at,
      upraveno: v.updated_at,
    })),
    oblibene: oblibene.map((f) => ({ recept_id: f.recipe_id, nazev_receptu: f.nazev_receptu, pridano: f.created_at })),
    vareni: vareni.map((d) => ({ recept_id: d.recipe_id, nazev_receptu: d.nazev_receptu, zaznam: d.decision, kdy: d.created_at })),
    skupiny: skupiny.map((g) => ({ nazev: g.name, role: g.role, clenem_od: g.joined_at })),
    upravuji_recepty: editor.map((e) => ({ recept_id: e.recipe_id, nazev_receptu: e.nazev_receptu, od: e.created_at })),
    sdilene_odkazy: odkazy.map((o) => ({ recept_id: o.recipe_id, vytvoreno: o.created_at, zruseno: o.revoked_at })),
    nahrane_fotky: nahrane
      .filter((u) => !u.placeholder)
      .map((u) => ({ soubor: fotky.has(u.key as string) ? fotka(u.key) : null, velikost_bajtu: u.bytes, nahrano: u.created_at })),
  };
  return { data, fotky: [...fotky] };
}

/** Celý export jako proud ZIP. Chybějící soubor fotky se přeskočí (v data.json pak odkaz vede nikam, zapíše se do chybejici_fotky.txt). */
export async function exportZip(userId: string): Promise<ReadableStream<Uint8Array>> {
  const { data, fotky } = await sestavitExport(userId);
  async function* polozky(): AsyncGenerator<ZipPolozka> {
    yield { name: "data.json", data: new Uint8Array(Buffer.from(JSON.stringify(data, null, 2), "utf8")) };
    const { rows } = await pool.query("SELECT profile_photo FROM user_settings WHERE user_id = $1", [userId]);
    if (rows[0]?.profile_photo) yield { name: "fotky/profil.webp", data: new Uint8Array(rows[0].profile_photo) };
    const chybi: string[] = [];
    for (const key of fotky) {
      const buf = await getPhotoBuffer(key);
      if (buf) yield { name: `fotky/${key}`, data: new Uint8Array(buf) };
      else chybi.push(key);
    }
    if (chybi.length > 0) {
      yield {
        name: "chybejici_fotky.txt",
        data: new Uint8Array(Buffer.from(`Tyto fotky se na serveru nenašly:\n${chybi.join("\n")}\n`, "utf8")),
      };
    }
  }
  return zipStream(polozky());
}
