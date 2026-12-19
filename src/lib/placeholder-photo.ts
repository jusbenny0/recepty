/**
 * Zástupná fotka receptu bez vlastní fotky: barevná plocha 1200×900 s názvem.
 * Generuje se lokálně (sharp + SVG), nic se nestahuje.
 */
import sharp from "sharp";

const BARVY = ["#1b1c1e", "#7a2e1f", "#2f4a2a", "#5b4a1e", "#1f3550", "#4a2a4a"];

function escapeXml(s: string) {
  return s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
}

export async function placeholderPhoto(title: string, index: number): Promise<Buffer> {
  const bg = BARVY[index % BARVY.length];
  const words = title.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > 16) {
      lines.push(line.trim());
      line = w;
    } else {
      line += " " + w;
    }
  }
  if (line.trim()) lines.push(line.trim());
  const text = lines
    .map((l, i) => `<text x="80" y="${560 + (i - lines.length + 1) * 110}" font-family="sans-serif" font-weight="900" font-size="96" fill="#eef0ec">${escapeXml(l)}</text>`)
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="${bg}"/>${text}<text x="80" y="800" font-family="monospace" font-size="40" fill="#8d908c">RECEPTÁŘ · OBĚD</text></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer();
}
