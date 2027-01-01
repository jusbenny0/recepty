import { Ingredient } from "@/db/schema";

export const UNITS = [
  // Weight & Volume
  "kg", "g", "dkg", "dag", "mg",
  "l", "dl", "cl", "ml",
  // Spoons
  "lžíce", "lžic", "lžíci", "pl",
  "lžička", "lžičky", "lžiček", "lžičku", "čl",
  // Pieces & Counting
  "ks", "kus", "kusy", "kusů",
  "stroužek", "stroužky", "stroužků",
  "plátek", "plátky", "plátků",
  "kostka", "kostky", "kostek",
  "špetka", "špetky", "špetek", "špetku",
  "hrnek", "hrnky", "hrnků", "hrneček", "hrníček", "hrníčky", "hrníčků",
  "balení", "balíček", "balíčky",
  "kelímek", "kelímky", "kelímků",
  "plechovka", "plechovky", "plechovek",
  "svazek", "svazky", "svazků", "svazeček",
  "snítka", "snítky", "snítek",
  "kapka", "kapky", "kapek",
];

const UNIT_REGEX = new RegExp(`^(${UNITS.join("|")})\\.?$`, "i");

export function parseIngredientLine(rawLine: string): Ingredient {
  const line = rawLine.trim();
  if (!line) {
    return { name: "", amount: "", unit: "" };
  }

  // Check if starts with a number or fraction: e.g. "500", "1.5", "1,5", "1/2", "1-2"
  // Also handle connected number and unit like "500g" or "100ml"
  const amountMatch = line.match(/^(\d+(?:\s+\d+\s*\/\s*\d+|[.,/]\d+)?(?:\s*-\s*\d+)?)\s*(.*)$/);

  if (amountMatch) {
    const rawAmount = amountMatch[1].trim();
    const rest = amountMatch[2].trim();

    // Check if rest starts with a unit
    const words = rest.split(/\s+/);
    if (words.length > 0 && UNIT_REGEX.test(words[0])) {
      const unit = words[0];
      const name = words.slice(1).join(" ").trim();
      return {
        amount: rawAmount,
        unit,
        name: name || unit,
      };
    }

    // Maybe unit was attached directly or next word is not a unit
    return {
      amount: rawAmount,
      unit: "",
      name: rest,
    };
  }

  // Check if starts with a standalone unit without number, e.g. "špetka soli"
  const words = line.split(/\s+/);
  if (words.length > 1 && UNIT_REGEX.test(words[0])) {
    return {
      amount: "1",
      unit: words[0],
      name: words.slice(1).join(" ").trim(),
    };
  }

  // Plain ingredient without recognized amount/unit
  return {
    amount: "",
    unit: "",
    name: line,
  };
}

/**
 * Skupiny surovin (sestra 21. 12., Adam schválil): řádek bez množství a jednotky, který končí dvojtečkou
 * („Těsto:“, „Na krém:“), je nadpis skupiny. Ukládá se jako obyčejná položka i s dvojtečkou, takže databáze,
 * starší appka i úpravy textem ho zachovají; zobrazení dvojtečku skryje. Recept bez takového řádku se nemění.
 */
export function jeNadpis(ing: { name?: string | null; amount?: string | null; unit?: string | null } | null | undefined): boolean {
  if (!ing) return false;
  return !(ing.amount ?? "").trim() && !(ing.unit ?? "").trim() && /\S\s*:\s*$/.test(ing.name ?? "");
}

/** Text nadpisu bez dvojtečky: „Na krém:“ → „Na krém“. */
export function nazevNadpisu(ing: { name?: string | null }): string {
  return (ing.name ?? "").trim().replace(/\s*:\s*$/, "");
}

/** Počet skutečných surovin (bez nadpisů skupin). */
export function pocetSurovin(ingredients: Ingredient[] | null | undefined): number {
  return (ingredients ?? []).filter((i) => !jeNadpis(i)).length;
}

/** Počet surovin pod nadpisem na indexu `index` (do dalšího nadpisu). */
export function pocetVeSkupine(ingredients: Ingredient[], index: number): number {
  let n = 0;
  for (let i = index + 1; i < ingredients.length && !jeNadpis(ingredients[i]); i++) n++;
  return n;
}

/** „5 surovin“, „1 surovina“, „3 suroviny“. */
export function surovinText(n: number): string {
  return n === 1 ? "1 surovina" : n >= 2 && n <= 4 ? `${n} suroviny` : `${n} surovin`;
}

export function parseIngredientsText(text: string): Ingredient[] {
  if (!text) return [];
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map(parseIngredientLine)
    .filter((ing) => ing.name.length > 0);
}

