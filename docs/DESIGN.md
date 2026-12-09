# Receptář: vizuální jazyk (prosinec 2026)

Čtení zadání: rodinná kuchařka pro pár lidí, používaná hlavně na mobilu u linky a večer na gauči při vybírání. Režim „Operate" (najít recept, uvařit ho), ne marketing. Nahrazuje předchozí směr „kuchařka" (ostré hrany, serif, vlasové linky), který Adam odmítl jako brutalistický.

Ciferníky: variabilita 3, pohyb 2, hustota 3.

## Myšlenka

Měkká, pohodová rodinná kuchařka, ne dashboard a ne tištěná kniha s ostrými hranami. Zaoblené tvary a mátové plochy dělají strukturu místo rámečků a stínů. Fotka jídla je hrdina stránky; všechno ostatní je tiché pozadí.

## Paleta (světlý režim, tmavý se nedělá, Adam ho dřív odmítl)

| Token | Hodnota | Použití |
|---|---|---|
| `paper` | `#ffffff` | pozadí stránky, bílé plochy (lístečky, pole) |
| `wash` | `#edf6ef` | mátový podklad: karty receptů, panely, bez stínu |
| `ink` | `#1f2d24` | hlavní text, nadpisy |
| `ink-2` | `#55665a` | sekundární text |
| `ink-3` | `#6a7a6e` | meta údaje, popisky |
| `rule` | `#e3ece5` | tiché linky, oddělovače |
| `rule-strong` | `#dcefe1` | rámečky polí a karet, aktivní okraj |
| `green` | `#23784a` | primární tlačítko (bílý text), čísla kroků, odkazy |
| `green-hover` | `#1d6640` | hover primárních prvků |
| `leaf` | `#2e8b57` | focus ring, ikony (ne velký text) |
| `heart` | `#e0485f` | srdce oblíbených |
| `note` / `note-tape` | `#fbf1c7` / `#e3bf55` | zbytkový token pro lístečky (aktuální lístečky jsou bílé s rámečkem) |
| `danger` | `#b42318` | chyby a mazání |

Zakázáno: gradienty, sklo/blur, duhové štítky, fialová, navy text, ostré hrany na fotkách a kartách.

## Písmo a škála

- **Commissioner** (variabilní, latin-ext): jediná rodina pro celou appku, žádné míchání serif/sans/handwriting.
- Nadpisy (`h1`, `h2`, `h3`): váha 650, tracking -0,01em, `text-wrap: balance`.
- Běžný text a ovládací prvky: váha 400-600 podle potřeby.
- Množství v surovinách a čísla kroků: `tabular-nums` (třída `.nums`), zarovnané do sloupce.

Nadpisy bez eyebrow štítků nad nimi. Žádné em dash v textech UI.

## Mřížka

- Obsah max 1200 px, okraje 20 px (mobil) / 40 px (desktop).
- Seznam receptů: 2 sloupce od 0 px (mobil), 3 sloupce od `lg` (1024 px), 4 sloupce od `xl` (1280 px).
- Detail od `lg`: suroviny 4 sloupce (sticky), postup 8 sloupců (12sloupcová mřížka). Pod `lg` pod sebou: suroviny, pak postup.

## Tvary a komponenty

- **Rádius:** fotky a velké plochy (karty, panely, přihlašovací karta) `rounded-[20px]`. Tlačítka a vstupní pole pilulkového tvaru `rounded-full`. Textarea `rounded-2xl`. Malé vnitřní miniatury v kartě fotky `rounded-[14px]`.
- **Stíny:** žádné na kartách a panelech; jen drobný stín pod srdíčkem na fotce (`shadow` lehký, tónovaný).
- **Karta receptu:** mátový podklad `bg-wash` bez rámečku a bez stínu, fotka 4:3 uvnitř s menším rádiusem, pod ní název (Commissioner 650/700) a jeden řádek meta (autor · verze · štítky), srdce jako kulaté ikonové tlačítko na fotce.
- **Tlačítka:** primární plná `green` + bílý text, `rounded-full`, výška min. 44 px; sekundární mátové `bg-wash` s textem `ink-2`; `:focus-visible` 2px ring `leaf`.
- **Pole:** vstupy pilulkové (`rounded-full`), textarea `rounded-2xl` s rámečkem `rule-strong`.
- **Suroviny a postup:** panel na mátovém podkladu `bg-wash`, `rounded-[20px]`. Čísla kroků ve zeleném kolečku (`bg-green`, bílý text, `rounded-full`), aktivní/hotový krok zvýrazněný mátovým podkladem řádku.
- **Lístečky s tipy:** bílé karty (`bg-paper`) s rámečkem `rule-strong`, `rounded-2xl`, ikona žárovky (Lightbulb) vedle textu tipu, bez rotace ani „pásky".
- **Přihlášení:** centrovaná mátová karta (`bg-wash`, `rounded-[24px]`) na bílém pozadí, nahoře zelený kruh s ikonou ChefHat, pod ním název appky a krátký popis.
- **Prázdné, načítací a chybové stavy:** skeleton ve tvaru výsledku (plochy `wash`), prázdný stav s jednou akcí, chyba v `danger`.

## Pohyb

Střídmě a jen jako zpětná vazba: barva a podtržení 150 ms, srdce „pop" 220 ms, výsuvný rejstřík 220 ms, přechod mezi kroky v režimu vaření 180 ms (`var(--ease-out-soft)`). Žádné animace při scrollu, žádné zvedání karet. `prefers-reduced-motion` vše vypíná.

## Mobil v kuchyni

Tap cíle min. 44 px, režim vaření: velké písmo kroků, obrazovka nezhasne (Wake Lock), jedna ruka: hlavní akce dole u palce.
