// Testy pro findDurations. Spuštění: node --import tsx scripts/test-timers.ts
import { findDurations } from "../src/lib/timers";

function assertEqual<T>(actual: T, expected: T, msg: string) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    throw new Error(`✗ ${msg}\n  očekáváno: ${e}\n  dostali:   ${a}`);
  }
  console.log(`✓ ${msg}`);
}

function secondsOf(text: string): number[] {
  return findDurations(text).map((d) => d.seconds);
}

// 1. Základní minuty
assertEqual(secondsOf("Vařte 20 minut na mírném plameni."), [1200], "20 minut -> 1200 s");

// 2. Zkratka "min"
assertEqual(secondsOf("Smažte 5 min z každé strany."), [300], "5 min -> 300 s");

// 3. Hodina v singuláru
assertEqual(secondsOf("Pečte 1 hodina při 180 °C."), [3600], "1 hodina -> 3600 s");

// 4. Desetinné číslo s čárkou
assertEqual(secondsOf("Nechte odpočívat 1,5 hod v lednici."), [5400], "1,5 hod -> 5400 s");

// 5. Rozsah s pomlčkou -> horní mez
assertEqual(secondsOf("Pečte 10-15 minut do zlatova."), [900], "10-15 minut -> horní mez 900 s");

// 6. Rozsah s en dash -> horní mez
assertEqual(secondsOf("Vařte 10\u201315 minut."), [900], "10–15 minut (en dash) -> horní mez 900 s");

// 7. Sekundy
assertEqual(secondsOf("Opečte 30 sekund z obou stran."), [30], "30 sekund -> 30 s");

// 8. Víc časů v jednom textu
assertEqual(
  secondsOf("Osmahněte cibuli 5 minut, pak vařte 20 minut."),
  [300, 1200],
  "víc časů v textu -> dvě shody v pořadí výskytu"
);

// 9. Žádný čas v textu
assertEqual(secondsOf("Osolíme a podáváme."), [], "text bez času -> prázdné pole");

// 10. Label obsahuje původní text shody
{
  const matches = findDurations("Vařte 20 minut na mírném plameni.");
  assertEqual(matches[0].label, "20 minut", "label zachová původní text shody");
  assertEqual(matches[0].start, 6, "start pozice shody");
  assertEqual(matches[0].end, 14, "end pozice shody");
}

// 11. Zkratka hodiny "h" se nespojí s jiným slovem
assertEqual(secondsOf("Péct 2 h v troubě."), [7200], "2 h -> 7200 s");

// 12. Jednoduchý zlomek
assertEqual(secondsOf("Vařte 1/2 hodiny."), [1800], "1/2 hodiny -> 1800 s");

// 13. Smíšený zlomek
assertEqual(secondsOf("Pečte 1 1/2 hodiny."), [5400], "1 1/2 hodiny -> 5400 s");

// 14. Číslice uvnitř delšího slova ani jednotka jako část delšího slova nejsou čas
assertEqual(secondsOf("Přidejte 3 minipárky a x2 min."), [], "žádné dílčí shody uvnitř slov");

// 15. Zkratka s tečkou se spotřebuje celá a pozice zůstávají v původním textu
{
  const text = "Vařte 1/2 min. dál.";
  const matches = findDurations(text);
  assertEqual(matches[0].seconds, 30, "1/2 min. -> 30 s");
  assertEqual(matches[0].start, 6, "zlomek zachová původní start");
  assertEqual(matches[0].end, 14, "zkratka s tečkou zachová konec shody");
  assertEqual(matches[0].label, "1/2 min.", "label obsahuje celou zkratku");
}

// 16. Rozsah se smíšeným zlomkem zachová pomlčku a použije horní mez
assertEqual(secondsOf("Vařte 1/2-1 1/2 hodiny."), [5400], "zlomkový rozsah -> horní mez 5400 s");

console.log("\n🎉 Všechny testy findDurations prošly.");
