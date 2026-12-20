/**
 * Fotky z webu pro recepty, které mají místo fotky vygenerovanou kartičku
 * (barevná plocha s názvem, src/lib/placeholder-photo.ts).
 *
 * Zdroje v pořadí (jen volné licence CC0 / public domain / CC BY / CC BY-SA):
 *   1. cs.wikipedia: hlavní obrázek článku se stejným názvem (pageimages) → soubor na Commons,
 *   2. Wikimedia Commons: vyhledávání souborů podle názvu (a zkráceného názvu),
 *   3. článek podle podstatného jména („Třešňová bublanina“ → „Bublanina“).
 * Komerční weby (Kuchyně Lidl apod.) ne: fotky jsou chráněné, bez licence k použití.
 *
 * Šetrně: jeden proces, za sebou, ≥ 2 s mezi požadavky na stejný web, vlastní User-Agent.
 *
 * Suchý běh (výchozí): do DB nic nezapíše (transakce READ ONLY), do data/uploads nic.
 * Stáhne kandidáty do --tmp, převede je stejně jako upload (webp 1600 + miniatura 800×600)
 * a průběžně (po každém receptu) zapisuje návrh; při novém spuštění hotová id přeskočí.
 *
 *   node --env-file=.env --import tsx scripts/fotky-z-webu.ts [--id 12,34] [--tmp DIR] [--uploads DIR] [--navrh OUT.json]
 *   … --seznam recepty.json  (místo DB: [{id, title, photo_key}], kartičky v --uploads)
 *
 * Zápis: jen podle zkontrolovaného návrhu (co se prohlédlo, to se zapíše):
 *
 *   node --env-file=.env --import tsx scripts/fotky-z-webu.ts --zapsat --navrh DIR/navrh.json [--id 12]
 *
 * Obrázek bere z originálu staženého při suchém běhu (pole `original`, cesta relativně k návrhu),
 * jen když chybí, stáhne `url`. Spouští se z kořene appky (soubory jdou do data/uploads stejnou
 * funkcí jako upload, řádek uploads s vlastníkem receptu). Recept se přepíše jen tehdy, když má
 * pořád kartičku: photo_placeholder = true, photo_key je stejný jako v návrhu A soubor má podpis
 * kartičky. Fotka nahraná v appce se nikdy nepřepíše. Stará kartička zůstane na disku (výpis na konci).
 * Potřebuje sloupce photo_source, photo_credit a tabulku uploads (npm run db:migrate:appka).
 */
import fs from "fs/promises";
import os from "os";
import path from "path";
import sharp from "sharp";
import type { PoolClient } from "pg";
import { jeKarticka, kontrolaSchematu, sestavKredit, zapsatFotku } from "./fotky-zapis";

const UA = "Mozilla/5.0 (X11; Linux x86_64) ReceptarFotky/1.0 (soukromy rodinny receptar)";
// Wikimedia chce u skriptů vlastní User-Agent bez „Mozilla“ (prohlížečový UA ze skriptu přísněji omezuje, 429)
const UA_WIKIMEDIA = "ReceptarFotky/1.0 (soukromy rodinny receptar; jednorazove doplneni fotek) node-fetch";
const uaPro = (host: string) => (/(^|\.)(wikipedia|wikimedia)\.org$/.test(host) ? UA_WIKIMEDIA : UA);
const MIN_STRANA = 800;
const PRODLEVA_MS = 2000;
const KANDIDATU_NA_RECEPT = 4;
const VOLNA_LICENCE = /^(cc0( 1\.0)?|public domain|pd|cc by(-sa)? [0-9.]+( [a-z]+)?)$/i;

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
const seznamSoubor = arg("--seznam");
// ručně vybrané soubory z Commons pro jeden recept (--id N --soubory "File:A.jpg|File:B.jpg"): jen ty, bez hledání
const rucniSoubory = arg("--soubory")?.split("|").map((t) => t.trim()).filter(Boolean);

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
    // originály na upload.wikimedia.org: 429 s Retry-After 600 s → kandidáta přeskočit, nečekat
    if (res.status === 429 && host === "upload.wikimedia.org") {
      await res.body?.cancel();
      throw new Error(`HTTP 429 (originál, přeskočeno) ${url}`);
    }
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
    if (pokus >= 3 || (pokus >= 2 && /too-busy/.test(d.error.code ?? ""))) throw new Error(`API ${d.error.code}: ${d.error.info ?? ""}`);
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
  odkud: "wikipedia" | "commons";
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
const II = "&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1200&iiextmetadatafilter=LicenseShortName|Artist|ImageDescription|ObjectName";

