// Číslování nebo odrážka. Za tečkou, závorkou ani pomlčkou nesmí být číslice („0.5 l“, „-18 °C“).
const CISLOVANI = String.raw`(?:krok\s*\d+(?![.,]?\d)[:.]?|\d+[.)](?!\d)|-(?!\d))`;
const PREFIX = new RegExp(`^${CISLOVANI}`, "i");
const PREFIX_S_MEZERAMI = new RegExp(`^\\s*(?:${CISLOVANI}\\s*)?`, "i");
const SEZNAM = new RegExp(`\\n\\s*${CISLOVANI}`, "i");

/** Text kroku, jak ho vidí čtenář; jediné místo, kde se odřezává číslování (i od odsazeného řádku). */
export const ocistiKrok = (block: string) => block.trim().replace(PREFIX, "").trim();

/**
 * Rozdělení postupu na kroky (sdílí web, tisk, veřejná stránka i appka; plán 2/10, 7.4).
 * Bloky oddělené prázdným řádkem, jinak řádky; odstraní „Krok 1:“, „1.“, „1)“, „- “.
 */
export function parseInstructionSteps(instructions: string): string[] {
  if (!instructions || !instructions.trim()) return [];
  const text = instructions.replace(/\r\n/g, "\n").trim();
  const rawBlocks = text.includes("\n\n")
    ? text.split(/\n\s*\n+/)
    : text.split(/\n+/);

  const steps = rawBlocks
    .map(ocistiKrok)
    .filter((block) => block.length > 0);

  return steps.length > 0 ? steps : [text];
}

/** Krok ve formuláři: text a to, co před ním v uloženém postupu stálo („1. “, „Krok 2: “, „- “). */
export interface KrokTextu {
  prefix: string;
  text: string;
}

export type Oddelovac = "\n" | "\n\n";

function krokZBloku(block: string): KrokTextu {
  const prefix = block.match(PREFIX_S_MEZERAMI)![0].trimStart();
  return { prefix, text: block.trim().slice(prefix.length).trim() };
}

/** Krok z formuláře tak, jak ho po uložení přečte detail (klíč pro ruční volbu). */
export const textKrokuEditoru = (k: KrokTextu) => ocistiKrok(spojKrok(k.prefix, k.text));

/** „3.“ + „2 vejce“ by bez mezery dalo desetinné číslo, které se neodřízne. */
function spojKrok(prefix: string, text: string): string {
  return prefix + (prefix && !/\s$/.test(prefix) && /^\s*\d/.test(text) ? " " : "") + text;
}

/** Uložený postup na kroky tak, aby šel po úpravě složit ve stejném tvaru. */
export function rozdelPostup(instructions: string): { kroky: KrokTextu[]; oddelovac: Oddelovac } {
  const text = (instructions ?? "").replace(/\r\n/g, "\n").trim();
  // stejná hranice jako v parseInstructionSteps, jinak by se klíč kroku lišil
  const oddelovac: Oddelovac = text.includes("\n\n") ? "\n\n" : "\n";
  const bloky = text.split(oddelovac === "\n\n" ? /\n\s*\n+/ : /\n+/);
  return { kroky: bloky.map(krokZBloku).filter((k) => k.text), oddelovac };
}

/** Jak dělit postup vložený najednou: prázdné řádky jen tehdy, když mezi nimi nejsou další číslované řádky. */
export function oddelovacVlozeneho(value: string): Oddelovac {
  const bloky = value.replace(/\r\n/g, "\n").trim().split(/\n\s*\n+/);
  const seznam = bloky.some((b) => SEZNAM.test(b));
  return bloky.length > 1 && !seznam ? "\n\n" : "\n";
}

/** Text napsaný do jednoho kroku, který už obsahuje víc kroků (Enter, vložený postup); jinak null. */
export function rozdelHodnotu(value: string, oddelovac: Oddelovac): KrokTextu[] | null {
  const text = value.replace(/\r\n/g, "\n");
  const hranice = oddelovac === "\n\n" ? /\n[ \t]*\n/ : /\n/;
  if (!hranice.test(text)) return null;
  const casti = text.split(hranice);
  const kroky = casti.filter((c) => c.trim()).map(krokZBloku);
  const prazdny = () => ({ prefix: "", text: "" });
  if (!casti[0].trim()) kroky.unshift(prazdny());
  if (!casti[casti.length - 1].trim()) kroky.push(prazdny());
  return kroky;
}

/** Kroky zpátky na text postupu; číslování se přepíše podle nového pořadí. */
export function slozPostup(kroky: KrokTextu[], oddelovac: Oddelovac): string {
  const plne = kroky.filter((k) => k.text.trim());
  const bloky = oddelovac === "\n\n" && plne.length > 1;
  return plne.map((k, i) => {
    const krok = spojKrok(k.prefix.replace(/\d+/, String(i + 1)), k.text.trim());
    // bez prázdných řádků je každý řádek krok, zalomení (i uvnitř předpony) se proto spojí mezerou
    return bloky ? krok : krok.replace(/\s*\n\s*/g, " ");
  }).join(oddelovac);
}
