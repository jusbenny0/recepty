/**
 * Štítky: jednotný tichý styl (docs/DESIGN.md). Dřív šest pastelových výplní,
 * teď text v ink-2, barvu nese jen aktivní stav. API zůstává kvůli volajícím.
 */
export interface TagColorStyle {
  bg: string;
  text: string;
  border: string;
  hover: string;
}

const TAG_STYLE: TagColorStyle = {
  bg: "bg-transparent",
  text: "text-ink-2",
  border: "border-transparent",
  hover: "hover:text-green hover:underline underline-offset-4",
};

export function getTagColor(): TagColorStyle {
  return TAG_STYLE;
}
