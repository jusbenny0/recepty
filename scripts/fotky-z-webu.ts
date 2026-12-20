/**
 * Fotky z webu pro recepty, které mají místo fotky vygenerovanou kartičku
 * (barevná plocha s názvem, src/lib/placeholder-photo.ts).
 *
 * Zdroje v pořadí:
 *   1. cs.wikipedia: hlavní obrázek článku se stejným názvem (pageimages) → soubor na Commons,
 *   2. Wikimedia Commons: vyhledávání souborů podle názvu (a zkráceného názvu),
 *   3. kuchynelidlu.cz: recept podle slugu ze sitemap-recipes.xml → og:image.
 * Ostatní české receptové weby nemají vyhledávání povolené v robots.txt nebo nevrací výsledky
 * bez JavaScriptu (toprecepty.cz, apetitonline.cz, recepty.cz), proto tu nejsou.
 *
 * Šetrně: jeden proces, za sebou, ≥ 2 s mezi požadavky na stejný web, obecný User-Agent.
 *
 * Suchý běh (výchozí): do DB nic nezapíše (transakce READ ONLY), do data/uploads nic.
 * Stáhne kandidáty do dočasné složky, převede je stejně jako upload (webp 1600 + miniatura 800×600)
 * a zapíše návrh navrh.json (id | název | původní photo_key | zdroj | licence | rozměry).
 *
 *   node --env-file=.env --import tsx scripts/fotky-z-webu.ts [--id 12,34] [--tmp DIR] [--uploads DIR]
 *
 * Zápis: jen podle zkontrolovaného návrhu (co se prohlédlo, to se zapíše):
 *
 *   node --env-file=.env --import tsx scripts/fotky-z-webu.ts --zapsat --navrh DIR/navrh.json [--id 12]
 *
 * Spouští se z kořene appky (soubory jdou do data/uploads stejnou funkcí jako upload).
 * Recept se přepíše jen tehdy, když má pořád kartičku: photo_placeholder = true, photo_key je
 * stejný jako v návrhu A soubor v data/uploads má podpis kartičky (1200×900, okraje v jedné
 * barvě palety). Fotka nahraná v appce (photo_placeholder = false) se nikdy nepřepíše.
 * Stará kartička zůstane na disku (výpis na konci). Potřebuje sloupec recipes.photo_source
 * (npm run db:migrate:appka).
 */
import fs from "fs/promises";
import os from "os";
import path from "path";
import sharp from "sharp";
import type { PoolClient } from "pg";
import { BARVY } from "../src/lib/placeholder-photo";

const UA = "Mozilla/5.0 (X11; Linux x86_64) ReceptarFotky/1.0 (soukromy rodinny receptar)";
// Wikimedia chce u skriptů vlastní User-Agent bez „Mozilla“ (prohlížečový UA ze skriptu přísněji omezuje, 429)
const UA_WIKIMEDIA = "ReceptarFotky/1.0 (soukromy rodinny receptar; jednorazove doplneni fotek) node-fetch";
const uaPro = (host: string) => (/(^|\.)(wikipedia|wikimedia)\.org$/.test(host) ? UA_WIKIMEDIA : UA);
const MIN_STRANA = 800;
const PRODLEVA_MS = 2000;
const KANDIDATU_NA_RECEPT = 3;

// ---------- argumenty ----------
const args = process.argv.slice(2);
const arg = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const zapsat = args.includes("--zapsat");
const idFiltr = arg("--id")
  ?.split(",")
  .map((s) => Number(s.trim()))
  .filter((n) => Number.isInteger(n) && n > 0);
const uploadsDir = path.resolve(arg("--uploads") ?? path.join(process.cwd(), "data", "uploads"));
const tmpDir = path.resolve(arg("--tmp") ?? path.join(os.tmpdir(), `fotky-z-webu-${new Date().toISOString().slice(0, 10)}`));
const navrhSoubor = arg("--navrh");

// ---------- kartička ----------
const PALETA = BARVY.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));

/**
 * Kartička = 1200×900 a všech 8 bodů u okrajů (rohy, středy hran) má jednu barvu palety
 * (odchylka ≤ 10 kvůli ztrátové webp). Na produkci (20. 12.) mají kartičky odchylku ≤ 4,
 * skutečné fotky ≥ 25 a žádná nemá 1200×900. Velikost souboru rozlišovací není (kartičky 12–23 kB).
 */
