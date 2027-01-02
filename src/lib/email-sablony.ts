import { bezAdres, platneJmeno } from "./jmeno";
/**
 * Šablony e-mailů (D4, docs/PRODUKCE.md kap. 3.2): česky, vykání, bez emoji, text + jednoduché HTML
 * bez obrázků a sledování. Barvy podle docs/DESIGN.md („Cihlová“). Každý e-mail říká, proč přišel,
 * obsahuje odkaz, jeho platnost a větu „Pokud jste o nic nežádali, e-mail ignorujte.“
 */

export type NazevSablony = "overeni" | "resetHesla" | "zmenaEmailu" | "pozvanka" | "uzMateUcet" | "dvoufazove" | "zadostOZmenuEmailu" | "neuspesnaPlatba";

export interface EmailZprava {
  sablona: NazevSablony;
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Odkaz s tokenem; do logu jen mimo produkci (src/lib/email.ts). */
  odkaz: string;
}

const BARVY = {
  paper: "#f3e1d3",
  wash: "#fffaf4",
  ink: "#2a1a12",
  ink2: "#5c4436",
  ink3: "#6b5243",
  rule: "#ead5c4",
  cihla: "#9c3b22",
};

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface Obsah {
  sablona: NazevSablony;
  to: string;
  subject: string;
  nadpis: string;
  /** Odstavce před tlačítkem (prostý text). */
  uvod: string[];
  tlacitko: string;
  odkaz: string;
  /** Jak dlouho odkaz platí; bez platnosti (odkaz na stránku, ne token) se věta vynechá. */
  platnost?: string;
}

