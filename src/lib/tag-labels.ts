/**
 * Štítky: klíč pro uložení a porovnání (`tagKey`) a popisek slovy jako v appce (`tagLabel`,
 * `ReceptFormular.tsx`, STITKY): „Oběd“, „Bez masa“ místo „#obed“, „#bezmasa“ (N14).
 * Uložená hodnota, filtry i API pracují s klíčem bez diakritiky; popisek je jen zobrazení.
 * Bez závislostí na serveru, používá se i v klientských komponentách.
 */
export const MAX_TAG_LENGTH = 80;
export function validTag(value: unknown): value is string {
  if (typeof value !== "string" || value.includes("\0")) return false;
  const key = tagKey(value);
  return !!key && key.length <= MAX_TAG_LENGTH;
}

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
  snidane: "Snídaně",
  priloha: "Příloha",
  dezert: "Dezert",
  peceni: "Pečení",
  vanoce: "Vánoce",
};

/** Jiné zápisy známých štítků (po odstranění diakritiky, mezer a pomlček) → klíč. */
const ALIASY: Record<string, string> = {
  bezmase: "bezmasa",
  polivka: "polevka",
  smasem: "maso",
  nedelni: "nedele",
};

/** „Bez-masa“ → „bezmasa“: malá písmena, bez diakritiky, bez mezer, pomlček a podtržítek. */
function squash(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[\s\-_–—]+/g, "");
}

/**
 * Klíč štítku: známé štítky a jejich aliasy sjednotí („Bez masa“, „bez-masa“, „Bezmasé“ → „bezmasa“),
 * vlastní neznámý štítek jen ořízne a převede na malá písmena („Grilování “ → „grilování“).
 */
export function tagKey(tag: string): string {
  const t = tag.replace(/^[#\s]+/, "").trimEnd();
  if (!t) return "";
  const s = squash(t);
  if (Object.hasOwn(STITKY, s)) return s;
  if (Object.hasOwn(ALIASY, s)) return ALIASY[s];
  return t.toLocaleLowerCase("cs");
}

/** Klíče štítků receptu bez prázdných a bez duplicit (pořadí podle prvního výskytu). */
export function tagKeys(tags: readonly string[] | null | undefined): string[] {
  const out: string[] = [];
  for (const t of tags ?? []) {
    const k = tagKey(t);
    if (k && !out.includes(k)) out.push(k);
  }
  return out;
}

/** „obed“ → „Oběd“, „bez-masa“ → „Bez masa“; vlastní štítek („grilování“) jen s velkým písmenem na začátku, bez mřížky. */
export function tagLabel(tag: string): string {
  const k = tagKey(tag);
  const known = Object.hasOwn(STITKY, k) ? STITKY[k] : undefined;
  if (known) return known;
  return k ? k.charAt(0).toLocaleUpperCase("cs") + k.slice(1) : k;
}

export function sharingNotice({ guests, name }: { guests: number; name: string }) {
  const people = guests === 1 ? "1 člověk" : guests < 5 ? `${guests} lidé` : `${guests} lidí`;
  return guests ? `Uvidí ho i ${people} se sekcí ${name}.` : "";
}
