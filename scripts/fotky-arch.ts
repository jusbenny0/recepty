/**
 * Kontaktní arch návrhu fotek (scripts/fotky-z-webu.ts): mřížka náhledů s id, názvem, autorem/licencí a zdrojem.
 *
 *   npx tsx scripts/fotky-arch.ts --navrh DIR/navrh.json --out DIR/arch            → arch-01.jpg… (6×4, vybraná fotka, „NIC“)
 *   npx tsx scripts/fotky-arch.ts --navrh DIR/navrh.json --out DIR/kontrola --kandidati → řádek = recept, sloupce = kandidáti
 *
 * Náhled je výřez 4:3 jako na webu (miniatura 800×600 cover). Cesty v návrhu jsou relativně k navrh.json.
 * Na konci vypíše souhrn: kolik fotek, kolik nic, jaké licence.
 */
import fs from "fs/promises";
import path from "path";
import sharp from "sharp";

type K = { url: string; zdroj: string; licence: string; kredit?: string; autor: string; popis: string; original?: string; soubor?: string; nahled?: string };
type P = { id: number; title: string; vybrano: K | null; dalsi: K[] };

const args = process.argv.slice(2);
const arg = (n: string) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const navrhSoubor = path.resolve(arg("--navrh") ?? "navrh.json");
const out = path.resolve(arg("--out") ?? path.dirname(navrhSoubor));
const kandidati = args.includes("--kandidati");
const prefix = arg("--prefix") ?? (kandidati ? "kontrola" : "arch");

const esc = (s: string) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
const zkrat = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const souborZeZdroje = (z: string) => {
  try {
    const u = new URL(z);
    return decodeURIComponent(u.pathname.split("/").pop() ?? u.host).replace(/^File:/, "").replace(/_/g, " ");
  } catch {
    return z;
  }
};

async function nahled(k: K, w: number, h: number): Promise<Buffer> {
  const zaklad = path.dirname(navrhSoubor);
  for (const f of [k.nahled, k.soubor, k.original]) {
    if (!f) continue;
    const p = path.resolve(zaklad, f);
    if (await fs.stat(p).catch(() => null)) return sharp(p).rotate().resize(w, h, { fit: "cover", position: "centre" }).toBuffer();
  }
  return sharp({ create: { width: w, height: h, channels: 3, background: "#999" } }).png().toBuffer();
}

async function bunka(w: number, h: number, nadpis: string, k: K | null, maly: string[]): Promise<Buffer> {
  const pod = 22 + 16 * maly.length + 10;
  const img = k
    ? await nahled(k, w, h)
    : await sharp({ create: { width: w, height: h, channels: 3, background: "#e8e2da" } })
        .composite([{ input: Buffer.from(`<svg width="${w}" height="${h}"><text x="${w / 2}" y="${h / 2 + 18}" font-family="DejaVu Sans" font-size="54" font-weight="bold" fill="#9c3b22" text-anchor="middle">NIC</text></svg>`) }])
        .png()
        .toBuffer();
  const text = `<svg width="${w}" height="${pod}">
    <rect width="100%" height="100%" fill="#fffaf3"/>
    <text x="6" y="18" font-family="DejaVu Sans" font-size="15" font-weight="bold" fill="#2a1a12">${esc(zkrat(nadpis, Math.floor(w / 8.6)))}</text>
    ${maly.map((m, i) => `<text x="6" y="${36 + i * 16}" font-family="DejaVu Sans" font-size="12" fill="#5c4436">${esc(zkrat(m, Math.floor(w / 6.6)))}</text>`).join("")}
  </svg>`;
  return sharp({ create: { width: w, height: h + pod, channels: 3, background: "#fffaf3" } })
    .composite([{ input: img, top: 0, left: 0 }, { input: Buffer.from(text), top: h, left: 0 }])
    .png()
    .toBuffer();
}

async function strana(bunky: Buffer[], sloupcu: number, w: number, bh: number, titulek: string, soubor: string) {
  const mezera = 10, hlava = 40;
  const radku = Math.ceil(bunky.length / sloupcu);
  const W = sloupcu * w + (sloupcu + 1) * mezera;
  const H = hlava + radku * bh + (radku + 1) * mezera;
  const comp = bunky.map((b, i) => ({ input: b, left: mezera + (i % sloupcu) * (w + mezera), top: hlava + mezera + Math.floor(i / sloupcu) * (bh + mezera) }));
  comp.push({ input: Buffer.from(`<svg width="${W}" height="${hlava}"><text x="${mezera}" y="28" font-family="DejaVu Sans" font-size="20" font-weight="bold" fill="#2a1a12">${esc(titulek)}</text></svg>`), left: 0, top: 0 });
  await sharp({ create: { width: W, height: H, channels: 3, background: "#f3ece3" } }).composite(comp).jpeg({ quality: 82 }).toFile(soubor);
  console.log(soubor);
}

async function main() {
  const navrh = (JSON.parse(await fs.readFile(navrhSoubor, "utf8")) as P[]).sort((a, b) => a.id - b.id);
  await fs.mkdir(out, { recursive: true });
  if (kandidati) {
    // kontrola: 4 recepty na stranu, řádek = recept, až 4 kandidáti (1 = vybraný)
    const w = 460, h = 345, naStranu = Number(arg("--na-stranu") ?? 4);
    for (let s = 0; s * naStranu < navrh.length; s++) {
      const bunky: Buffer[] = [];
      for (const p of navrh.slice(s * naStranu, (s + 1) * naStranu)) {
        const vse = [p.vybrano, ...p.dalsi].filter((k): k is K => k !== null).slice(0, 4);
        for (let i = 0; i < 4; i++) {
          const k = vse[i] ?? null;
          bunky.push(await bunka(w, h, `${p.id} #${i + 1} ${p.title}`, k, k ? [k.kredit ?? `${k.autor}, ${k.licence}`, souborZeZdroje(k.zdroj)] : ["—", ""]));
        }
      }
      await strana(bunky, 4, w, h + 64, `Kandidáti ${s + 1}`, path.join(out, `${prefix}-${String(s + 1).padStart(2, "0")}.jpg`));
    }
  } else {
    const w = 320, h = 240, naStranu = 24;
    const stran = Math.ceil(navrh.length / naStranu);
    for (let s = 0; s < stran; s++) {
      const bunky: Buffer[] = [];
      for (const p of navrh.slice(s * naStranu, (s + 1) * naStranu)) {
        const k = p.vybrano;
        bunky.push(await bunka(w, h, `${p.id} ${p.title}`, k, k ? [k.kredit ?? `${k.autor}, ${k.licence}`, souborZeZdroje(k.zdroj)] : ["bez fotky (zůstane kartička)", ""]));
      }
      await strana(bunky, 6, w, h + 64, `Fotky z webu: návrh, strana ${s + 1}/${stran}`, path.join(out, `${prefix}-${String(s + 1).padStart(2, "0")}.jpg`));
    }
  }
  const s = navrh.filter((p) => p.vybrano);
  const lic = new Map<string, number>();
  for (const p of s) lic.set(p.vybrano!.licence, (lic.get(p.vybrano!.licence) ?? 0) + 1);
  console.log(`\nReceptů ${navrh.length}: fotka ${s.length}, nic ${navrh.length - s.length}.`);
  console.log("Licence: " + [...lic].sort((a, b) => b[1] - a[1]).map(([l, n]) => `${l} ${n}×`).join(", "));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
