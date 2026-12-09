import fs from "fs";
import path from "path";
import sharp from "sharp";

const ICONS_DIR = path.join(process.cwd(), "public", "icons");

if (!fs.existsSync(ICONS_DIR)) {
  fs.mkdirSync(ICONS_DIR, { recursive: true });
}

// Ikona Receptáře: zelený kruh (#23784a) na bílém, s bílou kuchařskou čapicí
// (tvar lucide-react "ChefHat"), žádný gradient. Kruh sahá až na okraje, takže
// po maskable ořezu zůstává plocha prakticky celá zelená.
const svgIcon = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" fill="#ffffff"/>
  <circle cx="256" cy="256" r="256" fill="#23784a"/>
  <g transform="translate(112, 112) scale(12)" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M17 21a1 1 0 0 0 1-1v-5.35c0-.457.316-.844.727-1.041a4 4 0 0 0-2.134-7.589 5 5 0 0 0-9.186 0 4 4 0 0 0-2.134 7.588c.411.198.727.585.727 1.041V20a1 1 0 0 0 1 1Z" />
    <path d="M6 17h12" />
  </g>
</svg>
`;

async function generate() {
  const svgBuffer = Buffer.from(svgIcon.trim());

  // Save raw SVG
  fs.writeFileSync(path.join(ICONS_DIR, "icon.svg"), svgBuffer);

  // Generate 192x192 PNG
  await sharp(svgBuffer)
    .resize(192, 192)
    .png()
    .toFile(path.join(ICONS_DIR, "icon-192.png"));
  console.log("✓ Generated icon-192.png");

  // Generate 512x512 PNG
  await sharp(svgBuffer)
    .resize(512, 512)
    .png()
    .toFile(path.join(ICONS_DIR, "icon-512.png"));
  console.log("✓ Generated icon-512.png");

  // Generate apple-touch-icon.png (180x180) in public
  await sharp(svgBuffer)
    .resize(180, 180)
    .png()
    .toFile(path.join(process.cwd(), "public", "apple-touch-icon.png"));
  console.log("✓ Generated apple-touch-icon.png");
}

generate().catch((err) => {
  console.error("Failed to generate icons:", err);
  process.exit(1);
});