export async function jeKarticka(soubor: string): Promise<boolean> {
  try {
    const { data, info } = await sharp(soubor).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
    if (info.width !== 1200 || info.height !== 900) return false;
    const w = info.width, h = info.height;
    const body = [[5, 5], [w - 5, 5], [5, h - 5], [w - 5, h - 5], [10, h / 2], [w - 10, h / 2], [w / 2, 10], [w / 2, h - 10]];
    const px = (x: number, y: number) => {
      const o = (Math.round(y) * w + Math.round(x)) * info.channels;
      return [data[o], data[o + 1], data[o + 2]];
    };
    return PALETA.some((barva) => body.every(([x, y]) => px(x, y).every((v, i) => Math.abs(v - barva[i]) <= 10)));
  } catch {
    return false;
  }
}

// ---------- síť ----------
const posledni = new Map<string, number>();
const spi = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function stahni(url: string, accept = "*/*"): Promise<Response> {
  const host = new URL(url).host;
  for (let pokus = 1; ; pokus++) {
    const ceka = (posledni.get(host) ?? 0) + PRODLEVA_MS - Date.now();
    if (ceka > 0) await spi(ceka);
    posledni.set(host, Date.now());
    let res: Response;
    try {
      res = await fetch(url, { headers: { "User-Agent": uaPro(host), Accept: accept }, redirect: "follow", signal: AbortSignal.timeout(30000) });
    } catch (e) {
      // síťová chyba (spojení přerušeno, timeout): ještě dva pokusy s pauzou
      if (pokus >= 3) throw e;
      const cause = (e as Error & { cause?: { code?: string } }).cause?.code ?? "";
      console.warn(`  … ${(e as Error).message} ${cause} (${host}), zkusím znovu`);
      await spi(10000 * pokus);
      continue;
    }
    // 429/503 (Wikimedia omezuje rychlost): počkat podle Retry-After (jinak 20, 40 s) a zkusit znovu, nejvýš 3×
    if ((res.status === 429 || res.status === 503) && pokus < 3) {
      const ra = Number(res.headers.get("retry-after"));
      const pauza = Math.min(Number.isFinite(ra) && ra > 0 ? ra * 1000 : 20000 * pokus, 660000);
      console.warn(`  … ${res.status} od ${host}, čekám ${Math.round(pauza / 1000)} s`);
      await res.body?.cancel();
      await spi(pauza);
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
    return res;
  }
}
/** JSON z MediaWiki API: chyba v těle (HTTP 200, např. cirrussearch-too-busy-error) → 2× znovu, pak výjimka. */
async function json<T>(url: string): Promise<T> {
  for (let pokus = 1; ; pokus++) {
    const d = (await (await stahni(url, "application/json")).json()) as T & { error?: { code?: string; info?: string } };
    if (!d.error) return d;
    if (pokus >= 3) throw new Error(`API ${d.error.code}: ${d.error.info ?? ""}`);
    console.warn(`  … API ${d.error.code}, zkusím znovu za ${20 * pokus} s`);
    await spi(20000 * pokus);
  }
}

// ---------- text ----------
const bezDiakritiky = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const STOP = new Set(["s", "se", "a", "na", "z", "ze", "do", "po", "v", "ve", "k", "ke", "o", "od", "pro", "bez", "the", "of", "with"]);
/** Kmeny slov názvu (bez diakritiky, prvních 5 znaků) pro hrubé porovnání. */
const kmeny = (s: string) =>
  bezDiakritiky(s)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !STOP.has(w))
    .map((w) => w.slice(0, 5));