export function formatIngredientsToText(ingredients: Ingredient[]): string {
  if (!Array.isArray(ingredients)) return "";
  return ingredients
    .map((ing) => {
      const parts = [];
      if (ing.amount) parts.push(ing.amount);
      if (ing.unit) parts.push(ing.unit);
      if (ing.name) parts.push(ing.name);
      return parts.join(" ");
    })
    .join("\n");
}

function parseSingleNumber(str: string): number | null {
  const trimmed = str.trim();
  if (!trimmed) return null;

  // Mixed fraction: "1 1/2"
  const mixedMatch = trimmed.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixedMatch) {
    const whole = parseInt(mixedMatch[1], 10);
    const num = parseInt(mixedMatch[2], 10);
    const den = parseInt(mixedMatch[3], 10);
    if (den !== 0) return whole + num / den;
  }

  // Simple fraction: "1/2", "3/4"
  const fracMatch = trimmed.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (fracMatch) {
    const num = parseInt(fracMatch[1], 10);
    const den = parseInt(fracMatch[2], 10);
    if (den !== 0) return num / den;
  }

  // Decimal or integer with . or ,
  const normalized = trimmed.replace(",", ".");
  if (/^\d+(?:\.\d+)?$/.test(normalized)) {
    const val = parseFloat(normalized);
    if (!isNaN(val)) return val;
  }

  return null;
}

// ───────────────────────── přepočet porcí (F1) ─────────────────────────
//
// Pravidla (Adam, 19. 12. 2026: „nikdy méně, než recept potřebuje“):
// - g, ml (a kg, l, dl…): nahoru na hezké číslo: do 10 na celé, do 50 na 5,
//   do 200 na 10, výš na 50. kg a l pod 1 se ukážou v g / ml, od 1000 g / ml v kg / l.
// - lžíce, lžička, hrnek: nahoru na půlky („½ lžíce“, „1½ lžičky“).
// - kusy (bez jednotky, stroužek, plátek, kulička…): nahoru na celé. U surovin,
//   které jde rozpůlit (cibule, citron, paprika, zelí…), nahoru na půlky
//   („½ cibule“), velká zelenina pod jeden kus na čtvrtky („¼ celeru“). Když by celé číslo přidalo hodně (1,3 → 2), ukáže se rozsah „1–2“.
// - špetka, „podle chuti“, „trochu“ a jiné nečíselné množství beze změny.
// - Desetinná čárka, ne tečka; jednotka i název se skloňují podle čísla
//   („3 vejce“ → „5 vajec“, „1 lžíce“ → „5 lžic“), pokud tvar známe.

/** Tvary [1, 2–4, 5+, zlomek] pro skloňování po přepočtu. */
type Forms = [string, string, string, string];

const UNIT_FORMS: Forms[] = [
  ["lžíce", "lžíce", "lžic", "lžíce"],
  ["lžička", "lžičky", "lžiček", "lžičky"],
  ["stroužek", "stroužky", "stroužků", "stroužku"],
  ["plátek", "plátky", "plátků", "plátku"],
  ["kostka", "kostky", "kostek", "kostky"],
  ["hrnek", "hrnky", "hrnků", "hrnku"],
  ["hrneček", "hrnečky", "hrnečků", "hrnečku"],
  ["hrníček", "hrníčky", "hrníčků", "hrníčku"],
  ["balíček", "balíčky", "balíčků", "balíčku"],
  ["kelímek", "kelímky", "kelímků", "kelímku"],
  ["plechovka", "plechovky", "plechovek", "plechovky"],
  ["svazek", "svazky", "svazků", "svazku"],
  ["svazeček", "svazečky", "svazečků", "svazečku"],
  ["snítka", "snítky", "snítek", "snítky"],
  ["kapka", "kapky", "kapek", "kapky"],
  ["kus", "kusy", "kusů", "kusu"],
];

