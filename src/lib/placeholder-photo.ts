/**
 * Zástupná fotka receptu bez vlastní fotky: barevná plocha 1200×900 s názvem.
 * Generuje se lokálně (sharp + SVG), nic se nestahuje.
 * Barvy z palety „Cihlová“ (stejná jako web a appka), krémové písmo.
 */
import { tagKeys } from "@/lib/tag-labels";
import sharp from "sharp";

export const BARVY = ["#9c3b22", "#2a1a12", "#5c4436", "#7a4a26", "#6e2a18", "#4a3326"];

function escapeXml(s: string) {
  return s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
}

/** Popisek zástupné fotky podle štítků (plán 6.11). */
export function placeholderLabel(tags: string[]): string {
  const t = tagKeys(tags);
  if (t.includes("obed")) return "RECEPTÁŘ · OBĚD";
  if (t.includes("polevka")) return "RECEPTÁŘ · POLÉVKA";
  return "RECEPTÁŘ";
}

/** Stálá barva pro stejný název: součet kódů znaků. */
export function placeholderIndex(title: string): number {
  let sum = 0;
  for (const ch of title) sum += ch.codePointAt(0) ?? 0;
  return sum;
}

/**
 * @param label nepovinný popisek nahoře (např. „RECEPTÁŘ · OBĚD“, viz placeholderLabel)
 */
export async function placeholderPhoto(title: string, index: number, label?: string): Promise<Buffer> {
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
    .map((l, i) => `<text x="80" y="${560 + (i - lines.length + 1) * 110}" font-family="Atkinson Hyperlegible Next, Atkinson Hyperlegible, sans-serif" font-weight="600" font-size="92" fill="#fffaf4">${escapeXml(l)}</text>`)
    .join("");
  const labelSvg = label
    ? `<text x="80" y="150" font-family="Atkinson Hyperlegible Next, Atkinson Hyperlegible, sans-serif" font-weight="600" font-size="40" letter-spacing="4" fill="#f3e1d3">${escapeXml(label)}</text>`
    : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="1200" height="900" fill="${bg}"/>${labelSvg}${text}<g transform="translate(80 700) scale(4)" fill="none" stroke="#f3e1d3" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h20"/><path d="M20 12v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8"/><path d="m4 8 16-6"/></g></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 85 }).toBuffer();
}
