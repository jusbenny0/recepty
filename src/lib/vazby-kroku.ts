// Ruční přiřazení surovin ke krokům (issue 3): automatický odhad (suroviny-kroku) zůstává,
// ruční volba ho u kroku přebíjí. Krok se pozná podle textu, surovina podle názvu, takže
// přeskládání nic nerozbije a text upravený starší appkou spadne zpátky na odhad.
// Čisté funkce bez Reactu a DB (testy: scripts/test-vazby-kroku.ts).
import type { Ingredient, IngredientChange } from "@/db/schema";
import { jeNadpis, nazevNadpisu, porovnatelneMnozstvi, UNITS } from "@/lib/ingredients";
import { stemCs, words } from "@/lib/ingredient-match";
import { surovinyKroku } from "@/lib/suroviny-kroku";

/** Surovina, na kterou ukazuje ruční volba u kroku: podle názvu, ne podle pořadí. */
export interface OdkazSuroviny {
  name: string;
  group?: string;
  /** "množství jednotka", rozliší dvě suroviny stejného jména */
  amount?: string;
}

/** Ruční volby u jednoho kroku; krok se pozná podle svého textu. */
export interface VazbaKroku {
  step: string;
  /** kolikátý výskyt stejného textu (od 0) */
  nth?: number;
  add: OdkazSuroviny[];
  remove: OdkazSuroviny[];
}

export interface VazbyKroku {
  version: 1;
  steps: VazbaKroku[];
}

const MAX_KROKU = 100;
const MAX_ODKAZU = 100;

const norm = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim().toLocaleLowerCase("cs");
const textKroku = (s: string) => s.replace(/\s+/g, " ").trim();
const mnozstvi = (i: Ingredient) => [i.amount, i.unit].map((x) => (x ?? "").trim()).filter(Boolean).join(" ");

/** Nadpis skupiny, pod kterým surovina je („“ = bez skupiny). */
function skupina(ingredients: Ingredient[], index: number): string {
  for (let i = index; i >= 0; i--) if (jeNadpis(ingredients[i])) return nazevNadpisu(ingredients[i]);
  return "";
}

export function odkazNaSurovinu(ingredients: Ingredient[], index: number): OdkazSuroviny {
  const ing = ingredients[index];
  const group = skupina(ingredients, index);
  const amount = mnozstvi(ing);
  return { name: ing.name, ...(group && { group }), ...(amount && { amount }) };
}

/** Index suroviny, na kterou odkaz ukazuje, nebo -1. */
function najdiSurovinu(odkaz: OdkazSuroviny, ingredients: Ingredient[]): number {
  let nejlepsi = -1;
  let body = -1;
  ingredients.forEach((ing, i) => {
    if (jeNadpis(ing) || norm(ing.name) !== norm(odkaz.name)) return;
    const b = (norm(skupina(ingredients, i)) === norm(odkaz.group) ? 2 : 0) + (norm(mnozstvi(ing)) === norm(odkaz.amount) ? 1 : 0);
    if (b > body) [nejlepsi, body] = [i, b];
  });
  return nejlepsi;
}

/** Klíč kroku: text a kolikátý stejný text to je. */
function klicKroku(steps: string[], index: number): { step: string; nth: number } {
  const step = textKroku(steps[index]);
  return { step, nth: steps.slice(0, index).filter((s) => textKroku(s) === step).length };
}

const najdiVazbu = (vazby: VazbyKroku | null | undefined, k: { step: string; nth: number }) =>
  vazby?.steps.find((v) => textKroku(v.step) === k.step && (v.nth ?? 0) === k.nth);

/** Suroviny každého kroku (indexy do `ingredients` v pořadí receptu): odhad upravený ruční volbou. */
export function surovinyProKroky(steps: string[], ingredients: Ingredient[], vazby?: VazbyKroku | null): number[][] {
  return steps.map((step, i) => {
    const vybrane = new Set(surovinyKroku(step, ingredients));
    const v = najdiVazbu(vazby, klicKroku(steps, i));
    for (const o of v?.add ?? []) {
      const idx = najdiSurovinu(o, ingredients);
      if (idx >= 0) vybrane.add(idx);
    }
    for (const o of v?.remove ?? []) vybrane.delete(najdiSurovinu(o, ingredients));
    return [...vybrane].sort((a, b) => a - b);
  });
}

const sestav = (steps: VazbaKroku[]): VazbyKroku | null => {
  const neprazdne = steps.filter((s) => s.add.length || s.remove.length);
  return neprazdne.length ? { version: 1, steps: neprazdne } : null;
};

