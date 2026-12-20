/**
 * Zápis jedné fotky z webu místo kartičky (scripts/fotky-z-webu.ts --zapsat, test scripts/test-fotky.sh).
 * Samostatný modul bez main(), aby ho šlo importovat v testu.
 *
 * Kartička = 1200×900 a všech 8 bodů u okrajů v jedné barvě palety (src/lib/placeholder-photo.ts).
 * Zápis: soubor stejnou funkcí jako upload (processAndSavePhoto, vlastník = vlastník receptu,
 * placeholder = false), v jedné transakci UPDATE recipes (photo_key, photo_placeholder, photo_source,
 * photo_credit) a řádek uploads (vytvořit, nebo aktualizovat). Když se recept mezitím změnil, nic.
 */
import fs from "fs/promises";
import path from "path";
import sharp from "sharp";
import type { PoolClient } from "pg";
import { BARVY } from "../src/lib/placeholder-photo";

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

/** Ověří, že DB má všechno, co zápis potřebuje (jinak by recordUpload chybu jen zalogoval). */
export async function kontrolaSchematu(client: PoolClient): Promise<void> {
  const r = await client.query<{ c: string }>(
    `SELECT column_name AS c FROM information_schema.columns
      WHERE table_name = 'recipes' AND column_name IN ('photo_source', 'photo_credit')`
  );
  if (r.rowCount !== 2) throw new Error("Chybí sloupce recipes.photo_source / photo_credit: nejdřív npm run db:migrate:appka");
  const u = await client.query(`SELECT to_regclass('uploads') IS NOT NULL AS ok`);
  if (!u.rows[0]?.ok) throw new Error("Chybí tabulka uploads (D1): nejdřív npm run db:migrate:appka");
}

export type VysledekZapisu =
  | { stav: "zapsano"; novy: string; userId: string | null }
  | { stav: "neni-karticka" | "zmeneno" };

/**
 * Zapíše fotku `buf` k receptu `id`, jen když má pořád kartičku `staryKlic`.
 * Chyba = výjimka; nový soubor se v tom případě smaže a DB zůstane beze změny.
 */
export async function zapsatFotku(
  client: PoolClient,
  p: { id: number; staryKlic: string; buf: Buffer; zdroj: string; kredit: string | null; uploadsDir: string }
): Promise<VysledekZapisu> {
  const { processAndSavePhoto, deletePhotoFile } = await import("../src/lib/photos");
  if (!(await jeKarticka(path.join(p.uploadsDir, path.basename(p.staryKlic))))) return { stav: "neni-karticka" };
  const pred = await client.query<{ user_id: string | null }>(
    `SELECT user_id FROM recipes WHERE id = $1 AND photo_placeholder AND photo_key = $2 AND deleted_at IS NULL`,
    [p.id, p.staryKlic]
  );
  if (pred.rowCount !== 1) return { stav: "zmeneno" };
  const userId = pred.rows[0].user_id;

  const novy = await processAndSavePhoto(p.buf, { userId, placeholder: false });
  try {
    await client.query("BEGIN");
    const res = await client.query(
      `UPDATE recipes SET photo_key = $2, photo_placeholder = false, photo_source = $3, photo_credit = $4, updated_at = now()
        WHERE id = $1 AND photo_placeholder AND photo_key = $5 AND deleted_at IS NULL`,
      [p.id, novy, p.zdroj, p.kredit, p.staryKlic]
    );
    if (res.rowCount !== 1) {
      await client.query("ROLLBACK");
      await deletePhotoFile(novy);
      return { stav: "zmeneno" };
    }
    const size = async (f: string) => (await fs.stat(f).catch(() => null))?.size ?? 0;
    const bytes = (await size(path.join(p.uploadsDir, novy))) + (await size(path.join(p.uploadsDir, "thumb", novy)));
    // processAndSavePhoto řádek zapisuje mimo transakci a chybu jen loguje: tady ho vytvořit nebo srovnat
    await client.query(
      `INSERT INTO uploads (key, user_id, bytes, placeholder) VALUES ($1, $2, $3, false)
       ON CONFLICT (key) DO UPDATE SET user_id = EXCLUDED.user_id, bytes = EXCLUDED.bytes, placeholder = false`,
      [novy, userId, bytes]
    );
    await client.query("COMMIT");
    return { stav: "zapsano", novy, userId };
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    await deletePhotoFile(novy);
    throw e;
  }
}

/** „Jan Sapák“ + „CC BY-SA 4.0“ → „Jan Sapák, CC BY-SA 4.0“; bez autora jen licence. */
export function sestavKredit(autor: string, licence: string): string {
  const a = autor
    .replace(/\b(own work|vlastní dílo|self-photographed|selbst fotografiert)\b/gi, "")
    .replace(/\s*[-–,;:]\s*$/g, "")
    .replace(/^\s*[-–,;:]\s*/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const bezAutora = !a || /^(neuveden|unknown|anonymous|neznámý)$/i.test(a);
  return (bezAutora ? licence : `${a.slice(0, 80)}, ${licence}`).trim();
}
