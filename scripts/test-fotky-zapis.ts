/**
 * Zápis fotky z webu místo kartičky (scripts/fotky-zapis.ts) proti lokální testovací DB, bez sítě.
 * Volá scripts/test-fotky.sh:  node --env-file=.env.test --import tsx scripts/test-fotky-zapis.ts <idKarticky> <idSFotkou>
 * Na stdout JSON { novy, stary } pro další kroky (API, web, kopie, nahrání vlastní fotky).
 */
import "./test-guard";
import path from "path";
import fs from "fs/promises";
import sharp from "sharp";
import { pool } from "../src/db";
import { processAndSavePhoto, deletePhotoFile, UPLOAD_DIR } from "../src/lib/photos";
import { placeholderPhoto } from "../src/lib/placeholder-photo";
import { jeKarticka, kontrolaSchematu, sestavKredit, zapsatFotku } from "./fotky-zapis";
import { photoCreditInfo } from "../src/components/recipe/PhotoCredit";

let fail = 0;
const ok = (name: string, cond: boolean, info = "") => {
  if (cond) console.error(`  ok   ${name}`);
  else {
    fail++;
    console.error(`  FAIL ${name} ${info}`);
  }
};

async function main() {
  const [idK, idF] = process.argv.slice(2).map(Number);
  const client = await pool.connect();
  try {
    await kontrolaSchematu(client);
    ok("schéma: photo_source, photo_credit, uploads", true);

    // kredit a odkaz
    ok("kredit: autor + licence", sestavKredit("Jan Sapák", "CC BY-SA 4.0") === "Jan Sapák, CC BY-SA 4.0");
    ok("kredit: „Own work“ pryč", sestavKredit("Own work", "CC0") === "CC0", sestavKredit("Own work", "CC0"));
    ok("kredit: bez autora jen licence", sestavKredit("neuveden", "Public domain") === "Public domain");
    ok("odkaz: javascript: se nezobrazí", photoCreditInfo("javascript:alert(1)", "x") === null);
    ok("odkaz: bez kreditu název webu", photoCreditInfo("https://commons.wikimedia.org/wiki/File:A.jpg", null)?.text === "commons.wikimedia.org");
    ok("odkaz: bez zdroje nic", photoCreditInfo(null, "Jan, CC0") === null);

    // recept idK dostane kartičku (jako POST bez fotky)
    const { rows: [r] } = await client.query(`SELECT user_id, title, photo_key FROM recipes WHERE id = $1`, [idK]);
    const stary = await processAndSavePhoto(await placeholderPhoto(r.title, 0, "RECEPTÁŘ"), { userId: r.user_id, placeholder: true });
    await client.query(`UPDATE recipes SET photo_key = $2, photo_placeholder = true WHERE id = $1`, [idK, stary]);
    await deletePhotoFile(r.photo_key); // původní fotka fixture by jinak zůstala na disku
    ok("kartička má podpis", await jeKarticka(path.join(UPLOAD_DIR, stary)));

    const buf = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: { r: 180, g: 120, b: 60 } } })
      .composite([{ input: Buffer.from(`<svg width="1600" height="1200"><circle cx="800" cy="600" r="400" fill="#f4e4c0"/></svg>`) }])
      .jpeg()
      .toBuffer();
    const zdroj = "https://commons.wikimedia.org/wiki/File:Test_jidlo.jpg";
    const kredit = "Test Autor, CC BY-SA 4.0";

    // recept s vlastní fotkou se nepřepíše
    const { rows: [f] } = await client.query(`SELECT photo_key FROM recipes WHERE id = $1`, [idF]);
    const r1 = await zapsatFotku(client, { id: idF, staryKlic: f.photo_key, buf, zdroj, kredit, uploadsDir: UPLOAD_DIR });
    ok("vlastní fotka: nic", r1.stav === "neni-karticka", r1.stav);

    // jiný photo_key než v návrhu: nic
    const r2 = await zapsatFotku(client, { id: idK, staryKlic: f.photo_key, buf, zdroj, kredit, uploadsDir: UPLOAD_DIR });
    ok("cizí klíč v návrhu: nic", r2.stav !== "zapsano", r2.stav);

    const r3 = await zapsatFotku(client, { id: idK, staryKlic: stary, buf, zdroj, kredit, uploadsDir: UPLOAD_DIR });
    ok("kartička → zapsáno", r3.stav === "zapsano", r3.stav);
    const novy = r3.stav === "zapsano" ? r3.novy : "";
    const { rows: [po] } = await client.query(
      `SELECT photo_key, photo_placeholder, photo_source, photo_credit FROM recipes WHERE id = $1`, [idK]);
    ok("recept: nový klíč, bez kartičky, zdroj a kredit",
      po.photo_key === novy && !po.photo_placeholder && po.photo_source === zdroj && po.photo_credit === kredit, JSON.stringify(po));
    const { rows: up } = await client.query(`SELECT user_id, bytes, placeholder FROM uploads WHERE key = $1`, [novy]);
    ok("uploads: vlastník receptu, placeholder false, velikost", up.length === 1 && up[0].user_id === r.user_id && !up[0].placeholder && up[0].bytes > 0, JSON.stringify(up));
    const m = await sharp(path.join(UPLOAD_DIR, novy)).metadata();
    ok("soubor jako upload: webp 1600", m.format === "webp" && m.width === 1600, `${m.format} ${m.width}`);
    ok("miniatura existuje", Boolean(await fs.stat(path.join(UPLOAD_DIR, "thumb", novy)).catch(() => null)));

    const r4 = await zapsatFotku(client, { id: idK, staryKlic: stary, buf, zdroj, kredit, uploadsDir: UPLOAD_DIR });
    ok("podruhé: nic (recept už kartičku nemá)", r4.stav === "zmeneno", r4.stav);
    const { rows: [n] } = await client.query(`SELECT count(*)::int AS n FROM uploads WHERE user_id = $1 AND NOT placeholder AND key <> $2 AND created_at > now() - interval '1 minute' AND key NOT IN (SELECT photo_key FROM recipes)`, [r.user_id, novy]);
    ok("po odmítnutém zápisu nezůstal soubor v uploads", n.n === 0, String(n.n));

    console.log(JSON.stringify({ novy, stary }));
  } finally {
    client.release();
    await pool.end();
  }
  if (fail) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
