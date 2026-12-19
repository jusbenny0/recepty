/**
 * Slovník surovin pro hledání „Co máte doma“ (plán 5.7).
 * Tvary jsou bez diakritiky a malými písmeny (po normalizeText).
 * Slovník řeší nepravidelné tvary a synonyma; ostatní slova zkrátí stemmer
 * (stemCs v ingredient-match.ts). Doplňuje se podle scripts/suroviny-report.ts
 * a podle logu serveru „[doma] bez shody: …“.
 */

export interface IngredientGroup {
  key: string;
  label: string;
  forms: readonly string[];
}

export const INGREDIENT_GROUPS: readonly IngredientGroup[] = [
  // maso
  { key: "hovezi", label: "hovězí maso", forms: ["hovezi", "hoveziho", "hovezim", "hovezina", "hovezinu", "hovezinou", "klizka", "klizku", "klizky", "rostena", "rostenou", "rostene", "rostenky"] },
  { key: "veprove", label: "vepřové maso", forms: ["veprove", "veproveho", "veprovym", "veprovy", "veprova", "veprovou", "veprovych", "veprovina", "veprovinu", "krkovice", "krkovici", "krkovicka", "krkovicku", "bucek", "bucku", "buckem", "kotleta", "kotlety", "kotletu", "koleno", "kolena"] },
  { key: "kure", label: "kuře", forms: ["kure", "kurete", "kuretem", "kureci", "kureciho", "kurecim", "kurecich", "kurata", "kuratko", "slepice", "slepici", "slepicka"] },
  { key: "mlete", label: "mleté maso", forms: ["mlete", "mleteho", "mletym", "mletou"] },
  // „mletý kmín / mletá paprika“: samostatně, jinak by se přes předponu spojilo s „mleté maso“ (mlet ⊂ mlete)
  { key: "mlety", label: "mletý", forms: ["mlety", "mleta"] },
  { key: "teleci", label: "telecí maso", forms: ["teleci", "teleciho", "telecim", "telecina"] },
  { key: "kachna", label: "kachna", forms: ["kachna", "kachny", "kachnu", "kachnou", "kachni", "kachniho"] },
  { key: "husa", label: "husa", forms: ["husa", "husy", "husu", "husou", "husi", "husiho"] },
  { key: "kralik", label: "králík", forms: ["kralik", "kralika", "kralikem", "kraliciho", "kralici"] },
  { key: "jatra", label: "játra", forms: ["jatra", "jater", "jatry", "jatrama", "jatrech", "jatyrka", "jaterni"] },
  { key: "slanina", label: "slanina", forms: ["slanina", "slaniny", "slaninu", "slaninou", "slaninka", "slaninky", "spek", "speku", "spekem"] },
  { key: "uzene", label: "uzené maso", forms: ["uzene", "uzeneho", "uzenym", "uzeny", "uzena", "uzenou", "uzenina", "uzeniny", "uzenin"] },
  { key: "parek", label: "párky", forms: ["parek", "parky", "parku", "parkem", "parecky", "parecek"] },
  { key: "klobasa", label: "klobása", forms: ["klobasa", "klobasy", "klobasu", "klobasou", "klobasek", "klobasky"] },
  { key: "sunka", label: "šunka", forms: ["sunka", "sunky", "sunku", "sunkou"] },
  { key: "ryba", label: "ryba", forms: ["ryba", "ryby", "rybu", "rybou", "rybi", "kapr", "kapra", "kaprem", "kapri", "pstruh", "pstruha", "pstruhy", "losos", "lososa", "file", "treska", "tresku"] },
  // vejce a mléčné
  { key: "vejce", label: "vejce", forms: ["vejce", "vajec", "vejci", "vejcem", "vajicko", "vajicka", "vajicek", "vajickem", "zloutek", "zloutky", "zloutku", "bilek", "bilky", "bilku"] },
  { key: "smetana", label: "smetana", forms: ["smetana", "smetany", "smetanu", "smetanou", "smetane", "slehacka", "slehacky", "slehacku", "slehackou"] },
  { key: "mleko", label: "mléko", forms: ["mleko", "mleka", "mlekem", "mlece", "mlicko"] },
  { key: "maslo", label: "máslo", forms: ["maslo", "masla", "maslem", "masle", "maslicko"] },
  { key: "syr", label: "sýr", forms: ["syr", "syra", "syrem", "syry", "syru", "eidam", "eidamu", "eidamem", "parmazan", "parmazanu", "hermelin", "hermelinu", "niva", "nivy", "nivu"] },
  { key: "tvaroh", label: "tvaroh", forms: ["tvaroh", "tvarohu", "tvarohem", "tvarohovy", "tvarohova", "tvarohove"] },
  // přílohy a obiloviny
  { key: "brambory", label: "brambory", forms: ["brambory", "brambor", "brambora", "bramboru", "bramborami", "bramborach", "bramborovy", "bramborova", "bramborove", "bramborovou", "bramborovych", "erteple", "hranolky", "hranolek"] },
  { key: "knedlik", label: "knedlík", forms: ["knedlik", "knedliky", "knedliku", "knedlikem", "knedlicky"] },
  { key: "ryze", label: "rýže", forms: ["ryze", "ryzi", "ryzovy", "ryzova", "ryzove"] },
  { key: "testoviny", label: "těstoviny", forms: ["testoviny", "testovin", "testovinami", "nudle", "nudli", "nudlemi", "kolinka", "kolinek", "fleky", "fleku", "spagety", "spaget", "penne", "vretena", "vreten"] },
  { key: "chleb", label: "chléb", forms: ["chleb", "chleba", "chlebem", "chlebu", "chlebovy", "chlebova", "chlebove"] },
  { key: "rohlik", label: "rohlík", forms: ["rohlik", "rohliky", "rohliku", "rohlikem"] },
  // luštěniny
  { key: "cocka", label: "čočka", forms: ["cocka", "cocky", "cocku", "cockou", "cockova", "cockovy"] },
  { key: "hrach", label: "hrách", forms: ["hrach", "hrachu", "hrachem", "hrachovy", "hrachova", "hrasek", "hrasku", "hraskem"] },
  { key: "fazole", label: "fazole", forms: ["fazole", "fazoli", "fazolemi", "fazolova", "fazolovy", "fazolove", "fazolky"] },
  // zelenina
  { key: "cesnek", label: "česnek", forms: ["cesnek", "cesneku", "cesnekem", "cesnecek", "cesnekovy", "cesnekova"] },
  { key: "mrkev", label: "mrkev", forms: ["mrkev", "mrkve", "mrkvi", "mrkvicka", "mrkvicku"] },
  // klíč „cibul“ = výsledek stemmeru (plán 5.7: cibule/cibuli → cibul); skupina kvůli popisku v „Často používané“
  { key: "cibul", label: "cibule", forms: ["cibule", "cibuli", "cibulka", "cibulky", "cibulku", "cibulove", "cibulovy"] },
  // rajčata řeší stemmer + předpona (rajce → rajc ⊂ rajcat), viz plán 5.7
  { key: "paprika", label: "paprika", forms: ["paprika", "papriky", "papriku", "paprikou", "papricka", "papricky"] },
  { key: "zeli", label: "zelí", forms: ["zeli", "zelim", "zelny", "zelna", "zelne", "kapusta", "kapusty", "kapustu"] },
  { key: "houby", label: "houby", forms: ["houby", "hub", "houbami", "houbach", "houbu", "houba", "houbovy", "houbova", "zampiony", "zampionu", "zampion", "hriby", "hribky", "hrib", "liscky", "lisek"] },
  { key: "spenat", label: "špenát", forms: ["spenat", "spenatu", "spenatem", "spenatovy"] },
  { key: "okurka", label: "okurky", forms: ["okurka", "okurky", "okurek", "okurku", "okurkou", "okurkami", "okurkovy", "okurkova"] },
  { key: "petrzel", label: "petržel", forms: ["petrzel", "petrzele", "petrzeli", "petrzelka", "petrzelku", "petrzelky", "petrzelova", "petrzelovy", "petrzelove"] },
  // kopřivy: klíč nesmí začínat na „kopr“, jinak by se přes předponu spojily s koprem
  { key: "kopřivy", label: "kopřivy", forms: ["kopriva", "koprivy", "kopriv", "koprivou", "koprivova", "koprivovy", "koprivove"] },
  { key: "kopr", label: "kopr", forms: ["kopr", "kopru", "koprem", "koprovy", "koprova", "koprovou"] },
  { key: "kvetak", label: "květák", forms: ["kvetak", "kvetaku", "kvetakem", "kvetakovy"] },
  // ovoce
  { key: "jablka", label: "jablka", forms: ["jablko", "jablka", "jablek", "jablkem", "jablecny", "jablecna", "jablecne"] },
  { key: "svestky", label: "švestky", forms: ["svestky", "svestek", "svestka", "svestku", "svestkova", "svestkovy", "svestkove", "slivky"] },
  { key: "citron", label: "citron", forms: ["citron", "citronu", "citronem", "citronova", "citronovy", "citronove"] },
];

