// Vygeneruje src/app/tokens.css (blok @theme) z kanonických tokenů src/lib/design-tokens.ts.
//   npm run tokens         # přepíše src/app/tokens.css
//   npm run tokens:check   # jen porovná, při rozdílu skončí chybou (soubor je zastaralý nebo upravený ručně)
// Do CSS jdou jen barvy, aliasy, písmo, rádiusy a easing; ostatní skupiny tokenů jsou jen v TS (viz hlavička tokenů).
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { designTokens as t } from "../src/lib/design-tokens";

const OUT = path.join(__dirname, "..", "src", "app", "tokens.css");

/** ink2 → ink-2, ruleStrong → rule-strong, 2xl zůstává */
const kebab = (k: string) => k.replace(/([a-z])([A-Z0-9])/g, "$1-$2").toLowerCase();

function generate(): string {
  const lines: string[] = [];
  lines.push("/* VYGENEROVÁNO z src/lib/design-tokens.ts skriptem scripts/tokens.ts (npm run tokens). Needitovat ručně. */");
  lines.push("/* Vizuální jazyk „Cihlová“ (docs/DESIGN.md): broskvové pozadí, krémová plocha, tmavě hnědé písmo,");
  lines.push("   cihlová jen na hlavní akci a aktivním stavu. Ostré rohy 2 px, linky místo stínů. Barvy jen přes tokeny. */");
  lines.push("@theme {");
  for (const [k, v] of Object.entries(t.color)) lines.push(`  --color-${kebab(k)}: ${v};`);
  lines.push("");
  lines.push("  /* Zpětná kompatibilita starých názvů tokenů */");
  for (const [k, v] of Object.entries(t.colorAlias)) lines.push(`  --color-${kebab(k)}: var(--color-${kebab(v)});`);
  lines.push("");
  for (const k of ["sans", "serif", "heading", "handwriting"]) lines.push(`  --font-${k}: ${t.font.webStack};`);
  lines.push("");
  for (const [k, v] of Object.entries(t.radius)) lines.push(`  --radius-${k}: ${v}px;`);
  lines.push("");
  lines.push(`  --ease-out-soft: ${t.motion.easeOutSoft};`);
  lines.push("}");
  return lines.join("\n") + "\n";
}

const css = generate();
if (process.argv.includes("--check")) {
  let current = "";
  try {
    current = readFileSync(OUT, "utf8");
  } catch {
    // soubor chybí: rozdíl
  }
  if (current !== css) {
    console.error("src/app/tokens.css neodpovídá src/lib/design-tokens.ts. Spusťte: npm run tokens");
    process.exit(1);
  }
  console.log("tokens.css sedí s design-tokens.ts.");
} else {
  writeFileSync(OUT, css);
  console.log("Zapsáno src/app/tokens.css.");
}
