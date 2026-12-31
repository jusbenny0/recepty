import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import sharp, { Metadata } from "sharp";
import { pool } from "@/db";
export { getPhotoUrl } from "./photo-utils";

/** Kdo fotku nahrál (tabulka uploads, D1). Nepovinné: bez userId se řádek zapíše s user_id NULL. */
export interface UploadOwner {
  userId?: string | null;
  placeholder?: boolean;
}

/**
 * Zapíše fotku do tabulky uploads (vlastník, velikost plné fotky + náhledu). D1 tabulku jen plní,
 * nic ji nečte; proto se chyba jen zaloguje a nahrávání fotky nikdy neshodí (chování beze změny).
 */
async function recordUpload(key: string, bytes: number, owner: UploadOwner | undefined): Promise<void> {
  try {
    await pool.query(
      `INSERT INTO uploads (key, user_id, bytes, placeholder) VALUES ($1, $2, $3, $4) ON CONFLICT (key) DO NOTHING`,
      [key, owner?.userId ?? null, bytes, Boolean(owner?.placeholder)]
    );
  } catch (err) {
    console.error(`[uploads] záznam fotky ${key} se nepodařilo uložit:`, err);
  }
}

async function forgetUpload(key: string): Promise<void> {
  try {
    await pool.query(`DELETE FROM uploads WHERE key = $1`, [key]);
  } catch (err) {
    console.error(`[uploads] záznam fotky ${key} se nepodařilo smazat:`, err);
  }
}

export const UPLOAD_DIR = path.join(process.cwd(), "data", "uploads");
export const THUMB_DIR = path.join(UPLOAD_DIR, "thumb");
export const MAX_PHOTO_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const ALLOWED_IMAGE_FORMATS = new Set([
  "jpeg",
  "jpg",
  "png",
  "webp",
  "gif",
  "avif",
  "tiff",
  "heif",
  "heic",
]);

export async function ensureUploadDir(): Promise<void> {
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  await fs.mkdir(THUMB_DIR, { recursive: true });
}

export async function processPhoto(buffer: Buffer): Promise<Buffer> {
  if (buffer.length > MAX_PHOTO_SIZE_BYTES) {
    throw new Error("Soubor přesahuje maximální povolenou velikost 10 MB");
  }

  // Validate actual content using sharp
  let metadata: Metadata;
  try {
    metadata = await sharp(buffer).metadata();
  } catch {
    throw new Error("Nahraný soubor není platný obrázek");
  }

  if (!metadata.format || !ALLOWED_IMAGE_FORMATS.has(metadata.format.toLowerCase())) {
    throw new Error(`Nepodporovaný formát obrázku (${metadata.format || "neznámý"})`);
  }

  // Process full image:
  // - auto-orient (.rotate())
  // - resize max 1600px inside
  // - convert to webp quality 80
  // - strip EXIF (default behavior in sharp without .withMetadata())
  return sharp(buffer)
    .rotate()
    .resize(1600, 1600, {
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 80 })
    .toBuffer();

}

export async function processAndSavePhoto(buffer: Buffer, owner?: UploadOwner): Promise<string> {
  const processedBuffer = await processPhoto(buffer);
  await ensureUploadDir();
  // Process thumbnail (800x600 cover — sharp on Retina displays)
  const thumbBuffer = await sharp(buffer)
    .rotate()
    .resize(800, 600, {
      fit: "cover",
      position: "centre",
    })
    .webp({ quality: 80 })
    .toBuffer();

  const photoKey = `${crypto.randomUUID()}.webp`;
  const filePath = path.join(UPLOAD_DIR, photoKey);
  const thumbPath = path.join(THUMB_DIR, photoKey);

  await fs.writeFile(filePath, processedBuffer);
  await fs.writeFile(thumbPath, thumbBuffer);
  await recordUpload(photoKey, processedBuffer.length + thumbBuffer.length, owner);

  return photoKey;
}

export async function deletePhotoFile(photoKey: string): Promise<void> {
  if (!photoKey) return;
  // Prevent path traversal
  const safeFilename = path.basename(photoKey);
  const filePath = path.join(UPLOAD_DIR, safeFilename);
  const thumbPath = path.join(THUMB_DIR, safeFilename);

  try {
    await fs.unlink(filePath);
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error(`Chyba při mazání souboru ${filePath}:`, err);
    }
  }

  try {
    await fs.unlink(thumbPath);
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error(`Chyba při mazání souboru miniatury ${thumbPath}:`, err);
    }
  }
  await forgetUpload(safeFilename);
}

export async function getPhotoBuffer(photoKey: string, isThumb = false): Promise<Buffer | null> {
  if (!photoKey) return null;
  const safeFilename = path.basename(photoKey);

  if (isThumb) {
    const thumbPath = path.join(THUMB_DIR, safeFilename);
    try {
      return await fs.readFile(thumbPath);
    } catch {
      // If thumbnail doesn't exist yet (e.g. legacy uploaded photo), generate from full photo on demand
      const fullPath = path.join(UPLOAD_DIR, safeFilename);
      try {
        const fullBuffer = await fs.readFile(fullPath);
        const thumbBuffer = await sharp(fullBuffer)
          .rotate()
          .resize(800, 600, {
            fit: "cover",
            position: "centre",
          })
          .webp({ quality: 80 })
          .toBuffer();

        await ensureUploadDir();
        await fs.writeFile(thumbPath, thumbBuffer).catch(() => {});
        return thumbBuffer;
      } catch {
        return null;
      }
    }
  }

  const filePath = path.join(UPLOAD_DIR, safeFilename);
  try {
    return await fs.readFile(filePath);
  } catch {
    return null;
  }
}

/**
 * Zkopíruje fotku (i miniaturu) pod nový klíč, aby kopie receptu nezávisela na originálu.
 * Vrací nový klíč, nebo null, když zdrojový soubor chybí.
 */
export async function copyPhotoFile(photoKey: string, owner?: UploadOwner): Promise<string | null> {
  if (!photoKey) return null;
  const safeFilename = path.basename(photoKey);
  const ext = path.extname(safeFilename) || ".webp";
  const newKey = `${crypto.randomUUID()}${ext}`;
  await ensureUploadDir();
  try {
    await fs.copyFile(path.join(UPLOAD_DIR, safeFilename), path.join(UPLOAD_DIR, newKey));
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
  // miniatura je nepovinná (getPhotoBuffer ji případně vytvoří z plné fotky)
  await fs.copyFile(path.join(THUMB_DIR, safeFilename), path.join(THUMB_DIR, newKey)).catch(() => {});
  const size = async (p: string) => (await fs.stat(p).catch(() => null))?.size ?? 0;
  await recordUpload(newKey, (await size(path.join(UPLOAD_DIR, newKey))) + (await size(path.join(THUMB_DIR, newKey))), owner);
  return newKey;
}