/**
 * Koření paprika („sladká / pálivá / uzená / mletá paprika“) má jiný klíč než zelenina paprika (F9).
 * Klíč začíná podtržítkem: slova ze zadání ho nikdy nemají, takže se přes předponu (keyInRecipe)
 * nespojí se zeleninou „paprika“ ani s „kořením“.
 * Není v INGREDIENT_GROUPS: nemá vlastní tvary a nenabízí se v „Často používané“ (je to zásoba).
 */
export const SPICE_PAPRIKA: IngredientGroup = { key: "_paprika_koreni", label: "paprika (koření)", forms: [] };

/** Slova, která z „papriky“ dělají koření (spolu s ní se slovo i paprika nahradí klíčem SPICE_PAPRIKA). */
export const SPICE_QUALIFIERS: readonly string[] = [
  "sladka", "sladkou", "sladke", "paliva", "palivou", "palive", "pikantni",
  "uzena", "uzenou", "uzene", "mleta", "mletou", "mlete", "koreni",
];

/**
 * Vnitřnosti a kosti: „hovězí játra / kosti / dršťky“, „vepřová plíce“ nejsou hovězí ani vepřové maso (F9).
 * Když je surovina obsahuje, klíč masa (MEAT_KEYS) se z ní vynechá. „bez kosti“ se nepočítá.
 */
