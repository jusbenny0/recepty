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
    .map((block) => {
      return block.replace(/^(?:krok\s*\d+[:.]?|\d+[\.\)]\s*|-\s*)/i, "").trim();
    })
    .filter((block) => block.length > 0);

  return steps.length > 0 ? steps : [text];
}