/** „Moravský vrabec se zelím“ → „Moravský vrabec“ (část před první předložkou). */
function zkratit(title: string): string | null {
  const m = title.match(/^(.+?)\s+(s|se|na|z|ze|do|po|v|ve|bez)\s+/i);
  return m && m[1].trim() !== title ? m[1].trim() : null;
}
const stripHtml = (s?: string) => (s ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
// soubory, které nejsou hotové jídlo nebo jsou nevhodné (syrové maso, mapy, ulice…)
const NEVHODNE = /\b(maso pro|syrov|raw|logo|map|mapa|street|ulice|block|pdf|svg|menu|label|etiketa|plakat|poster)\b/;

// ---------- kandidáti ----------
type Kandidat = {
  url: string; // stahovaný obrázek (u Commons náhled 1600 px z cache náhledů, ne originál (originály Wikimedia rychle omezuje 429))
  zdroj: string; // stránka zdroje → recipes.photo_source
  licence: string;
  autor: string;
  popis: string;
  sirka: number;
  vyska: number;
  skore: number;
  odkud: "wikipedia" | "commons" | "kuchynelidlu";
};

type CommonsPage = {
  title: string;
  imageinfo?: {
    url: string;
    thumburl?: string;
    thumbwidth?: number;
    thumbheight?: number;
    width: number;
    height: number;
    mime: string;
    descriptionurl: string;
    extmetadata?: Record<string, { value: string }>;
  }[];
};
const COMMONS = "https://commons.wikimedia.org/w/api.php";
const II = "&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1600&iiextmetadatafilter=LicenseShortName|Artist|ImageDescription|ObjectName";

function zCommons(p: CommonsPage, odkud: Kandidat["odkud"], recept: string[], bonus: number): Kandidat | null {
  const ii = p.imageinfo?.[0];
  if (!ii || !["image/jpeg", "image/png"].includes(ii.mime)) return null;
  if (Math.min(ii.width, ii.height) < MIN_STRANA) return null;
  const meta = ii.extmetadata ?? {};
  const popis = `${p.title} ${stripHtml(meta.ImageDescription?.value)} ${stripHtml(meta.ObjectName?.value)}`;
  const text = bezDiakritiky(popis);
  if (NEVHODNE.test(text)) return null;
  const shoda = recept.filter((k) => text.includes(k)).length;
  // Commons hledá i v popisu kategorie; bez shody se slovy názvu to nebývá to jídlo
  if (odkud === "commons" && shoda < Math.min(2, recept.length)) return null;
  const licence = stripHtml(meta.LicenseShortName?.value) || "neznámá";
  const volna = /^(cc0|public domain|cc by(-sa)? [0-9.]+)$/i.test(licence) ? 1 : 0;
  const w = ii.thumburl ? ii.thumbwidth ?? ii.width : ii.width;
  const h = ii.thumburl ? ii.thumbheight ?? ii.height : ii.height;
  return {
    url: ii.thumburl ?? ii.url,
    zdroj: ii.descriptionurl,
    licence,
    autor: stripHtml(meta.Artist?.value) || "neuveden",
    popis: p.title.replace(/^File:/, ""),
    sirka: w,
    vyska: h,
    skore: bonus + shoda * 2 + volna + (ii.width >= ii.height ? 1 : 0), // na šířku se lépe ořízne do 4:3
    odkud,
  };
}

async function zWikipedie(title: string, recept: string[], bonus = 6): Promise<Kandidat[]> {
  const q = `https://cs.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageimages&piprop=name&titles=${encodeURIComponent(title)}`;
  const d = await json<{ query?: { pages?: Record<string, { pageimage?: string }> } }>(q);
  const jmeno = Object.values(d.query?.pages ?? {})[0]?.pageimage;
  if (!jmeno) return [];
  const c = await json<{ query?: { pages?: Record<string, CommonsPage> } }>(
    `${COMMONS}?action=query&format=json&titles=${encodeURIComponent("File:" + jmeno)}${II}`
  );
  return Object.values(c.query?.pages ?? {})
    .map((p) => zCommons(p, "wikipedia", recept, bonus))
    .filter((k): k is Kandidat => k !== null);
}

async function zCommonsHledani(dotaz: string, recept: string[]): Promise<Kandidat[]> {
  const q = `${COMMONS}?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=15&gsrsearch=${encodeURIComponent(dotaz)}${II}`;
  const d = await json<{ query?: { pages?: Record<string, CommonsPage> } }>(q);
  return Object.values(d.query?.pages ?? {})
    .map((p) => zCommons(p, "commons", recept, 0))
    .filter((k): k is Kandidat => k !== null);
}

let lidlSitemap: string[] | null = null;
async function zKuchyneLidlu(title: string, recept: string[]): Promise<Kandidat[]> {
  if (!lidlSitemap) {
    const xml = await (await stahni("https://kuchynelidlu.cz/sitemap-recipes.xml", "application/xml")).text();
    lidlSitemap = [...xml.matchAll(/<loc>(https:\/\/kuchynelidlu\.cz\/recept\/[^<]+)<\/loc>/g)].map((m) => m[1]);
  }
  const slugKmeny = (u: string) => kmeny(u.split("/").pop()!.replace(/-/g, " "));
  // všechna slova názvu ve slugu, nejkratší slug první (nejméně „navíc“)
  const shody = lidlSitemap
    .filter((u) => recept.every((k) => slugKmeny(u).includes(k)))
    .sort((a, b) => slugKmeny(a).length - slugKmeny(b).length)
    .slice(0, 2);
  const out: Kandidat[] = [];
  for (const stranka of shody) {
    const html = await (await stahni(stranka, "text/html")).text();
    const og = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/)?.[1];
    if (!og) continue;
    const rozmer = og.match(/(\d{3,4})x(\d{3,4})/);
    out.push({
      url: og,
      zdroj: stranka,
      licence: "© Kuchyně Lidl (chráněno autorským právem, jen soukromé použití)",
      autor: "Kuchyně Lidl",
      popis: title,
      sirka: rozmer ? Number(rozmer[1]) : 0,
      vyska: rozmer ? Number(rozmer[2]) : 0,
      skore: -1,
      odkud: "kuchynelidlu",
    });
  }
  return out;
}