export const OFFAL_WORDS: readonly string[] = [
  "jatra", "jater", "jatry", "jatrama", "jatrech", "jatyrka", "jaterni",
  "drstky", "drstek", "drstkami", "drstkach",
  "kost", "kosti", "kostmi", "kostech",
  "plice", "plic", "plicka", "plicky", "plicek",
  "srdce", "srdicko", "srdicka",
  "mozek", "mozku", "mozecek", "mozecku",
  "ledviny", "ledvin", "ledvinky", "ledvinek",
  "jazyk", "jazyka", "jazykem",
];
export const MEAT_KEYS: readonly string[] = ["hovezi", "veprove", "teleci", "kure"];

/** Slova, která sama surovinu neurčují; když má surovina i jiné slovo, ignorují se. */
export const GENERIC_WORDS: readonly string[] = [
  "maso", "masa", "masem", "masicko",
  "cerstvy", "cerstva", "cerstve", "cerstveho",
  "cely", "cela", "cele",
  "velky", "velka", "velke", "maly", "mala", "male",
  "domaci",
];

/** Běžné zásoby: nenabízejí se v „Často používané“ (hledat podle nich jde). */
export const STAPLES: readonly string[] = ["sul", "pepr", "voda", "olej", "cukr", "mouka", "ocet", "sadlo", "maslo", "koreni"];

/** Když surovina obsahuje jen obecné slovo, porovnává se se štítkem receptu. */
export const TAG_FALLBACK: Readonly<Record<string, string>> = {
  maso: "maso",
  masa: "maso",
  masem: "maso",
  ryba: "ryba",
  ryby: "ryba",
  rybu: "ryba",
};

/**
 * Výplňová slova, předložky a spojky, která se z textu surovin vyhazují
 * (plán 5.7 bod 1.4 + spojky, které dělí suroviny).
 */
export const FILLER_WORDS: readonly string[] = [
  "mam", "mame", "doma", "jeste", "trochu", "par", "zbytek", "zbyla", "zbylo", "zbyl", "zbyly",
  "nejake", "nejaky", "nejaka", "neco",
  "s", "se", "z", "ze", "na", "do", "k", "ke", "od", "v", "ve", "pro", "po", "asi",
  "a", "i", "nebo", "plus",
  // účel a počítání v řádcích seedu („k podávání“, „na opečení“, „5 kuliček“), ne suroviny
  "podavani", "posypani", "opeceni", "smazeni", "namaceni", "obaleni", "piti", "snih", "natvrdo",
  "kulicka", "kulicky", "kulicek", "kuse", "rozpustene",
];