/** Tvary názvů kusových surovin (první jedno nebo dvě slova názvu). */
const NAME_FORMS: Forms[] = [
  ["bobkový list", "bobkové listy", "bobkových listů", "bobkového listu"],
  ["kyselá okurka", "kyselé okurky", "kyselých okurek", "kyselé okurky"],
  ["zelená paprika", "zelené papriky", "zelených paprik", "zelené papriky"],
  ["barevná paprika", "barevné papriky", "barevných paprik", "barevné papriky"],
  ["vepřové koleno", "vepřová kolena", "vepřových kolen", "vepřového kolena"],
  ["kuřecí stehno", "kuřecí stehna", "kuřecích stehen", "kuřecího stehna"],
  ["kapří hlava", "kapří hlavy", "kapřích hlav", "kapří hlavy"],
  ["vejce", "vejce", "vajec", "vejce"],
  ["žloutek", "žloutky", "žloutků", "žloutku"],
  ["bílek", "bílky", "bílků", "bílku"],
  ["brambora", "brambory", "brambor", "brambory"],
  ["cibule", "cibule", "cibulí", "cibule"],
  ["citron", "citrony", "citronů", "citronu"],
  ["mrkev", "mrkve", "mrkví", "mrkve"],
  ["petržel", "petržele", "petrželí", "petržele"],
  ["celer", "celery", "celerů", "celeru"],
  ["jablko", "jablka", "jablek", "jablka"],
  ["paprika", "papriky", "paprik", "papriky"],
  ["rajče", "rajčata", "rajčat", "rajčete"],
  ["okurka", "okurky", "okurek", "okurky"],
  ["rohlík", "rohlíky", "rohlíků", "rohlíku"],
  ["párek", "párky", "párků", "párku"],
  ["jitrnice", "jitrnice", "jitrnic", "jitrnice"],
  ["porce", "porce", "porcí", "porce"],
  ["pstruh", "pstruhy", "pstruhů", "pstruha"],
  ["bažant", "bažanti", "bažantů", "bažanta"],
  ["kulička", "kuličky", "kuliček", "kuličky"],
  ["kapusta", "kapusty", "kapust", "kapusty"],
  ["květák", "květáky", "květáků", "květáku"],
  ["křen", "křeny", "křenů", "křenu"],
  ["feferonka", "feferonky", "feferonek", "feferonky"],
  ["kuře", "kuřata", "kuřat", "kuřete"],
  ["kachna", "kachny", "kachen", "kachny"],
  ["husa", "husy", "hus", "husy"],
  ["králík", "králíci", "králíků", "králíka"],
  ["slepice", "slepice", "slepic", "slepice"],
  ["cuketa", "cukety", "cuket", "cukety"],
  ["lilek", "lilky", "lilků", "lilku"],
  ["banán", "banány", "banánů", "banánu"],
  ["pomeranč", "pomeranče", "pomerančů", "pomeranče"],
  ["houska", "housky", "housek", "housky"],
  ["knedlík", "knedlíky", "knedlíků", "knedlíku"],
  ["hlávka", "hlávky", "hlávek", "hlávky"],
];

/** Suroviny, které jde rozumně rozpůlit (½ cibule); ostatní kusy jen celé. */
const HALVABLE = new Set([
  "cibule", "citron", "celer", "paprika", "zelená paprika", "barevná paprika", "kapusta", "květák", "jablko",
  "petržel", "mrkev", "křen", "okurka", "kyselá okurka", "cuketa", "lilek", "pomeranč", "banán", "hlávka",
  "zelí", "bílé zelí", "červené zelí",
]);
/** Velká zelenina, kterou jde dělit i na čtvrtky (¼ celeru). */
const QUARTERABLE = new Set(["celer", "zelí", "bílé zelí", "červené zelí", "kapusta", "květák", "hlávka"]);
/** Jednotky na půlky. */
const HALF_UNITS = new Set(["lžíce", "lžička", "hrnek", "hrneček", "hrníček"]);
/** Jednotky, u kterých se množství nemění. */
const KEEP_UNITS = /^(špetk|trochu|podle|dle)/i;
/** Hmotnost a objem: [základ, násobek základu]. */
const METRIC: Record<string, ["g" | "ml", number]> = {
  g: ["g", 1], dkg: ["g", 10], dag: ["g", 10], kg: ["g", 1000],
  ml: ["ml", 1], cl: ["ml", 10], dl: ["ml", 100], l: ["ml", 1000],
};
const UNIT_ALIASES: Record<string, string> = { pl: "lžíce", lžíci: "lžíce", čl: "lžička", lžičku: "lžička", balení: "balení", kusů: "kus", kusy: "kus", ks: "kus" };

const ABBREVIATIONS = /^(ks|pl|čl)\.?$/i;
const PIECE_ABBR = /^(ks|kus|kusy|kusů)\.?$/i;

const EPS = 1e-6;
const clean = (v: number) => Math.round(v * 1e6) / 1e6;
const ceilTo = (v: number, step: number) => Math.ceil(clean(v / step) - EPS) * step;
const isWhole = (v: number) => Math.abs(v - Math.round(v)) < EPS;