async function najdiKandidaty(title: string): Promise<Kandidat[]> {
  const recept = kmeny(title);
  const vse: Kandidat[] = [];
  const zkus = async (f: () => Promise<Kandidat[]>, co: string) => {
    try {
      vse.push(...(await f()));
    } catch (e) {
      console.warn(`  ! ${co}: ${(e as Error).message}`);
    }
  };
  const kratky = zkratit(title);
  await zkus(() => zWikipedie(title, recept), "wikipedia");
  if (kratky && !vse.length) await zkus(() => zWikipedie(kratky, kmeny(kratky)), "wikipedia (zkrácený název)");
  await zkus(() => zCommonsHledani(title, recept), "commons");
  if (kratky) await zkus(() => zCommonsHledani(kratky, kmeny(kratky)), "commons (zkrácený název)");
  // „Třešňová bublanina“ → článek „Bublanina“ (podstatné jméno na konci); slabší shoda, nižší skóre
  const slova = (kratky ?? title).split(/\s+/);
  const hlava = slova.length >= 2 ? slova[slova.length - 1] : null;
  const hlavaVelka = hlava ? hlava[0].toUpperCase() + hlava.slice(1) : null;
  if (hlavaVelka && !vse.some((k) => k.skore >= 4)) await zkus(() => zWikipedie(hlavaVelka, kmeny(hlavaVelka), 3), "wikipedia (podstatné jméno)");
  if (!vse.some((k) => k.skore >= 4)) {
    await zkus(() => zKuchyneLidlu(title, recept), "kuchynelidlu");
    if (hlavaVelka && !vse.some((k) => k.odkud === "kuchynelidlu")) await zkus(() => zKuchyneLidlu(title, kmeny(hlavaVelka)), "kuchynelidlu (podstatné jméno)");
  }
  const videno = new Set<string>();
  return vse
    .filter((k) => (videno.has(k.zdroj) ? false : (videno.add(k.zdroj), true)))
    .sort((a, b) => b.skore - a.skore);
}

// ---------- převod jako upload (src/lib/photos.ts processAndSavePhoto) ----------
async function prevedDo(buffer: Buffer, plna: string, nahled: string) {
  await sharp(buffer).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toFile(plna);
  await sharp(buffer).rotate().resize(800, 600, { fit: "cover", position: "centre" }).webp({ quality: 80 }).toFile(nahled);
}

async function stahniObrazek(url: string): Promise<{ buf: Buffer; w: number; h: number }> {
  const buf = Buffer.from(await (await stahni(url, "image/*")).arrayBuffer());
  const m = await sharp(buf).rotate().metadata();
  const [w, h] = (m.orientation ?? 1) >= 5 ? [m.height ?? 0, m.width ?? 0] : [m.width ?? 0, m.height ?? 0];
  return { buf, w, h };
}

// ---------- návrh ----------
type Polozka = {
  id: number;
  title: string;
  photo_key: string; // dnešní kartička
  vybrano: (Kandidat & { soubor: string; nahled: string }) | null;
  dalsi: (Kandidat & { soubor: string })[];
};

type Radek = { id: number; title: string; photo_key: string; photo_placeholder: boolean };

