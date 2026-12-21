// Suroviny u kroku v detailu i v režimu vaření (Adam 19. 12.; vzor Kitchen Stories na Mobbinu): které suroviny
// receptu text kroku zmiňuje. Stejné klíče jako hledání „Co máte doma“ (sdílené ingredient-match:
// slova bez diakritiky, slovník skupin, jinak stemmer, předpona od 4 znaků), navíc:
// - u suroviny se berou jen podstatná jména („mražený listový špenát“ → špenát), aby „rozmíchej
//   do hladka“ nevybralo „hladkou mouku“; přídavná jména jen když nic jiného nezbude („hovězí“),
// - obecné „maso“ v kroku najde masitou surovinu („vepřová krkovice“),
// - pár tvarů, které se v surovinách nevyskytují, jen v postupu („osol“, „opepři“, „jíšku“),
// - 3. a 6. pád na „-ce“ od slov na „-ka“ („v mouce“, „ve strouhance“) se zkusí i jako „-ka“,
// - pohyblivé „e“ mezi souhláskami na konci kmene se zkusí i bez něj („ocet“ / „octem“,
//   „žloutek“ / „žloutkem“, „borůvky“ / „borůvek“),
// - synonyma ze slovníku („těstoviny“ ~ „fleky“, „sýr“ ~ „eidam“) platí, jen když slovo z kroku
//   nenajde stejné slovo: v receptu se smetanou i šlehačkou „smetanu“ najde jen smetanu,
// - u suroviny se nebere obsah závorky a slova za předložkou („mléko na kaši“ → mléko).
// Přeneseno z appky (app/src/lib/surovinyKroku.ts) nad webové ingredient-match.ts; logika beze změny.
// Čistá funkce bez Reactu a DB (testy: scripts/test-suroviny-kroku.ts). Vrací indexy do
// nepřepočtených surovin; zobrazují se přepočtené scaleIngredients(…)[i] (přepočet zachová pořadí).
import { canon, keyInRecipe, stemCs, words } from "@/lib/ingredient-match";
import { jeNadpis } from "@/lib/ingredients";
import { GENERIC_WORDS, INGREDIENT_GROUPS } from "@/lib/ingredient-aliases";
import { normalizeText } from "@/lib/utils";

// Tvary z postupu → klíč, jaký má surovina (sůl → „sul“, mouka → „mouk“ podle stemmeru).
const TVARY_POSTUPU: Record<string, string> = {
  sul: 'sul', soli: 'sul', solu: 'sul', osol: 'sul', osolte: 'sul', osolime: 'sul', prisol: 'sul', prisolte: 'sul', posol: 'sul',
  pepr: 'pepr', pepre: 'pepr', peprem: 'pepr', opepri: 'pepr', opeprete: 'pepr', opeprte: 'pepr', opeprime: 'pepr',
  voda: 'vod', vody: 'vod', vodu: 'vod', vodou: 'vod', vode: 'vod',
  jiska: 'mouk', jisku: 'mouk', jisky: 'mouk', jiskou: 'mouk',
  muskat: 'muskat', muskatem: 'muskat', muskatu: 'muskat', muskatovy: 'muskat', muskatoveho: 'muskat',
};

// Tvar ze slovníku, který se se skupinou nepotká na prvních 3 písmenech, je synonymum („slehacka“
// ve skupině smetana): pro kroky se zkrátí stemmerem, ne na klíč skupiny. Výjimky jsou tvary
// téhož slova („vajicko“ k vejce, „hub“ k houby).
const STEJNE_SLOVO = ['vaj', 'hub'];
const SYNONYMA = new Set(
  INGREDIENT_GROUPS.flatMap((g) =>
    g.forms.filter((f) => f.slice(0, 3) !== g.key.slice(0, 3) && !STEJNE_SLOVO.some((p) => f.startsWith(p))),
  ),
);
const PREDLOZKY = new Set(['na', 'ke', 'k', 'do', 'bez', 'pro', 'z', 'ze', 's', 'se', 'v', 've', 'od', 'po']);

const MASO = new Set(['maso', 'masa', 'masem', 'masicko', 'masu', 'mase']);
const MASITE_KLICE = new Set(['hovezi', 'veprove', 'kure', 'mlete', 'teleci', 'kachna', 'husa', 'kralik']);
const OBECNA = new Set(GENERIC_WORDS);

const klic = (w: string) => TVARY_POSTUPU[w] ?? (SYNONYMA.has(w) ? stemCs(w) : canon(w));

// Přídavné jméno v 1. pádě: končí na ý, á, é, í („vepřová“, „hladká“, „hovězí“). Výjimka jsou
// tvary z tabulky („muškátový oříšek“ se v postupu píše „muškátem“).
const pridavne = (raw: string) => /[ýáéí]$/.test(raw) && !(normalizeText(raw) in TVARY_POSTUPU);

// Klíč a jeho tvar bez pohyblivého „e“ („zloutek“ → „zloutk“, „ocet“ → „oct“).
const BEZ_E = /([^aeiouy])e([^aeiouy])$/;
const varianty = (k: string) => (BEZ_E.test(k) ? [k, k.replace(BEZ_E, '$1$2')] : [k]);
const najde = (k: string, klice: Set<string>) => varianty(k).some((v) => keyInRecipe(v, klice));

type Klice = { presne: Set<string>; skupiny: Set<string>; masita: boolean };

function kliceSuroviny(name: string): Klice {
  const slova: { raw: string; w: string }[] = [];
  for (const cast of name.toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[,;]/)) {
    for (const raw of cast.split(/[^\p{L}]+/u).filter(Boolean)) {
      if (PREDLOZKY.has(normalizeText(raw))) break; // „na kaši“, „ke šlehání“, „bez kosti“
      slova.push(...words(raw).map((w) => ({ raw, w })));
    }
  }
  const masita = slova.some((s) => MASO.has(s.w) || MASITE_KLICE.has(canon(s.w)));
  const urcujici = slova.filter((s) => !OBECNA.has(s.w));
  const podstatna = urcujici.filter((s) => !pridavne(s.raw));
  const pouzite = podstatna.length ? podstatna : urcujici;
  return {
    presne: new Set(pouzite.flatMap((s) => varianty(klic(s.w)))),
    skupiny: new Set(pouzite.flatMap((s) => varianty(TVARY_POSTUPU[s.w] ?? canon(s.w)))),
    masita,
  };
}

/** Indexy surovin (do `ingredients`), které text kroku zmiňuje, v pořadí receptu. */
export function surovinyKroku(krok: string, ingredients: { name: string }[]): number[] {
  const slova = words(krok);
  // nadpis skupiny („Krém:“) nemá klíče, jinak by ho krok „Na krém…“ označil; indexy zůstávají
  const sur = (ingredients ?? []).map((ing) => kliceSuroviny(jeNadpis(ing) ? '' : ing?.name ?? ''));
  const hit = new Set<number>();
  if (slova.some((w) => MASO.has(w))) sur.forEach((s, i) => s.masita && hit.add(i));
  for (const w of slova) {
    if (OBECNA.has(w)) continue;
    const tvary = w.endsWith('ce') ? [w, `${w.slice(0, -2)}ka`] : [w];
    const presne = sur.flatMap((s, i) => (tvary.some((t) => najde(klic(t), s.presne)) ? [i] : []));
    const najdene = presne.length
      ? presne
      : sur.flatMap((s, i) => (tvary.some((t) => najde(TVARY_POSTUPU[t] ?? canon(t), s.skupiny)) ? [i] : []));
    najdene.forEach((i) => hit.add(i));
  }
  return [...hit].sort((a, b) => a - b);
}
