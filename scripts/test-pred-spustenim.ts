import assert from "node:assert/strict";
import { chybaPostupu, delkaSuroviny } from "../src/lib/meze";
assert.equal(chybaPostupu("a\n".repeat(200)), null);
assert.ok(chybaPostupu("a\n".repeat(201)));
assert.ok(!delkaSuroviny({ name: "x".repeat(301), amount: "", unit: "" }));
import { cleanIngredient, ulozeneSuroviny } from "../src/lib/suroviny-vstup";
import { ulozeneVazby } from "../src/lib/vazby-kroku";
assert.equal(cleanIngredient({ name: "sůl", unit: [] }), null);
assert.deepEqual(ulozeneSuroviny([null, { name: 7 }, { name: "sůl" }]), [{ name: "sůl", amount: "", unit: "" }]);
for (const [vstup, text] of [[2, "2"], [0, "0"], [1.5, "1.5"], [null, ""]] as const) {
  const radek = { name: "mouka", amount: text, unit: text };
  assert.deepEqual(cleanIngredient({ name: "mouka", amount: vstup, unit: vstup }), radek);
  assert.deepEqual(ulozeneSuroviny([{ name: "mouka", amount: vstup, unit: vstup }]), [radek]);
}
assert.equal(cleanIngredient({ name: "mouka", amount: NaN }), null);
assert.equal(ulozeneVazby({ version: 1, steps: [null] }), null);
import { chceCaptchu, smiPrihlaseni, zaznamenejChybu, zaznamenejUspech } from "../src/lib/prihlaseni-limit";
import { MAX_KLICU, pocetKlicu } from "../src/lib/limit";
for (let i = 0; i < 10; i++) zaznamenejChybu("Eva", "A", 0);
assert.ok(!smiPrihlaseni("eva", "A", 1));
assert.ok(smiPrihlaseni("eva", "B", 1));
for (let i = 0; i < 20; i++) zaznamenejChybu("eva", String(i), 0);
// Cizí chyby nezamknou IP, ze které zatím žádná nepřišla; po jedné vlastní už ano.
assert.ok(smiPrihlaseni("eva", "B", 1));
assert.ok(!chceCaptchu("eva", "B", 1));
assert.ok(!smiPrihlaseni("eva", "0", 1));
zaznamenejChybu("eva", "C", 1);
assert.ok(!smiPrihlaseni("eva", "C", 2));
assert.ok(chceCaptchu("eva", "C", 2));
assert.ok(smiPrihlaseni("eva", "B", 900000));
zaznamenejUspech("eva", "A");
assert.ok(smiPrihlaseni("eva", "A", 1));
zaznamenejChybu("eva", "A", 1);
assert.ok(!smiPrihlaseni("eva", "A", 2), "chyby na účtu odjinud úspěch nesmaže");
import { identifikatorPrihlaseni } from "../src/lib/prihlaseni-limit";
assert.equal(identifikatorPrihlaseni("/sign-in/email", { email: " Eva@X.cz ", username: "jina" }), "eva@x.cz");
assert.equal(identifikatorPrihlaseni("/sign-in/username", { username: "Eva", email: "jina@x.cz" }), "eva");
assert.equal(identifikatorPrihlaseni("/two-factor/verify-totp", { username: "eva" }), null);
import { platneJmeno } from "../src/lib/jmeno";
import { pozvanka } from "../src/lib/email-sablony";
assert.ok(platneJmeno("Jiří Novák"));
for (const kdo of ["a".repeat(61), "Eva\nNová", "https://example.org", "a@b.cz"]) {
  assert.ok(!platneJmeno(kdo));
  const mail = pozvanka("a@example.test", "https://example.test/pozvanka", { kdo, skupina: "Doma", platnostDni: 7 });
  assert.ok(mail.text.includes("Člen Receptáře"));
}
for (let i = 0; i < MAX_KLICU; i++) zaznamenejChybu("x".repeat(500) + i, "D", 5);
assert.ok(pocetKlicu() <= MAX_KLICU);
assert.ok(platneJmeno("Eva \u{1F469}\u200D\u{1F373}"));
assert.ok(!platneJmeno("Eva\u202E"));
const podvrzena = pozvanka("a@example.test", "https://example.test/pozvanka", { kdo: "Eva", skupina: "Vyhra na www.example.org", platnostDni: 7 });
assert.ok(!(podvrzena.subject + podvrzena.text + podvrzena.html).includes("example.org"));
assert.ok(pozvanka("a@example.test", "https://example.test/p", { kdo: "Eva", skupina: "Doma", platnostDni: 7 }).subject.includes("do skupiny Doma"));
import manifest from "../package.json";
assert.match(manifest.scripts.start, /-H 127\.0\.0\.1$/);
import { checkTrustedOrigin } from "../src/lib/auth-origins";
const baseURL = "https://example.test";
for (const origin of ["http://localhost:3000", "http://example.test", "https://example.test:3010"]) {
  assert.deepEqual(checkTrustedOrigin({ origin, baseURL }), []);
}
assert.deepEqual(checkTrustedOrigin({ origin: baseURL, baseURL }), [baseURL]);
import { sitKlienta } from "../src/lib/client-ip";
for (const [ip, sit] of [["10.0.0.1", "10.0.0.1"], ["2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64"], ["2001:db8::1", "2001:db8:0:0::/64"],
  ["2001:0DB8:0:0:ffff::9", "2001:db8:0:0::/64"], ["::1", "0:0:0:0::/64"], ["::ffff:10.0.0.1", "::ffff:a00:1"]]) assert.equal(sitKlienta(ip), sit);
for (let i = 0; i < 30; i++) zaznamenejChybu("ivana", `2001:db8:0:1::${i}`, 0);
assert.ok(!smiPrihlaseni("ivana", "2001:db8:0:1::ffff", 1), "další adresa ze stejné sítě nemá nový pokus");
assert.ok(smiPrihlaseni("ivana", "2001:db8:0:2::1", 1), "jiná síť majitele nezastaví");
