/**
 * Design tokeny Receptáře, vizuální jazyk „Cihlová“ (docs/DESIGN.md). Jediný zdroj pravdy pro web
 * i Android appku. Čistý objekt bez importů: appka ho kopíruje beze změny do
 * `app/src/lib/shared/design-tokens.ts` a hlídá ho `app/scripts/check-shared.sh`.
 *
 * Web: barvy, písmo, rádiusy a easing převádí `scripts/tokens.ts` do `src/app/tokens.css` (`@theme`),
 * `npm run tokens:check` hlídá, že vygenerovaný soubor sedí. Ostatní skupiny (typová škála, rozestupy,
 * ovládací prvky, ikony) do CSS nejdou, Tailwind by jimi přepsal vlastní utility (`text-base`,
 * `spacing`). Popisují hodnoty, které web používá přes třídy Tailwindu (třída je v komentáři),
 * a appka z nich staví své styly. Rozměry v px (web) = dp/sp (appka).
 * Pozor: Tailwind prochází i tenhle soubor. V komentářích uvádět jen třídy, které web už používá,
 * jinak do CSS přibudou (kontrola: zkompilované CSS před a po změně se nesmí lišit).
 */
export const designTokens = {
  /** Barvy; v CSS `--color-<název>` s pomlčkami (ink2 → ink-2, ruleStrong → rule-strong). */
  color: {
    /** pozadí stránky (broskvová) */
    paper: "#f3e1d3",
    /** plocha karet, polí a panelů (krémová) */
    wash: "#fffaf4",
    /** text, tmavá tlačítka */
    ink: "#2a1a12",
    /** vedlejší text */
    ink2: "#5c4436",
    /** popisky, metadata (AA na paper i wash) */
    ink3: "#6b5243",
    /** dělicí linky */
    rule: "#ead5c4",
    ruleStrong: "#e4c8b3",
    /** Rámeček ovládacích prvků (pole, malá tlačítka, zaškrtávátka): 3,6 : 1 na paper, 4,4 : 1 na wash (N10, N13) */
    line: "#8f6f5c",
    /** cihlová (název historický): hlavní akce, aktivní stav, odkazy */
    green: "#9c3b22",
    greenHover: "#82301b",
    leaf: "#9c3b22",
    /** oblíbené */
    heart: "#b3261e",
    /** lístečky */
    note: "#f8ecc4",
    noteTape: "#e3bf55",
    /** chyby, mazání */
    danger: "#b42318",
    dangerWash: "#fdf0ee",
  },
  /** Zpětná kompatibilita starých názvů tokenů (web): alias → barva z `color`. */
  colorAlias: {
    background: "paper",
    foreground: "ink",
    muted: "ink3",
    border: "rule",
    primary: "green",
  },
  /** Písmo Atkinson Hyperlegible Next ve vahách 400/500/600; nadpisy 600, nikdy tučnější. */
  font: {
    family: "Atkinson Hyperlegible Next",
    /** web: next/font proměnná `--font-atkinson` + záložní systémová písma */
    webStack: "var(--font-atkinson), ui-sans-serif, system-ui, sans-serif",
    weight: { regular: 400, medium: 500, semibold: 600 },
  },
  /** Typová škála mobilního webu (šířka 390): size a lineHeight v px, weight z `font.weight`. */
  text: {
    /** název receptu v detailu (h1 `text-[30px] leading-[1.1]`, desktop 42) */
    recipeTitle: { size: 30, lineHeight: 33, weight: "semibold" },
    /** nadpis stránky „Naše recepty“ (`text-[28px] leading-[1.1]`, desktop 40) */
    pageTitle: { size: 28, lineHeight: 31, weight: "semibold" },
    /** nadpis oddílu „Postup“ (`text-[22px]`) */
    section: { size: 22, lineHeight: 33, weight: "semibold" },
    /** nadpis „Oblíbené“, „Suroviny“ na desktopu, prázdný stav (`text-xl`) */
    heading: { size: 20, lineHeight: 28, weight: "semibold" },
    /** popis receptu a text kroku (`text-[17px] leading-relaxed`) */
    lead: { size: 17, lineHeight: 28, weight: "regular" },
    /** základ: tlačítka, pole, suroviny, štítky (`text-base`) */
    body: { size: 16, lineHeight: 24, weight: "regular" },
    /** název na kartě receptu (`text-base leading-snug font-semibold`) */
    cardTitle: { size: 16, lineHeight: 22, weight: "semibold" },
    /** meta řádek karty „Oběd · Klasika“, popisky faktů (`text-[15px]`) */
    meta: { size: 15, lineHeight: 22, weight: "regular" },
    /** nápověda pod seznamem (`text-sm`) */
    small: { size: 14, lineHeight: 20, weight: "regular" },
    /** popisek pod ikonou „Oblíbit“ ve spodní liště (`text-[13px] leading-none`) */
    tiny: { size: 13, lineHeight: 15, weight: "semibold" },
  },
  /** Rádiusy v px (`rounded-*`). Ostré rohy 2 px, nikdy pilulky. */
  radius: { xs: 2, sm: 2, md: 2, lg: 3, xl: 3, "2xl": 3, "3xl": 4 },
  /** Tloušťky rámečků v px: linka plochy (`border`), ovládací prvek (`border-[1.5px]`), obrys zaměření (focus-visible 2 px). */
  border: { rule: 1, control: 1.5, focus: 2 },
  /** Rozestupy v px. */
  space: {
    /** vodorovný okraj stránky na mobilu (`px-5`) */
    page: 20,
    /** vnitřní okraj panelu surovin (`p-5`) */
    panel: 20,
    /** mezera mezi kartami v mřížce (`gap-3`) */
    grid: 12,
    /** mezera mezi pilulkami štítků a tlačítky v řadě (`gap-2`, `gap-2.5`) */
    row: 8,
    /** vnitřní okraj textu karty (`px-3 pt-3 pb-4`) */
    cardX: 12,
    cardTop: 12,
    cardBottom: 16,
    /** mezi bloky stránky (`space-y-8`), v detailu (`space-y-10`) */
    block: 32,
    blockLarge: 40,
  },
  /** Velikosti ovládacích prvků v px. */
  control: {
    /** nejmenší dotyková plocha na webu (`min-h-[44px]`) */
    minTouch: 44,
    /** tlačítko, pole hledání, „Oblíbené“, „Náhodný“ (`h-12`) */
    height: 48,
    /** pilulka štítku (`min-h-[44px] px-4`) */
    chip: 44,
    chipPadX: 16,
    /** srdce v rohu karty (`h-11 w-11`, odsazení `top-1.5 right-1.5`) */
    cardHeart: 44,
    cardHeartInset: 6,
    /** číslo kroku ve čtverečku (`h-10 w-10`) */
    stepNo: 40,
    /** zaškrtávátko suroviny (`h-6 w-6`) */
    check: 24,
    /** sloupec množství u surovin (`w-[5.5rem]`) */
    amount: 88,
    /** „Oblíbit“ ve spodní liště detailu (`min-w-[76px] h-12`) */
    favoriteBar: 76,
  },
  /** Ikony: Lucide (web lucide-react), vždy s textem; velikosti v px. */
  icon: {
    library: "lucide",
    /** v tlačítku, poli a řádku (`h-5 w-5`) */
    size: 20,
    /** křížek v poli (`h-4 w-4`) */
    small: 16,
    /** hrnec v ploše bez fotky na kartě (`h-10 w-10`, tah 1,5) */
    placeholder: 40,
    /** hrnec v detailu (`h-12 w-12`) */
    placeholderLarge: 48,
    strokeWidth: 2,
    placeholderStrokeWidth: 1.5,
  },
  /** Poměry stran fotek: karta 4 : 3, detail 4 : 3, detail bez fotky 16 : 7. */
  aspect: { card: 4 / 3, detail: 4 / 3, detailPlaceholder: 16 / 7 },
  /** Pohyb: jen krátké přechody stavu. */
  motion: {
    fast: 150,
    base: 200,
    easeOutSoft: "cubic-bezier(0.22, 1, 0.36, 1)",
  },
} as const;

export type DesignTokens = typeof designTokens;
