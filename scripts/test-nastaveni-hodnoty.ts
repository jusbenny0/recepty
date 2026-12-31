import assert from "node:assert/strict";
import { zobrazovaneJmeno, zarizeni, predplatneDostupne } from "../src/lib/nastaveni-hodnoty";
import { bezpecnyNavrat } from "../src/lib/navrat";
import { GET } from "../src/app/ucet/route";

for (const input of ["", " ", "…", "odkaz.test", "www.test", "x".repeat(61), "<b>Jméno</b>", "a\nb", "j\u202em", {}, null]) {
  assert.equal(zobrazovaneJmeno(input), null);
}
assert.equal(zobrazovaneJmeno("  Žluťoučký  kůň-2 "), "Žluťoučký kůň-2");
assert.equal(zobrazovaneJmeno("x".repeat(60)), "x".repeat(60));
assert.equal(zarizeni("Mozilla/5.0 (Windows NT 10.0) Chrome/123 Safari/537.36 Edg/123"), "Windows · Edge");
assert.equal(zarizeni("Mozilla/5.0 (iPhone) FxiOS/100 Safari/605"), "iPhone · Firefox");
assert.equal(zarizeni("Mozilla/5.0 (Linux; Android) Chrome/120 Mobile Safari/537"), "Android · Chrome");
assert.equal(zarizeni(null), "Neznámé zařízení");
assert.equal(zarizeni("<b>neznámý</b>"), "Neznámé zařízení");
assert.equal(predplatneDostupne(), false);
const presun = GET(new Request("https://example.test/ucet?co=email&x=1&x=2"));
assert.equal(presun.status, 307);
assert.equal(presun.headers.get("Location"), "/nastaveni?co=email&x=1&x=2");
for (const cesta of ["/nastaveni", "/nastaveni?co=email", "/nastaveni/zabezpeceni?x=1&x=2"]) {
  assert.equal(bezpecnyNavrat(cesta), cesta);
}
for (const cesta of ["/nastaveni/../admin", "//nastaveni", "/nastaveni/nezname", "/nastaveni#x"]) {
  assert.equal(bezpecnyNavrat(cesta), null);
}
console.log("Nastavení bez DB prošlo.");