/** Uloží ruční výběr u kroku jako rozdíl proti odhadu; stejný výběr jako odhad volbu zruší. */
export function nastavVazbu(
  vazby: VazbyKroku | null, steps: string[], index: number, ingredients: Ingredient[], vybrane: number[],
): VazbyKroku | null {
  const k = klicKroku(steps, index);
  const odhad = surovinyKroku(steps[index], ingredients);
  const puvodni = najdiVazbu(vazby, k);
  const nova: VazbaKroku = {
    step: k.step,
    ...(k.nth && { nth: k.nth }),
    add: vybrane.filter((i) => !odhad.includes(i)).map((i) => odkazNaSurovinu(ingredients, i)),
    remove: odhad.filter((i) => !vybrane.includes(i)).map((i) => odkazNaSurovinu(ingredients, i)),
  };
  return sestav([...(vazby?.steps ?? []).filter((v) => v !== puvodni), nova]);
}

/** Po přepsání textu kroku ve formuláři jde volba za krokem. */
export function prenesVazbuNaText(
  vazby: VazbyKroku | null, steps: string[], nove: string[],
): VazbyKroku | null {
  if (!vazby) return null;
  const prenesene: VazbaKroku[] = [];
  steps.forEach((_, i) => {
    const v = najdiVazbu(vazby, klicKroku(steps, i));
    if (!v || i >= nove.length) return;
    const k = klicKroku(nove, i);
    prenesene.push({ step: k.step, ...(k.nth && { nth: k.nth }), add: v.add, remove: v.remove });
  });
  return sestav(prenesene);
}

const kmeny = (name: string) => new Set(words(name).map(stemCs).filter((k) => k.length >= 3));
const spolecnyKmen = (a: Ingredient, b: Ingredient) => [...kmeny(a.name)].some((k) => kmeny(b.name).has(k));
const stejneMnozstvi = (a: Ingredient, b: Ingredient) => !!mnozstvi(a) && norm(mnozstvi(a)) === norm(mnozstvi(b));

/** Která nová surovina je která stará (i po přejmenování): index starý → index nový. */
function sparuj(stare: Ingredient[], nove: Ingredient[]): Map<number, number> {
  const pary = new Map<number, number>();
  const volne = new Set(nove.map((_, i) => i).filter((i) => !jeNadpis(nove[i])));
  const zbyva = () => stare.map((_, i) => i).filter((i) => !jeNadpis(stare[i]) && !pary.has(i));
  const spoj = (s: number, n: number) => {
    pary.set(s, n);
    volne.delete(n);
  };
  for (const s of zbyva()) {
    const zbytek = nove.map((n, i) => (volne.has(i) ? n : { name: "", amount: "", unit: "" }));
    const n = najdiSurovinu(odkazNaSurovinu(stare, s), zbytek);
    if (n >= 0) spoj(s, n);
  }
  for (const s of zbyva()) {
    if (volne.has(s) && (spolecnyKmen(stare[s], nove[s]) || stejneMnozstvi(stare[s], nove[s]))) spoj(s, s);
  }
  for (const shoda of [stejneMnozstvi, spolecnyKmen]) {
    for (const s of zbyva()) {
      const kandidati = [...volne].filter((n) => shoda(stare[s], nove[n]));
      if (kandidati.length === 1) spoj(s, kandidati[0]);
    }
  }
  return pary;
}

/** Po úpravě surovin přepíše odkazy na nové názvy; odkaz bez protějšku zůstane (nic neudělá). */
export function premapujVazby(vazby: VazbyKroku | null, stare: Ingredient[], nove: Ingredient[]): VazbyKroku | null {
  if (!vazby) return null;
  const pary = sparuj(stare, nove);
  const prepis = (o: OdkazSuroviny) => {
    const n = pary.get(najdiSurovinu(o, stare));
    return n === undefined ? o : odkazNaSurovinu(nove, n);
  };
  return sestav(vazby.steps.map((v) => ({ ...v, add: v.add.map(prepis), remove: v.remove.map(prepis) })));
}

/** Varianta nahrazující surovinu: volba u kroku platí i pro náhradu. */
export function vazbyProVariantu(vazby: VazbyKroku | null, changes?: IngredientChange[] | null): VazbyKroku | null {
  if (!vazby || !changes?.length) return vazby;
  const prepis = (o: OdkazSuroviny) =>
    changes.reduce<OdkazSuroviny>(
      (odkaz, z) => (z.type === "replace" && norm(z.name) === norm(odkaz.name)
        ? { name: z.ingredient.name, group: odkaz.group, amount: mnozstvi(z.ingredient) }
        : odkaz),
      o,
    );
  return sestav(vazby.steps.map((v) => ({ ...v, add: v.add.map(prepis), remove: v.remove.map(prepis) })));
}

function retezec(value: unknown, max: number): string {
  if (typeof value !== "string" || value.length > max) throw new Error("Neplatné přiřazení surovin ke krokům.");
  return value;
}