async function suchyBeh(client: PoolClient) {
  await client.query("BEGIN READ ONLY");
  const { rows } = await client.query<Radek>(
    `SELECT id, title, photo_key, photo_placeholder FROM recipes
      WHERE deleted_at IS NULL AND photo_placeholder ${idFiltr?.length ? "AND id = ANY($1::int[])" : ""}
      ORDER BY id`,
    idFiltr?.length ? [idFiltr] : []
  );
  await client.query("COMMIT");
  await fs.mkdir(tmpDir, { recursive: true });
  const navrh: Polozka[] = [];
  for (const r of rows) {
    const karta = path.join(uploadsDir, path.basename(r.photo_key));
    if (!(await jeKarticka(karta))) {
      console.log(`${r.id} | ${r.title} | přeskočeno: ${karta} nemá podpis kartičky (nebo chybí)`);
      continue;
    }
    console.log(`… ${r.id} ${r.title}`);
    const kandidati = await najdiKandidaty(r.title);
    const polozka: Polozka = { id: r.id, title: r.title, photo_key: r.photo_key, vybrano: null, dalsi: [] };
    let n = 0;
    for (const k of kandidati) {
      if (n >= KANDIDATU_NA_RECEPT) break;
      try {
        const { buf, w, h } = await stahniObrazek(k.url);
        if (Math.min(w, h) < MIN_STRANA) {
          console.log(`  - ${k.popis}: ${w}×${h} < ${MIN_STRANA} px, vyřazeno`);
          continue;
        }
        n++;
        const zaklad = path.join(tmpDir, `${r.id}-${n}`);
        await fs.writeFile(`${zaklad}-original${path.extname(new URL(k.url).pathname).toLowerCase() || ".jpg"}`, buf);
        await prevedDo(buf, `${zaklad}.webp`, `${zaklad}-thumb.webp`);
        const s = { ...k, sirka: w, vyska: h, soubor: `${zaklad}.webp` };
        if (!polozka.vybrano) polozka.vybrano = { ...s, nahled: `${zaklad}-thumb.webp` };
        else polozka.dalsi.push(s);
      } catch (e) {
        console.warn(`  ! ${k.url}: ${(e as Error).message}`);
      }
    }
    navrh.push(polozka);
  }
  const soubor = path.join(tmpDir, "navrh.json");
  await fs.writeFile(soubor, JSON.stringify(navrh, null, 2));
  console.log("\nid | název | zdroj | licence | rozměry");
  for (const p of navrh) {
    const v = p.vybrano;
    console.log(v ? `${p.id} | ${p.title} | ${v.zdroj} | ${v.licence} | ${v.sirka}×${v.vyska}` : `${p.id} | ${p.title} | — nic vhodného | | `);
  }
  console.log(`\nNávrh: ${soubor} (vybranou fotku lze v JSON vyměnit za některou z „dalsi“ nebo položku smazat).`);
  console.log("Zápis: --zapsat --navrh " + soubor);
}

async function zapis(client: PoolClient) {
  if (!navrhSoubor) throw new Error("--zapsat potřebuje --navrh <navrh.json> ze suchého běhu");
  const col = await client.query(
    `SELECT 1 FROM information_schema.columns WHERE table_name = 'recipes' AND column_name = 'photo_source'`
  );
  if (!col.rowCount) throw new Error("Chybí sloupec recipes.photo_source: nejdřív npm run db:migrate:appka");
  const { processAndSavePhoto, deletePhotoFile, UPLOAD_DIR } = await import("../src/lib/photos");
  if (path.resolve(UPLOAD_DIR) !== uploadsDir) throw new Error(`Spusť z kořene appky (${UPLOAD_DIR} ≠ ${uploadsDir})`);
  const navrh = JSON.parse(await fs.readFile(navrhSoubor, "utf8")) as Polozka[];
  const stareKarty: string[] = [];
  for (const p of navrh) {
    if (idFiltr?.length && !idFiltr.includes(p.id)) continue;
    const v = p.vybrano;
    if (!v) continue;
    if (!(await jeKarticka(path.join(uploadsDir, path.basename(p.photo_key))))) {
      console.log(`${p.id} | ${p.title} | přeskočeno: dnešní soubor není kartička`);
      continue;
    }
    let novy: string | null = null;
    try {
      const { buf, w, h } = await stahniObrazek(v.url);
      if (Math.min(w, h) < MIN_STRANA) throw new Error(`${w}×${h} < ${MIN_STRANA} px`);
      novy = await processAndSavePhoto(buf);
      await client.query("BEGIN");
      const res = await client.query(
        `UPDATE recipes SET photo_key = $2, photo_placeholder = false, photo_source = $3, updated_at = now()
          WHERE id = $1 AND photo_placeholder AND photo_key = $4 AND deleted_at IS NULL`,
        [p.id, novy, v.zdroj, p.photo_key]
      );
      if (res.rowCount !== 1) {
        await client.query("ROLLBACK");
        await deletePhotoFile(novy);
        console.log(`${p.id} | ${p.title} | přeskočeno: recept už kartičku nemá (nebo se změnil)`);
        continue;
      }
      await client.query("COMMIT");
      stareKarty.push(p.photo_key);
      console.log(`${p.id} | ${p.title} | zapsáno ${novy} ← ${v.zdroj}`);
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      if (novy) await deletePhotoFile(novy);
      console.warn(`${p.id} | ${p.title} | chyba: ${(e as Error).message}`);
    }
  }
  if (stareKarty.length) console.log(`\nStaré kartičky zůstaly v ${uploadsDir} (nesmazány):\n${stareKarty.join("\n")}`);
}

async function main() {
  const { pool } = await import("../src/db");
  const client = await pool.connect();
  try {
    if (zapsat) await zapis(client);
    else await suchyBeh(client);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
