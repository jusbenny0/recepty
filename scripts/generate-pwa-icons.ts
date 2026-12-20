import fs from "fs";
import path from "path";
import sharp from "sharp";

// PWA ikony z jednoho zdroje: public/icons/icon.svg (brand „Hrnec“, cihlová plocha #9c3b22
// a krémový hrnec #fffaf4, docs/DESIGN.md). Hrnec leží uprostřed v bezpečné zóně, takže
// stejný obrázek slouží jako „any“ i „maskable“.
// Spuštění: npx tsx scripts/generate-pwa-icons.ts
//
// iOS (apple-touch-icon) průhlednost neumí, místo ní kreslí černou; proto flatten na cihlovou
// a PNG bez alfa kanálu u všech velikostí.
const PUBLIC_DIR = path.join(process.cwd(), "public");
const ICONS_DIR = path.join(PUBLIC_DIR, "icons");
const BRICK = "#9c3b22";

const svg = fs.readFileSync(path.join(ICONS_DIR, "icon.svg"));

async function render(size: number, out: string) {
  await sharp(svg, { density: Math.ceil((72 * size) / 108) + 72 })
    .resize(size, size)
    .flatten({ background: BRICK })
    .removeAlpha()
    .png()
    .toFile(out);
  const meta = await sharp(out).metadata();
  if (meta.width !== size || meta.height !== size || meta.hasAlpha) {
    throw new Error(`${out}: ${meta.width}×${meta.height}, alfa ${meta.hasAlpha}`);
  }
  console.log(`✓ ${path.relative(process.cwd(), out)} ${size}×${size}, bez alfa kanálu`);
}

async function generate() {
  await render(192, path.join(ICONS_DIR, "icon-192.png"));
  await render(512, path.join(ICONS_DIR, "icon-512.png"));
  await render(180, path.join(PUBLIC_DIR, "apple-touch-icon.png"));
}

generate().catch((err) => {
  console.error("Ikony se nepodařilo vygenerovat:", err);
  process.exit(1);
});
