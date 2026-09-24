/**
 * Tag color utility for F10.
 * Deterministic color palette generator from green/warm hues:
 * - 6 subtle pastel tints (green, mint, lime, teal-tint, amber-tint, emerald-tint)
 * - Full pastel fill (#dcfce7 style) with high-contrast text and delicate border
 */
export interface TagColorStyle {
  bg: string;
  text: string;
  border: string;
  hover: string;
}

const PALETTES: TagColorStyle[] = [
  // 1. Classic Pastel Green (#dcfce7 / #15803d)
  {
    bg: "bg-[#dcfce7]",
    text: "text-[#15803d]",
    border: "border-[#bbf7d0]",
    hover: "hover:bg-[#bbf7d0]",
  },
  // 2. Soft Mint (#ccfbf1 / #0f766e)
  {
    bg: "bg-[#ccfbf1]",
    text: "text-[#0f766e]",
    border: "border-[#99f6e4]",
    hover: "hover:bg-[#99f6e4]",
  },
  // 3. Gentle Lime (#ecfccb / #3f6212)
  {
    bg: "bg-[#ecfccb]",
    text: "text-[#3f6212]",
    border: "border-[#d9f99d]",
    hover: "hover:bg-[#d9f99d]",
  },
  // 4. Subtle Teal-Tint (#e0f2fe / #0369a1)
  {
    bg: "bg-[#e0f2fe]",
    text: "text-[#0369a1]",
    border: "border-[#bae6fd]",
    hover: "hover:bg-[#bae6fd]",
  },
  // 5. Warm Amber-Tint (#fef3c7 / #b45309)
  {
    bg: "bg-[#fef3c7]",
    text: "text-[#b45309]",
    border: "border-[#fde68a]",
    hover: "hover:bg-[#fde68a]",
  },
  // 6. Deep Emerald-Tint (#d1fae5 / #065f46)
  {
    bg: "bg-[#d1fae5]",
    text: "text-[#065f46]",
    border: "border-[#a7f3d0]",
    hover: "hover:bg-[#a7f3d0]",
  },
];

export function getTagColor(tag: string): TagColorStyle {
  if (!tag) return PALETTES[0];
  const clean = tag.toLowerCase().trim();
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) | 0;
  }
  const index = Math.abs(hash) % PALETTES.length;
  return PALETTES[index];
}