/** Číslo s desetinnou čárkou; půlky a čtvrtky jako ½ ¼ ¾ („1½“), u g/kg/l bez zlomků („1,5 kg“). */
export function formatAmount(v: number, fractions = true): string {
  const r = clean(v);
  if (isWhole(r)) return String(Math.round(r));
  const whole = Math.floor(r);
  if (fractions) {
    for (const [part, sign] of [[0.5, "½"], [0.25, "¼"], [0.75, "¾"]] as const) {
      if (Math.abs(r - whole - part) < EPS) return whole === 0 ? sign : `${whole}${sign}`;
    }
  }
  return String(Math.round(r * 100) / 100).replace(".", ",");
}

function formIndex(v: number): 0 | 1 | 2 | 3 {
  if (!isWhole(v)) return 3;
  const n = Math.round(v);
  if (n === 1) return 0;
  if (n >= 2 && n <= 4) return 1;
  return 2;
}

function findForms(table: Forms[], word: string): Forms | null {
  const w = word.toLowerCase();
  return table.find((f) => f.includes(w)) ?? null;
}

/** Přeskloňuje začátek názvu podle čísla; neznámý název nechá. Vrací i lemma. */
function declineName(name: string, v: number): { name: string; lemma: string | null } {
  const words = name.split(/\s+/);
  for (const n of [2, 1]) {
    if (words.length < n) continue;
    const head = words.slice(0, n).join(" ");
    const forms = findForms(NAME_FORMS, head);
    if (forms) {
      let next = forms[formIndex(v)];
      if (head[0] !== head[0].toLowerCase()) next = next[0].toUpperCase() + next.slice(1);
      return { name: [next, ...words.slice(n)].join(" "), lemma: forms[0] };
    }
  }
  const lower = name.toLowerCase();
  for (const z of ["bílé zelí", "červené zelí", "bílého zelí", "červeného zelí", "zelí"]) {
    if (lower.startsWith(z)) return { name, lemma: z.replace("ého", "é") };
  }
  return { name, lemma: null };
}

type Kind = "metric" | "half" | "piece" | "keep" | "other";

interface Scaled {
  low: number;
  high: number;
}

/** Zaokrouhlí kusy: celé, u dělitelných půlky; velký skok → rozsah. */
function roundPieces(v: number, halvable: boolean, quarterable: boolean): Scaled {
  const r = clean(v);
  if (isWhole(r)) return { low: Math.round(r), high: Math.round(r) };
  if (halvable) {
    // velká zelenina pod 1 kus na čtvrtky (¼ celeru se nezmění na ½), jinak na půlky
    const h = quarterable && r < 1 ? ceilTo(r, 0.25) : ceilTo(r, 0.5);
    return { low: h, high: h };
  }
  const up = Math.ceil(r - EPS);
  const down = Math.floor(r + EPS);
  // 1,3 → „1–2“ (celé číslo by přidalo víc než půl kusu), 2,7 → 3, 0,4 → 1
  if (down >= 1 && r - down < 0.5 - EPS) return { low: down, high: up };
  return { low: up, high: up };
}

/** g / ml: nahoru na hezké číslo. */
function roundMetric(base: number): number {
  const r = clean(base);
  if (r <= 10) return r < 1 ? ceilTo(r, 0.5) || 0.5 : Math.ceil(r - EPS);
  if (r <= 50) return ceilTo(r, 5);
  if (r <= 200) return ceilTo(r, 10);
  return ceilTo(r, 50);
}

function unitKind(unit: string): { kind: Kind; lemma: string } {
  const u = unit.toLowerCase().replace(/\.$/, "");
  if (!u) return { kind: "piece", lemma: "" };
  if (KEEP_UNITS.test(u)) return { kind: "keep", lemma: u };
  if (METRIC[u]) return { kind: "metric", lemma: u };
  const alias = UNIT_ALIASES[u];
  const forms = findForms(UNIT_FORMS, alias ?? u);
  const lemma = forms ? forms[0] : alias ?? u;
  if (HALF_UNITS.has(lemma)) return { kind: "half", lemma };
  if (forms || lemma === "balení") return { kind: "piece", lemma };
  return { kind: "other", lemma: u };
}

function declineUnit(unit: string, lemma: string, v: number): string {
  const forms = findForms(UNIT_FORMS, lemma);
  if (!forms) return unit;
  if (ABBREVIATIONS.test(unit)) return unit; // zkratka (ks, PL, čl) se neskloňuje
  return forms[formIndex(v)];
}

