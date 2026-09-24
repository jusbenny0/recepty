import fs from "fs";
import path from "path";
import sharp from "sharp";

const ICONS_DIR = path.join(process.cwd(), "public", "icons");

if (!fs.existsSync(ICONS_DIR)) {
  fs.mkdirSync(ICONS_DIR, { recursive: true });
}

// Beautiful vector icon for Receptář: rounded background with chef hat & cookbook bookmark
const svgIcon = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#4ade80"/>
      <stop offset="100%" stop-color="#22c55e"/>
    </linearGradient>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="12" stdDeviation="16" flood-color="#0f3653" flood-opacity="0.25"/>
    </filter>
  </defs>

  <!-- Background rounded rect -->
  <rect width="512" height="512" rx="128" fill="url(#bgGrad)"/>

  <!-- Inner circle subtle plate accent -->
  <circle cx="256" cy="256" r="190" fill="#ffffff" fill-opacity="0.15"/>

  <!-- Chef Hat / Cloche & Fork & Knife Icon in crisp #0f3653 & white -->
  <g filter="url(#shadow)" transform="translate(96, 96) scale(0.625)">
    <!-- Plate base -->
    <path d="M 64 360 C 64 380 448 380 448 360 C 448 340 64 340 64 360 Z" fill="#0f3653" opacity="0.9"/>
    <!-- Chef Hat main puffs -->
    <path d="M 120 320 L 392 320 C 400 320 408 312 408 304 C 408 270 380 250 360 240 C 390 200 380 140 330 110 C 310 98 285 96 264 102 C 248 70 200 60 165 82 C 145 95 132 118 132 142 C 90 155 70 205 90 246 C 100 268 114 285 120 320 Z" fill="#ffffff"/>
    <!-- Hat band ribbon -->
    <rect x="130" y="270" width="252" height="42" rx="10" fill="#0f3653"/>
    <!-- Cute heart in hat band -->
    <path d="M 256 300 C 256 300 240 286 240 278 C 240 272 245 268 251 268 C 254 268 256 270 256 270 C 256 270 258 268 261 268 C 267 268 272 272 272 278 C 272 286 256 300 256 300 Z" fill="#f43f5e"/>
    <!-- Small recipe bookmark badge -->
    <path d="M 340 220 L 370 220 L 370 280 L 355 268 L 340 280 Z" fill="#f59e0b"/>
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