function sestav(o: Obsah): EmailZprava {
  const text = [
    "Dobrý den,",
    "",
    ...o.uvod.flatMap((p) => [p, ""]),
    `${o.tlacitko}: ${o.odkaz}`,
    "",
    ...(o.platnost ? [`Odkaz platí ${o.platnost}.`] : []),
    "Pokud jste o nic nežádali, e-mail ignorujte.",
    "",
    "Receptář",
  ].join("\n");

  const p = (obsah: string, extra = "") =>
    `<p style="margin:0 0 16px;${extra}">${obsah}</p>`;
  const maly = `font-size:14px;line-height:1.5;color:${BARVY.ink2};`;
  const url = escapeHtml(o.odkaz);

  const html = `<!DOCTYPE html>
<html lang="cs">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(o.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${BARVY.paper};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${BARVY.paper};">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;background:${BARVY.wash};border:1px solid ${BARVY.rule};border-radius:4px;">
<tr><td style="padding:28px 24px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:${BARVY.ink};">
${p("Receptář", `font-size:14px;font-weight:600;color:${BARVY.ink3};margin-bottom:8px;`)}
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.25;font-weight:600;color:${BARVY.ink};">${escapeHtml(o.nadpis)}</h1>
${p("Dobrý den,")}
${o.uvod.map((u) => p(escapeHtml(u))).join("\n")}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;"><tr><td style="background:${BARVY.cihla};border-radius:2px;">
<a href="${url}" style="display:inline-block;padding:13px 22px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;">${escapeHtml(o.tlacitko)}</a>
</td></tr></table>
${p(`${o.platnost ? `Odkaz platí ${escapeHtml(o.platnost)}. ` : ""}Když tlačítko nefunguje, zkopírujte do prohlížeče tuto adresu:<br><a href="${url}" style="color:${BARVY.cihla};word-break:break-all;">${url}</a>`, maly)}
${p("Pokud jste o nic nežádali, e-mail ignorujte.", `${maly}margin-bottom:0;`)}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  return { sablona: o.sablona, to: o.to, subject: o.subject, text, html, odkaz: o.odkaz };
}

/** Ověření e-mailu účtu (registrace v D7; dnes jen u účtu s neověřeným e-mailem). */
export function overeni(to: string, odkaz: string): EmailZprava {
  return sestav({
    sablona: "overeni",
    to,
    subject: "Potvrďte e-mail pro Receptář",
    nadpis: "Potvrďte svůj e-mail",
    uvod: ["Pokud jste si účet v Receptáři založili sami, potvrďte adresu a pak se přihlaste heslem. Pokud jste účet nezakládali, na odkaz neklikejte."],
    tlacitko: "Potvrdit e-mail",
    odkaz,
    platnost: "24 hodin",
  });
}

/** Odkaz na nové heslo (zapomenuté heslo). */
export function resetHesla(to: string, odkaz: string): EmailZprava {
  return sestav({
    sablona: "resetHesla",
    to,
    subject: "Nové heslo do Receptáře",
    nadpis: "Nastavte si nové heslo",
    uvod: [
      "Někdo (nejspíš vy) požádal o nové heslo k vašemu účtu v Receptáři.",
      "Na odkazu si zvolíte nové heslo. Dosavadní heslo platí, dokud ho nezměníte. Případně připojený účet Google se po obnovení hesla odpojí — znovu si ho připojíte v Nastavení.",
    ],
    tlacitko: "Nastavit nové heslo",
    odkaz,
    platnost: "1 hodinu",
  });
}

/** Potvrzení nové adresy při doplnění nebo změně e-mailu (posílá se na novou adresu). */
export function zmenaEmailu(to: string, odkaz: string): EmailZprava {
  return sestav({
    sablona: "zmenaEmailu",
    to,
    subject: "Potvrďte nový e-mail pro Receptář",
    nadpis: "Potvrďte nový e-mail",
    uvod: [
      "U účtu v Receptáři někdo zadal tuto adresu jako nový e-mail.",
      "E-mail se u účtu změní, až kliknete na odkaz. Do té doby zůstává původní.",
    ],
    tlacitko: "Potvrdit nový e-mail",
    odkaz,
    platnost: "24 hodin",
  });
}

/** Pozvánka do skupiny (D5, kap. 4). Odkaz přijme jen přihlášený účet s touto ověřenou adresou. */
export function pozvanka(to: string, odkaz: string, o: { kdo: string; skupina: string; platnostDni: number }): EmailZprava {
  // Název s adresou nebo řídicími znaky se do e-mailu nevkládá.
  const doSkupiny = bezAdres(o.skupina) ? `do skupiny ${o.skupina}` : "do skupiny";
  const skupina = bezAdres(o.skupina) ? `skupiny „${o.skupina}“` : "skupiny";
  return sestav({
    sablona: "pozvanka",
    to,
    subject: `Pozvánka ${doSkupiny} v Receptáři`,
    nadpis: `Pozvánka ${doSkupiny}`,
    uvod: [
      `${platneJmeno(o.kdo) ? o.kdo.trim() : "Člen Receptáře"} vás zve do ${skupina} v Receptáři. Ve skupině uvidíte recepty, které s ní ostatní sdílejí.`,
      "Pozvánku přijmete po přihlášení účtem s touto e-mailovou adresou. Pokud v Receptáři účet ještě nemáte, ozvěte se tomu, kdo vás pozval.",
    ],
    tlacitko: "Otevřít pozvánku",
    odkaz,
    platnost: o.platnostDni === 1 ? "1 den" : o.platnostDni < 5 ? `${o.platnostDni} dny` : `${o.platnostDni} dní`,
  });
}

/**
 * Registrace na adresu, která už má účet (D7, kap. 3.1 `onExistingUserSignUp`). Stránka registrace odpoví stejně
 * jako u nové adresy (nikdo nezjistí, kdo má účet); majitel adresy dostane tenhle e-mail s cestou k heslu.
 */
export function uzMateUcet(to: string, odkaz: string): EmailZprava {
  return sestav({
    sablona: "uzMateUcet",
    to,
    subject: "Účet v Receptáři už máte",
    nadpis: "Účet už máte",
    uvod: [
      "Někdo (nejspíš vy) se právě pokusil v Receptáři založit účet s touto e-mailovou adresou. Účet s ní už ale existuje, nový se nezaložil.",
      "Přihlaste se svým účtem. Pokud si heslo nepamatujete, nastavíte si nové přes odkaz níže.",
    ],
    tlacitko: "Zapomenuté heslo",
    odkaz,
  });
}

export function emailNeuspesnaPlatba(to: string, nabidka: string, platiDo: Date, odkaz: string): EmailZprava {
  const den = platiDo.toLocaleDateString("cs-CZ", { timeZone: "Europe/Prague", day: "numeric", month: "long", year: "numeric" });
  return sestav({
    sablona: "neuspesnaPlatba",
    to,
    subject: "Platba předplatného neprošla",
    nadpis: "Platba neprošla",
    uvod: [
      `Platbu za ${nabidka} v Receptáři se nepodařilo strhnout. Zkusíme to znovu.`,
      `Přístup zatím trvá do ${den}. Platební kartu změníte v Nastavení v části Předplatné.`,
    ],
    tlacitko: "Otevřít Předplatné",
    odkaz,
  });
}

/** Upozornění na dosavadní adresu; bez nové adresy a bez odkazu. */
export function zadostOZmenuEmailu(to: string): EmailZprava {
  const subject = "Žádost o změnu e-mailu v Receptáři";
  const text = [
    "U vašeho účtu v Receptáři někdo zadal žádost o změnu e-mailu.",
    "Pokud jste to nebyli vy, změňte si heslo a ozvěte se správci.",
  ].join("\n\n");
  return { sablona: "zadostOZmenuEmailu", to, subject, text, html: `<p>${escapeHtml(text).replace("\n\n", "</p><p>")}</p>`, odkaz: "" };
}

/** Bez přihlašovacích údajů a bez odkazů s tokenem. */
export function dvoufazove(to: string, zmena: "zapnuto" | "vypnuto" | "spravce"): EmailZprava {
  const subject = zmena === "zapnuto" ? "Dvoufázové přihlášení je zapnuté" : "Dvoufázové přihlášení je vypnuté";
  const text = [
    zmena === "spravce" ? "Správce vypnul dvoufázové přihlášení k vašemu účtu v Receptáři." : `Receptář: ${subject}.`,
    "Pokud jste o změnu nežádali, ihned kontaktujte správce a změňte si heslo.",
  ].join("\n\n");
  return { sablona: "dvoufazove", to, subject, text, html: `<p>${escapeHtml(text).replace("\n\n", "</p><p>")}</p>`, odkaz: "" };
}