/** Vstup od klienta (objekt nebo JSON text); prázdné → null, nesmysl → chyba. */
export function prectiVazby(input: unknown): VazbyKroku | null {
  const spatne = () => new Error("Neplatné přiřazení surovin ke krokům.");
  if (input === null || input === undefined || input === "") return null;
  let value: unknown = input;
  if (typeof input === "string") {
    if (input.length > 200_000) throw spatne();
    value = JSON.parse(input);
    if (value === null) return null;
  }
  const v = value as { version?: unknown; steps?: unknown };
  if (v.version !== 1 || !Array.isArray(v.steps) || v.steps.length > MAX_KROKU) throw spatne();
  const odkazy = (list: unknown): OdkazSuroviny[] => {
    if (list === undefined) return [];
    if (!Array.isArray(list) || list.length > MAX_ODKAZU) throw spatne();
    return list.map((o) => {
      const group = o?.group === undefined ? "" : retezec(o.group, 300);
      const amount = o?.amount === undefined ? "" : retezec(o.amount, 200);
      return { name: retezec(o?.name, 300), ...(group && { group }), ...(amount && { amount }) };
    });
  };
  return sestav(v.steps.map((s) => ({
    step: retezec(s?.step, 10_000),
    ...(Number.isInteger(s?.nth) && s.nth > 0 && { nth: s.nth as number }),
    add: odkazy(s?.add),
    remove: odkazy(s?.remove),
  })));
}

/** „200 g mouky, 2 vejce“ (suroviny už přepočtené na zvolené porce). */
export function vypisSurovin(ingredients: Ingredient[], indexy: number[]): string {
  return indexy.map((i) => [mnozstvi(ingredients[i]), ingredients[i].name].filter(Boolean).join(" ")).join(", ");
}

export type Nesoulad =
  | { typ: "nepouzita"; surovina: number }
  | { typ: "odebrana"; krok: number; nazev: string }
  | { typ: "mnozstvi"; krok: number; veVete: string; vSurovinach: string };

const JEDNOTKY = new Set(UNITS.map((u) => u.toLowerCase()));

/** „250 g mouky“ ve větě kroku, když se s množstvím v surovinách neshoduje. */
function jinaMnozstvi(step: string, ingredients: Ingredient[]): { veVete: string; vSurovinach: string }[] {
  const nalezy: { veVete: string; vSurovinach: string }[] = [];
  // rozsahy („1-2“) a čísla uvnitř čísel se přeskočí
  const cisla = /(?<![\p{L}\d.,/–-])(\d+(?:[.,/]\d+)?)(?![\d]|[.,/]\d|\s*[-–]\s*\d)\s*/gu;
  for (const m of step.matchAll(cisla)) {
    const zbytek = step.slice(m.index + m[0].length).split(/[.,;:!?()]/)[0].split(/\s+/).filter(Boolean);
    const jednotka = JEDNOTKY.has((zbytek[0] ?? "").toLowerCase()) ? zbytek.shift()! : "";
    const veVete = porovnatelneMnozstvi(m[1], jednotka);
    if (!veVete) continue;
    for (const delka of [1, 2]) {
      const slova = zbytek.slice(0, delka).join(" ");
      const kandidati = ingredients.filter((ing) => !jeNadpis(ing) && surovinyKroku(slova, [ing]).length);
      if (!kandidati.length) continue;
      const srovnatelne = kandidati.flatMap((ing) => {
        const p = porovnatelneMnozstvi(ing.amount ?? "", ing.unit ?? "");
        return p && p.druh === veVete.druh ? [{ ing, p }] : [];
      });
      if (srovnatelne.length && !srovnatelne.some((s) => Math.abs(s.p.hodnota - veVete.hodnota) < 1e-6)) {
        const { ing } = srovnatelne[0];
        nalezy.push({
          veVete: [m[1], jednotka, slova].filter(Boolean).join(" "),
          vSurovinach: [mnozstvi(ing), ing.name].filter(Boolean).join(" "),
        });
      }
      break;
    }
  }
  return nalezy;
}

/** Co po úpravě surovin v postupu nesedí. Jen hlášení, ukládání nic neblokuje. */
export function nesoulady(
  steps: string[], ingredients: Ingredient[], vazby: VazbyKroku | null, puvodni: Ingredient[],
): Nesoulad[] {
  if (!steps.length) return [];
  const pouzite = new Set(surovinyProKroky(steps, ingredients, vazby).flat());
  const vysledek: Nesoulad[] = ingredients.flatMap((ing, i) =>
    jeNadpis(ing) || pouzite.has(i) ? [] : [{ typ: "nepouzita" as const, surovina: i }]);
  const pary = sparuj(puvodni, ingredients);
  const odebrane = puvodni.filter((ing, i) =>
    !jeNadpis(ing) && !pary.has(i) && !ingredients.some((c) => surovinyKroku(ing.name, [c]).length));
  steps.forEach((step, krok) => {
    for (const ing of odebrane) if (surovinyKroku(step, [ing]).length) vysledek.push({ typ: "odebrana", krok, nazev: ing.name });
    for (const n of jinaMnozstvi(step, ingredients)) vysledek.push({ typ: "mnozstvi", krok, ...n });
  });
  return vysledek;
}