/** Množství převedené na porovnatelné číslo („0,5 kg“ a „500 g“ totéž); rozsah nebo slova → null. */
export function porovnatelneMnozstvi(amount: string, unit: string): { hodnota: number; druh: string } | null {
  const v = parseSingleNumber(amount);
  if (v === null) return null;
  const { kind, lemma } = unitKind(unit.trim());
  if (kind === "metric") return { hodnota: clean(v * METRIC[lemma][1]), druh: METRIC[lemma][0] };
  return { hodnota: v, druh: lemma === "kus" ? "" : lemma };
}

function parseRange(raw: string): [number, number] | null {
  const t = raw.trim();
  if (t.includes("-") || t.includes("–")) {
    const parts = t.split(/\s*[-–]\s*/);
    if (parts.length === 2) {
      const a = parseSingleNumber(parts[0]);
      const b = parseSingleNumber(parts[1]);
      if (a !== null && b !== null) return [a, b];
    }
    return null;
  }
  const n = parseSingleNumber(t);
  return n === null ? null : [n, n];
}

const fmtRange = (s: Scaled, fractions = true) =>
  Math.abs(s.low - s.high) < EPS
    ? formatAmount(s.low, fractions)
    : `${formatAmount(s.low, fractions)}–${formatAmount(s.high, fractions)}`;

/**
 * Přepočte jednu surovinu (množství, jednotku i tvar názvu) poměrem `factor`
 * podle pravidel F1 výše. Nečíselné množství a factor 1 vrací beze změny.
 */
export function scaleIngredient(ing: Ingredient, factor: number): Ingredient {
  if (!ing.amount || !ing.amount.trim() || factor <= 0 || !Number.isFinite(factor) || Math.abs(factor - 1) < EPS) return ing;
  const range = parseRange(ing.amount);
  if (!range) return ing; // „dle chuti“, „trochu“…
  const { kind, lemma } = unitKind(ing.unit ?? "");
  if (kind === "keep") return ing;
  const [a, b] = [clean(range[0] * factor), clean(range[1] * factor)];

  if (kind === "metric") {
    const [base, mult] = METRIC[lemma];
    const s: Scaled = { low: roundMetric(a * mult), high: roundMetric(b * mult) };
    if (s.low >= 1000) {
      return { ...ing, amount: fmtRange({ low: s.low / 1000, high: s.high / 1000 }, false), unit: base === "g" ? "kg" : "l" };
    }
    return { ...ing, amount: fmtRange(s, false), unit: mult === 1 ? ing.unit : base };
  }

  if (kind === "half") {
    const s: Scaled = { low: ceilTo(a, 0.5), high: ceilTo(b, 0.5) };
    return { ...ing, amount: fmtRange(s), unit: declineUnit(ing.unit, lemma, s.high) };
  }

  if (kind === "piece") {
    // bez jednotky nebo „ks“: dělitelnost podle názvu („2 ks cibule“ → „1½ ks cibule“)
    const byName = !ing.unit || PIECE_ABBR.test(ing.unit);
    const lemmaOfName = byName ? declineName(ing.name, 1).lemma : null;
    const halvable = lemmaOfName ? HALVABLE.has(lemmaOfName) : false;
    const quarterable = lemmaOfName ? QUARTERABLE.has(lemmaOfName) : false;
    const lo = roundPieces(a, halvable, quarterable);
    const hi = roundPieces(b, halvable, quarterable);
    const s: Scaled = { low: lo.low, high: hi.high };
    if (ing.unit) return { ...ing, amount: fmtRange(s), unit: declineUnit(ing.unit, lemma, s.high) };
    return { ...ing, amount: fmtRange(s), name: declineName(ing.name, s.high).name };
  }

  // neznámá jednotka: nahoru na půlky (pod 10) nebo celé
  const step = b < 10 ? 0.5 : 1;
  return { ...ing, amount: fmtRange({ low: ceilTo(a, step), high: ceilTo(b, step) }) };
}

/**
 * Přepočet samotného množství bez jednotky (starší API): nahoru na půlky pod 10,
 * jinak na celé; desetinná čárka; nečíselné beze změny. Raději scaleIngredient.
 */
export function scaleAmount(rawAmount: string, factor: number): string {
  return scaleIngredient({ name: "", amount: rawAmount, unit: "?" }, factor).amount;
}

export function scaleIngredients(
  ingredients: Ingredient[],
  currentServings: number,
  baseServings: number
): Ingredient[] {
  if (!ingredients || !Array.isArray(ingredients)) return [];
  if (baseServings <= 0 || currentServings <= 0 || currentServings === baseServings) {
    return ingredients;
  }
  const factor = currentServings / baseServings;
  return ingredients.map((ing) => scaleIngredient(ing, factor));
}
