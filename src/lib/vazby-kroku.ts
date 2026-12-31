// Ruční přiřazení surovin ke krokům (issue 3): automatický odhad (suroviny-kroku) zůstává,
// ruční volba ho u kroku přebíjí. Krok se pozná podle textu, surovina podle názvu, takže
// přeskládání nic nerozbije a text upravený starší appkou spadne zpátky na odhad.
// Čisté funkce bez Reactu a DB (testy: scripts/test-vazby-kroku.ts).
import type { Ingredient, IngredientChange } from "@/db/schema";
import { jeNadpis, nazevNadpisu, porovnatelneMnozstvi, UNITS } from "@/lib/ingredients";
import { stemCs, words } from "@/lib/ingredient-match";
import { surovinyKroku } from "@/lib/suroviny-kroku";
import { composeWithOrigin } from "@/lib/variations";

/** Surovina, na kterou ukazuje ruční volba u kroku: podle názvu, ne podle pořadí. */
export interface OdkazSuroviny {
  name: string;
  group?: string;
  /** "množství jednotka", rozliší dvě suroviny stejného jména */
  amount?: string;
  /** kolikátý úplně stejný řádek surovin (od 0) */
  nth?: number;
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

/** Řádky, které se ničím neliší, mají stejný otisk. */
const otisk = (ingredients: Ingredient[], i: number) =>
  JSON.stringify([norm(ingredients[i].name), norm(skupina(ingredients, i)), norm(mnozstvi(ingredients[i]))]);

const radky = (ingredients: Ingredient[]) => ingredients.map((_, i) => i).filter((i) => !jeNadpis(ingredients[i]));

export function odkazNaSurovinu(ingredients: Ingredient[], index: number): OdkazSuroviny {
  const ing = ingredients[index];
  const group = skupina(ingredients, index);
  const amount = mnozstvi(ing);
  const nth = radky(ingredients).filter((i) => i < index && otisk(ingredients, i) === otisk(ingredients, index)).length;
  return { name: ing.name, ...(group && { group }), ...(amount && { amount }), ...(nth && { nth }) };
}

/** Index suroviny, na kterou odkaz ukazuje, nebo -1. Podobná surovina (jiné množství, skupina) nezaskočí. */
function najdiSurovinu(odkaz: OdkazSuroviny, ingredients: Ingredient[]): number {
  const hledany = JSON.stringify([norm(odkaz.name), norm(odkaz.group), norm(odkaz.amount)]);
  return radky(ingredients).filter((i) => otisk(ingredients, i) === hledany)[odkaz.nth ?? 0] ?? -1;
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

const kmeny = (name: string) => [...new Set(words(name).map(stemCs).filter((k) => k.length >= 3))];
/** „máslo“ → „rozpuštěné máslo“: jeden název jen zpřesňuje druhý. */
const zpresneni = (a: Ingredient, b: Ingredient) => {
  const [x, y] = [kmeny(a.name), kmeny(b.name)].sort((p, q) => p.length - q.length);
  return x.length > 0 && x.every((k) => y.includes(k));
};

/**
 * Která nová surovina je která stará: index starý → index nový. Páruje jen jednoznačné shody,
 * radši nechá vazbu spadnout, než aby ji přenesl na jinou surovinu.
 */
function sparuj(stare: Ingredient[], nove: Ingredient[]): Map<number, number> {
  const pary = new Map<number, number>();
  const volne = new Set(radky(nove));
  const zbyva = new Set(radky(stare));
  const spoj = (s: number, n: number) => {
    pary.set(s, n);
    zbyva.delete(s);
    volne.delete(n);
  };
  // 1) beze změny; ubyl-li ze stejných řádků jen některý, nedá se poznat který
  for (const klic of new Set([...zbyva].map((s) => otisk(stare, s)))) {
    const s = [...zbyva].filter((i) => otisk(stare, i) === klic);
    const n = [...volne].filter((i) => otisk(nove, i) === klic);
    if (n.length >= s.length) s.forEach((i, k) => spoj(i, n[k]));
    else n.forEach((i) => volne.delete(i));
  }
  // 2) stejný název, změněné množství nebo skupina: jen když jich neubylo a kandidát je jediný
  const nazev = (ings: Ingredient[], i: number) => norm(ings[i].name);
  const casti = [
    (ings: Ingredient[], i: number) => JSON.stringify([nazev(ings, i), norm(skupina(ings, i))]),
    (ings: Ingredient[], i: number) => JSON.stringify([nazev(ings, i), norm(mnozstvi(ings[i]))]),
    nazev,
  ];
  for (const klic of casti) {
    for (const s of [...zbyva]) {
      const k = klic(stare, s);
      const stejnych = (ings: Ingredient[]) => radky(ings).filter((i) => klic(ings, i) === k).length;
      const s2 = [...zbyva].filter((i) => klic(stare, i) === k);
      const n = [...volne].filter((i) => klic(nove, i) === k);
      if (s2.length === 1 && n.length === 1 && stejnych(stare) === stejnych(nove)) spoj(s, n[0]);
    }
  }
  // 3) přejmenování: starý název zmizel, nový přibyl a sedí jen na sebe
  const je = (ings: Ingredient[], name: string) => radky(ings).some((i) => nazev(ings, i) === name);
  const stary = [...zbyva].filter((s) => !je(nove, nazev(stare, s)));
  const novy = [...volne].filter((n) => !je(stare, nazev(nove, n)));
  for (const s of stary) {
    const n = novy.filter((i) => zpresneni(stare[s], nove[i]));
    if (n.length === 1 && stary.filter((i) => zpresneni(stare[i], nove[n[0]])).length === 1) spoj(s, n[0]);
  }
  return pary;
}

/** Názvy surovin, jejichž odkaz po úpravě surovin nejde jednoznačně určit. */
export function ztraceneOdkazy(odkazy: OdkazSuroviny[], stare: Ingredient[], nove: Ingredient[]): string[] {
  const pary = sparuj(stare, nove);
  return odkazy.filter((o) => !pary.has(najdiSurovinu(o, stare))).map((o) => o.name);
}

/** Po úpravě surovin přepíše odkazy na nové řádky; odkaz bez jednoznačného protějšku se zruší. */
export function premapujVazby(vazby: VazbyKroku | null, stare: Ingredient[], nove: Ingredient[]): VazbyKroku | null {
  if (!vazby) return null;
  const pary = sparuj(stare, nove);
  const prepis = (odkazy: OdkazSuroviny[]) => odkazy.flatMap((o) => {
    const n = pary.get(najdiSurovinu(o, stare));
    return n === undefined ? [] : [odkazNaSurovinu(nove, n)];
  });
  return sestav(vazby.steps.map((v) => ({ ...v, add: prepis(v.add), remove: prepis(v.remove) })));
}

/** Varianta nahrazující surovinu: volba u kroku platí pro náhradu právě toho řádku. */
export function vazbyProVariantu(
  vazby: VazbyKroku | null, zaklad: Ingredient[], changes?: IngredientChange[] | null,
): VazbyKroku | null {
  if (!vazby || !changes?.length) return vazby;
  const radkyVarianty = composeWithOrigin(zaklad, changes);
  const slozene = radkyVarianty.map((r) => r.item);
  const prepis = (odkazy: OdkazSuroviny[]) => odkazy.flatMap((o) => {
    const puvod = najdiSurovinu(o, zaklad);
    const n = puvod < 0 ? -1 : radkyVarianty.findIndex((r) => r.origin === puvod);
    return n < 0 ? [] : [odkazNaSurovinu(slozene, n)];
  });
  return sestav(vazby.steps.map((v) => ({ ...v, add: prepis(v.add), remove: prepis(v.remove) })));
}

const mistaKroku = (steps: string[], text: string) =>
  steps.flatMap((s, i) => (textKroku(s) === textKroku(text) ? [i] : []));

/**
 * Postup se změnil a klient volby neposlal (starší appka): zůstanou jen volby u kroků, které jde
 * určit jednoznačně. U stejně napsaných kroků jen když všechny zůstaly na svých místech.
 */
export function srovnejSKroky(vazby: VazbyKroku | null, stare: string[], nove: string[]): VazbyKroku | null {
  if (!vazby) return null;
  return sestav(vazby.steps.filter((v) => {
    const pred = mistaKroku(stare, v.step);
    const po = mistaKroku(nove, v.step);
    return pred.length === po.length && (v.nth ?? 0) < po.length && (po.length === 1 || pred.join() === po.join());
  }));
}

/** Vstup od klienta proti ukládanému receptu: neexistující krok je chyba, neznámá surovina se zahodí. */
export function overVazby(input: unknown, steps: string[], ingredients: Ingredient[]): VazbyKroku | null {
  const vazby = prectiVazby(input);
  if (!vazby) return null;
  const zname = (odkazy: OdkazSuroviny[]) => odkazy.filter((o) => najdiSurovinu(o, ingredients) >= 0);
  return sestav(vazby.steps.map((v) => {
    if ((v.nth ?? 0) >= mistaKroku(steps, v.step).length) throw new Error("Neplatné přiřazení surovin ke krokům.");
    return { ...v, add: zname(v.add), remove: zname(v.remove) };
  }));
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
  const moc = (text: string) => text.length > 200_000;
  if (typeof input === "string") {
    if (moc(input)) throw spatne();
    value = JSON.parse(input);
    if (value === null) return null;
  } else if (moc(JSON.stringify(input))) throw spatne();
  const poradi = (n: unknown): { nth?: number } => {
    if (n === undefined) return {};
    if (!Number.isInteger(n) || (n as number) < 0) throw spatne();
    return n ? { nth: n as number } : {};
  };
  const v = value as { version?: unknown; steps?: unknown };
  if (v.version !== 1 || !Array.isArray(v.steps) || v.steps.length > MAX_KROKU) throw spatne();
  const odkazy = (list: unknown): OdkazSuroviny[] => {
    if (list === undefined) return [];
    if (!Array.isArray(list) || list.length > MAX_ODKAZU) throw spatne();
    return list.map((o) => {
      const group = o?.group === undefined ? "" : retezec(o.group, 300);
      const amount = o?.amount === undefined ? "" : retezec(o.amount, 200);
      return { name: retezec(o?.name, 300), ...(group && { group }), ...(amount && { amount }), ...poradi(o?.nth) };
    });
  };
  return sestav(v.steps.map((s) => ({
    step: retezec(s?.step, 10_000),
    ...poradi(s?.nth),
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

export function ulozeneVazby(raw: unknown) {
  try { return prectiVazby(raw); } catch { return null; }
}
