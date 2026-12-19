/**
 * Štítky slovy jako v appce (`ReceptFormular.tsx`, STITKY): „Oběd“, „Bez masa“ místo „#obed“, „#bezmasa“ (N14).
 * Jen zobrazení: uložená hodnota, filtry i API dál pracují s původním štítkem bez diakritiky.
 */
const STITKY: Record<string, string> = {
  obed: "Oběd",
  polevka: "Polévka",
  klasika: "Klasika",
  rychle: "Rychlé",
  maso: "S masem",
  bezmasa: "Bez masa",
  ryba: "Ryba",
  sladke: "Sladké",
  nedele: "Nedělní",
  vecere: "Večeře",
};

/** „obed“ → „Oběd“; vlastní štítek („grilování“) jen s velkým písmenem na začátku, bez mřížky. */
export function tagLabel(tag: string): string {
  const t = tag.trim().replace(/^#+/, "");
  const known = STITKY[t.toLowerCase()];
  if (known) return known;
  return t ? t.charAt(0).toLocaleUpperCase("cs") + t.slice(1) : t;
}
