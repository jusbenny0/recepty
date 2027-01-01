/**
 * Nákupní seznam receptu (Adam 19. 12., jako v appce `app/src/lib/share.ts` nakupText):
 * suroviny přepočtené na zvolené porce, co je „Mám doma“, jde na konec pod „Mám doma:“.
 * Čisté funkce bez DOM a DB (testy: scripts/test-nakup.ts).
 *
 * „Mám doma“ se porovnává přes klíče surovin (stejné jako hledání „Co máte doma“,
 * src/lib/ingredient-match.ts), ne podle začátku názvu: „vajíčka“ = „vejce“, „Hladká mouka“
 * = „hladká mouka“, ale „cukr“ není „moučkový cukr“ a „hladká mouka“ není „polohrubá mouka“.
 * Porovnává se nepřepočtený název, protože přepočet skloňuje („4 vejce“ → „7 vajec“).
 */
import type { Ingredient } from "@/db/schema";
import { keyInRecipe, parseTerm } from "@/lib/ingredient-match";
import { jeNadpis, nazevNadpisu, scaleIngredients } from "@/lib/ingredients";
import { servingsText } from "@/lib/cooking-text";

/** „200 g hladká mouka“: množství, jednotka a název bez prázdných částí. */
export function ingredientLine(i: Ingredient): string {
  return [i.amount, i.unit, i.name].map((x) => (x ?? "").trim()).filter(Boolean).join(" ");
}

function klice(name: string): string[] {
  return parseTerm(name)?.keys ?? [];
}

function stejnyNazevBezKlice(a: string, b: string): boolean {
  const normalizuj = (name: string) => name.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("cs-CZ");
  const na = normalizuj(a);
  const nb = normalizuj(b);
  return /[\p{L}\p{N}]/u.test(na) && na === nb;
}

/** Dvě suroviny jsou stejná věc, když se jejich klíče shodují oběma směry (předpona od 4 znaků platí). */
export function stejnaSurovina(a: string, b: string): boolean {
  const ka = klice(a);
  const kb = klice(b);
  if (ka.length === 0 || kb.length === 0) return ka.length === 0 && kb.length === 0 && stejnyNazevBezKlice(a, b);
  const sa = new Set(ka);
  const sb = new Set(kb);
  return ka.every((k) => keyInRecipe(k, sb)) && kb.every((k) => keyInRecipe(k, sa));
}

/** Je surovina mezi těmi, které má uživatelka doma (`doma` = názvy surovin)? */
export function jeDoma(name: string, doma: readonly string[]): boolean {
  return doma.some((d) => stejnaSurovina(name, d));
}

/** Přepne „Mám doma“ u suroviny: přidá její název, nebo odebere všechny stejné suroviny. */
export function prepniDoma(name: string, doma: readonly string[]): string[] {
  if (jeDoma(name, doma)) return doma.filter((d) => !stejnaSurovina(name, d));
  return [...doma, name];
}

export interface NakupRecept {
  title: string;
  /** suroviny receptu (případně s variací), nepřepočtené */
  ingredients: Ingredient[];
  /** porce, pro které suroviny platí */
  baseServings: number;
}

export interface NakupPolozka {
  /** index do `ingredients` */
  index: number;
  /** nepřepočtený název (podle něj se porovnává „Mám doma“) */
  name: string;
  /** přepočtená surovina k zobrazení */
  scaled: Ingredient;
  doma: boolean;
  /** nadpis skupiny („Těsto“), pod kterou surovina v receptu je; null u receptu bez skupin */
  skupina: string | null;
}

/** Položky seznamu v pořadí receptu, přepočtené na `servings`. */
export function nakupPolozky(r: NakupRecept, servings: number, doma: readonly string[] = []): NakupPolozka[] {
  const puvodni = r.ingredients ?? [];
  const items = scaleIngredients(puvodni, servings, r.baseServings || servings);
  // nadpisy skupin (Těsto:, Krém:) nejsou položky, jen označí skupinu následujících surovin
  let skupina: string | null = null;
  const out: NakupPolozka[] = [];
  items.forEach((scaled, index) => {
    if (jeNadpis(puvodni[index] ?? scaled)) {
      skupina = nazevNadpisu(puvodni[index] ?? scaled);
      return;
    }
    out.push({
      index,
      name: puvodni[index]?.name ?? scaled.name,
      scaled,
      doma: jeDoma(puvodni[index]?.name ?? scaled.name, doma),
      skupina,
    });
  });
  return out;
}

/** Položky rozdělené po skupinách receptu (prázdné skupiny vynechá); recept bez skupin = jedna skupina s nadpisem null. */
export function poSkupinach(polozky: NakupPolozka[]): { skupina: string | null; polozky: NakupPolozka[] }[] {
  const out: { skupina: string | null; polozky: NakupPolozka[] }[] = [];
  for (const p of polozky) {
    const posledni = out[out.length - 1];
    if (posledni && posledni.skupina === p.skupina) posledni.polozky.push(p);
    else out.push({ skupina: p.skupina, polozky: [p] });
  }
  return out;
}

/** Nadpis seznamu: „Nákup na: Svíčková (6 porcí)“. */
export function nakupNadpis(title: string, servings: number): string {
  return `Nákup na: ${title} (${servingsText(servings)})`;
}

/** Text ke sdílení, stejný formát jako v appce. */
export function nakupText(r: NakupRecept, servings: number, doma: readonly string[] = []): string {
  const polozky = nakupPolozky(r, servings, doma);
  const koupit = polozky.filter((p) => !p.doma);
  const mam = polozky.filter((p) => p.doma);
  const out = [nakupNadpis(r.title, servings)];
  for (const sk of poSkupinach(koupit)) {
    if (sk.skupina) out.push("", `${sk.skupina}:`);
    out.push(...sk.polozky.map((p) => `- ${ingredientLine(p.scaled)}`));
  }
  if (mam.length) out.push("", "Mám doma:", ...mam.map((p) => `- ${ingredientLine(p.scaled)}`));
  return out.join("\n");
}