function zCommons(p: CommonsPage, odkud: Kandidat["odkud"], recept: string[], bonus: number, minShoda = 0): Kandidat | null {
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
  // další fotky z článku a články podle podstatného jména: aspoň jedno slovo názvu v popisu souboru
  if (shoda < Math.min(minShoda, recept.length)) return null;
  const licence = stripHtml(meta.LicenseShortName?.value) || "neznámá";
  // jen volné licence (CC0, PD, CC BY, CC BY-SA); ostatní (neznámá, GFDL bez CC, NC, ND…) vyřadit
  if (!VOLNA_LICENCE.test(licence)) return null;
  const volna = 1;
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

/**
 * Článek na cs.wikipedia: hlavní obrázek (pageimages, `bonus`) a další fotky z článku (bonus − 3).
 * Bez vyhledávání (CirrusSearch bývá „too busy“), jen dva dotazy: článek a imageinfo souborů.
 */
async function zWikipedie(title: string, recept: string[], bonus = 6): Promise<Kandidat[]> {
  const q = `https://cs.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageimages|images&piprop=name&imlimit=30&titles=${encodeURIComponent(title)}`;
  const d = await json<{ query?: { pages?: Record<string, { pageimage?: string; images?: { title: string }[] }> } }>(q);
  const stranka = Object.values(d.query?.pages ?? {})[0];
  if (!stranka) return [];
  const hlavni = stranka.pageimage ? "File:" + stranka.pageimage.replace(/_/g, " ") : null;
  const dalsi = (stranka.images ?? [])
    .map((i) => i.title.replace(/^Soubor:/, "File:"))
    .filter((t) => /\.(jpe?g|png)$/i.test(t) && t !== hlavni)
    .slice(0, 12);
  const tituly = [...(hlavni ? [hlavni] : []), ...dalsi];
  if (!tituly.length) return [];
  const c = await json<{ query?: { pages?: Record<string, CommonsPage> } }>(
    `${COMMONS}?action=query&format=json&titles=${encodeURIComponent(tituly.join("|"))}${II}`
  );
  return Object.values(c.query?.pages ?? {})
    .map((p) => (p.title === hlavni ? zCommons(p, "wikipedia", recept, bonus, bonus >= 6 ? 0 : 1) : zCommons(p, "wikipedia", recept, bonus - 3, 1)))
    .filter((k): k is Kandidat => k !== null);
}

// Commons hledání (CirrusSearch) při „too busy“ na 10 minut vypnout, ať se nečeká u každého receptu
let commonsHledaniOd = 0;
async function zCommonsHledani(dotaz: string, recept: string[]): Promise<Kandidat[]> {
  if (Date.now() < commonsHledaniOd) return [];
  const q = `${COMMONS}?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=15&gsrsearch=${encodeURIComponent(dotaz)}${II}`;
  let d: { query?: { pages?: Record<string, CommonsPage> } };
  try {
    d = await json<{ query?: { pages?: Record<string, CommonsPage> } }>(q);
  } catch (e) {
    if (/too-busy/.test((e as Error).message)) commonsHledaniOd = Date.now() + 10 * 60000;
    throw e;
  }
  return Object.values(d.query?.pages ?? {})
    .map((p) => zCommons(p, "commons", recept, 0))
    .filter((k): k is Kandidat => k !== null);
}

async function zeSouboru(tituly: string[]): Promise<Kandidat[]> {
  const c = await json<{ query?: { pages?: Record<string, CommonsPage> } }>(
    `${COMMONS}?action=query&format=json&titles=${encodeURIComponent(tituly.map((t) => (t.startsWith("File:") ? t : "File:" + t)).join("|"))}${II}`
  );
  const poradi = (t: string) => tituly.findIndex((x) => x.replace(/^File:/, "").replace(/_/g, " ") === t.replace(/^File:/, ""));
  return Object.values(c.query?.pages ?? {})
    .map((p) => zCommons(p, "commons", [], 100 - poradi(p.title)))
    .filter((k): k is Kandidat => k !== null);
}

async function najdiKandidaty(title: string): Promise<Kandidat[]> {
  if (rucniSoubory?.length) return (await zeSouboru(rucniSoubory)).sort((a, b) => b.skore - a.skore);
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
type Ulozeny = Kandidat & { original: string; soubor: string; kredit: string };
type Polozka = {
  id: number;
  title: string;
  photo_key: string; // dnešní kartička
  vybrano: (Ulozeny & { nahled: string }) | null;
  dalsi: Ulozeny[];
};

type Radek = { id: number; title: string; photo_key: string };

async function nactiRecepty(client: PoolClient | null): Promise<Radek[]> {
  if (seznamSoubor) {
    const vse = JSON.parse(await fs.readFile(seznamSoubor, "utf8")) as Radek[];
    return vse.filter((r) => !idFiltr?.length || idFiltr.includes(r.id)).sort((a, b) => a.id - b.id);
  }
  if (!client) throw new Error("bez --seznam je potřeba DB");
  await client.query("BEGIN READ ONLY");
  const { rows } = await client.query<Radek>(
    `SELECT id, title, photo_key FROM recipes
      WHERE deleted_at IS NULL AND photo_placeholder ${idFiltr?.length ? "AND id = ANY($1::int[])" : ""}
      ORDER BY id`,
    idFiltr?.length ? [idFiltr] : []
  );
  await client.query("COMMIT");
  return rows;
}

async function suchyBeh(client: PoolClient | null) {
  const rows = await nactiRecepty(client);
  await fs.mkdir(tmpDir, { recursive: true });
  const soubor = path.resolve(navrhSoubor ?? path.join(tmpDir, "navrh.json"));
  const kNavrhu = (f: string) => path.relative(path.dirname(soubor), f);
  // pokračování po přerušení: hotová id z dřívějšího běhu zůstanou
  const navrh: Polozka[] = JSON.parse(await fs.readFile(soubor, "utf8").catch(() => "[]"));
  const hotovo = new Set(navrh.map((p) => p.id));
  const uloz = async () => {
    navrh.sort((a, b) => a.id - b.id);
    await fs.writeFile(soubor + ".tmp", JSON.stringify(navrh, null, 2));
    await fs.rename(soubor + ".tmp", soubor);
  };
  for (const r of rows) {
    if (hotovo.has(r.id)) continue;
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
        const original = `${zaklad}-original${path.extname(new URL(k.url).pathname).toLowerCase() || ".jpg"}`;
        await fs.writeFile(original, buf);
        await prevedDo(buf, `${zaklad}.webp`, `${zaklad}-thumb.webp`);
        const s: Ulozeny = {
          ...k,
          sirka: w,
          vyska: h,
          kredit: sestavKredit(k.autor, k.licence),
          original: kNavrhu(original),
          soubor: kNavrhu(`${zaklad}.webp`),
        };
        if (!polozka.vybrano) polozka.vybrano = { ...s, nahled: kNavrhu(`${zaklad}-thumb.webp`) };
        else polozka.dalsi.push(s);
      } catch (e) {
        console.warn(`  ! ${k.url}: ${(e as Error).message}`);
      }
    }
    navrh.push(polozka);
    await uloz();
  }
  await uloz();
  console.log("\nid | název | zdroj | licence | rozměry");
  for (const p of navrh) {
    const v = p.vybrano;
    console.log(v ? `${p.id} | ${p.title} | ${v.zdroj} | ${v.licence} | ${v.sirka}×${v.vyska}` : `${p.id} | ${p.title} | — nic vhodného | | `);
  }
  console.log(`\nNávrh: ${soubor} (vybranou fotku lze v JSON vyměnit za některou z „dalsi“ nebo dát vybrano: null).`);
  console.log("Zápis: --zapsat --navrh " + soubor);
}

