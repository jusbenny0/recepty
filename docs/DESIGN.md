# Receptář: vizuální jazyk „Cihlová“ (prosinec 2026)

Platí pro web i Android appku (`recepty-app/app`, tokeny v `app/src/theme/tokens.ts`). Schválil Adam 19. 12. 2026: varianta 4 cihlová, brand „Hrnec“, vzhled podle vzorku z Mobbinu. Nové obrazovky stavět jen z těchto tokenů a stávajících komponent.

## Myšlenka
Rodinná kuchařka pro mámu 60+. Klidná teplá plocha, jedna akcentová barva, velké písmo, akce vždy s textem. Žádné přechody, záře, pilulky, emoji ani vykřičníky. Tmavý režim se nedělá.

## Tokeny
Kanonický zdroj je `src/lib/design-tokens.ts` (barvy, rádiusy, rámečky, písmo a typová škála, rozestupy, ovládací prvky, ikony). `npm run tokens` z něj generuje `src/app/tokens.css` (`@theme`, importovaný z `globals.css`), `npm run tokens:check` hlídá, že sedí. Appka má kopii v `app/src/lib/shared/design-tokens.ts` (kontrola `app/scripts/check-shared.sh`) a vlastní odchylky (dp, 48 dp, strop písma) v `app/src/theme/tokens.ts`.

## Paleta (`src/lib/design-tokens.ts` → `src/app/tokens.css`)
| Token | Hodnota | Použití |
|---|---|---|
| `paper` | #f3e1d3 | pozadí stránky (broskvová) |
| `wash` | #fffaf4 | karty, pole, dialogy (krémová) |
| `ink` | #2a1a12 | text, tmavá tlačítka |
| `ink-2` | #5c4436 | vedlejší text |
| `ink-3` | #6b5243 | popisky, metadata (AA na paper i wash) |
| `rule` / `rule-strong` | #ead5c4 / #e4c8b3 | dělicí linky |
| `line` | #8f6f5c | rámečky polí a malých tlačítek (3,6 : 1 na paper) |
| `green` (název historický) | #9c3b22 | cihlová: hlavní akce, aktivní stav, odkazy |
| `green-hover` | #82301b | hover hlavní akce |
| `heart` | #b3261e | oblíbené |
| `note` / `note-tape` | #f8ecc4 / #e3bf55 | lístečky |
| `danger` / `danger-wash` | #b42318 / #fdf0ee | chyby, mazání |

## Písmo
Atkinson Hyperlegible Next (next/font, 400/500/600), nadpisy 600, nikdy tučnější. Základ 16 px, čtený obsah nikdy menší; popisky 14 px. Appka: 16–32 sp, strop zvětšení písma 1,6×.

## Tvary
Rádiusy 2–4 px (`rounded-sm`). Ovládací prvky min. 44 px na webu, 48 dp v appce, hlavní tlačítka 48–60. Pole a malá tlačítka mají rámeček `line`, karty jsou `wash` s linkou `rule`.

## Vzory (podle vzorku z Mobbinu)
- **Fakta pod názvem receptu:** Porce · Doba · Vařila jste / ještě ne, ve sloupcích s popiskem nahoře (místo řádku s tečkami).
- **Jedna zřetelná cesta dál:** hlavní akce cihlová, vedlejší s rámečkem, ostatní menší.
- **Recept bez fotky:** v ploše ikona hrnce, nikdy prázdná plocha nebo zdvojený název.
- **Detail:** porce přímo u Surovin; kroky postupu s číslem ve čtverečku a linkou; vedlejší akce jako seznam řádků s ikonou ve skupinách, Smazat zvlášť dole.
- **Režim vaření:** ukazatel kroků, „Krok 1 z 5“, „Předchozí krok“ / „Další krok“, minutka jako ohraničený řádek s časem; v appce pod krokem „Na tento krok“ se surovinami.
- **Štítky slovy:** „Oběd · Klasika“, nikdy „#obed“.
- **Ikony:** Lucide, vždy s textem; spodní lišta appky: ikona nad popiskem, aktivní cihlová s linkou nahoře.

## Telefon (pod 640 px)
Chová se jako aplikace na iPhonu; počítač a tablet zůstávají podle zbytku tohoto dokumentu.
- Systémové písmo, rohy 12 px, seskupené seznamy bez rámečků.
- Spodní lišta: Recepty · Obsah · Přidat · Účet (správce navíc Správa). Detail a formulář ji nemají, nahoře je zpět / Zrušit.
- Velký nadpis, po odrolování malý v horní liště (`components/ios/TopBar.tsx`).
- Místo oken uprostřed listy zdola (`.sheet-scrim` + `.sheet`, `components/ios/Sheet.tsx`), vždy se zavíracím tlačítkem.
- Přepínač segmentů: Všechny | Oblíbené, Suroviny | Postup. Ve vaření je vidět jeden krok.
- Krátké přechody, při omezeném pohybu vypnuté.

## Texty
Vykání, ženský rod tam, kde se mluví k mámě („Vařila jste“). Bez teček za popisky tlačítek. Chyby česky a s tím, co dělat dál.

## Pohyb
Jen krátké přechody stavu (150–200 ms), žádné poskakování; respektovat omezení animací.

## Mobil v kuchyni
Obrazovka se při vaření nezhasíná (Wake Lock / expo-keep-awake). Nic nepřetéká na 320 px.