async function zapis(client: PoolClient) {
  if (!navrhSoubor) throw new Error("--zapsat potřebuje --navrh <navrh.json> ze suchého běhu");
  await kontrolaSchematu(client);
  const { UPLOAD_DIR } = await import("../src/lib/photos");
  if (path.resolve(UPLOAD_DIR) !== uploadsDir) throw new Error(`Spusť z kořene appky (${UPLOAD_DIR} ≠ ${uploadsDir})`);
  const navrh = JSON.parse(await fs.readFile(navrhSoubor, "utf8")) as Polozka[];
  const stareKarty: string[] = [];
  let zapsano = 0, preskoceno = 0, chyby = 0;
  for (const p of navrh) {
    if (idFiltr?.length && !idFiltr.includes(p.id)) continue;
    const v = p.vybrano;
    if (!v) continue;
    try {
      let buf: Buffer;
      const lokalni = v.original ? path.resolve(path.dirname(navrhSoubor), v.original) : null;
      const zDisku = lokalni ? await fs.readFile(lokalni).catch(() => null) : null;
      if (zDisku) buf = zDisku;
      else {
        console.log(`  ${p.id}: originál ${lokalni ?? "—"} chybí, stahuji ${v.url}`);
        buf = (await stahniObrazek(v.url)).buf;
      }
      const m = await sharp(buf).metadata();
      if (Math.min(m.width ?? 0, m.height ?? 0) < MIN_STRANA) throw new Error(`${m.width}×${m.height} < ${MIN_STRANA} px`);
      const kredit = (v.kredit ?? sestavKredit(v.autor, v.licence)) || null;
      const r = await zapsatFotku(client, { id: p.id, staryKlic: p.photo_key, buf, zdroj: v.zdroj, kredit, uploadsDir });
      if (r.stav === "zapsano") {
        zapsano++;
        stareKarty.push(p.photo_key);
        console.log(`${p.id} | ${p.title} | zapsáno ${r.novy} ← ${v.zdroj} (${kredit})`);
      } else {
        preskoceno++;
        console.log(`${p.id} | ${p.title} | přeskočeno: ${r.stav === "neni-karticka" ? "dnešní soubor není kartička" : "recept už kartičku nemá (nebo se změnil)"}`);
      }
    } catch (e) {
      chyby++;
      console.warn(`${p.id} | ${p.title} | chyba: ${(e as Error).message}`);
    }
  }
  console.log(`\nZapsáno ${zapsano}, přeskočeno ${preskoceno}, chyby ${chyby}.`);
  if (stareKarty.length) console.log(`Staré kartičky zůstaly v ${uploadsDir} (nesmazány):\n${stareKarty.join("\n")}`);
  if (chyby) process.exitCode = 1;
}

async function main() {
  if (!zapsat && seznamSoubor) return suchyBeh(null);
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
