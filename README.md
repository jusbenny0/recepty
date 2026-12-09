# Receptář

Rodinná kuchařka pro pár lidí, kteří vaří podle stejných receptů. Webová aplikace navržená hlavně pro telefon opřený u linky: najít recept, přepočítat porce, odškrtávat suroviny a kroky a nenechat obrazovku zhasnout.

![Receptář: seznam receptů, detail a režim vaření na desktopu a mobilu](docs/screenshot.png)

## Co umí

- **Recepty s fotkou, porcemi a štítky.** Soukromé, nebo sdílené s ostatními účty.
- **Hledání bez diakritiky** v názvu, popisu, štítcích i surovinách („cuketa“ najde i „Cuketové placky“).
- **Verze receptu.** Jedno jídlo, víc variant (bez masa, s bulgurem…). Varianta mění seznam surovin (přidat, odebrat, nahradit) a případně postup; detail i režim vaření skládají suroviny podle vybrané verze.
- **Přepočet porcí** včetně zlomků (`1/2`, `1 1/2`).
- **Režim vaření:** velké písmo, odškrtávání surovin, krok po kroku tlačítkem pod palcem, obrazovka nezhasne (Screen Wake Lock API), ovládání klávesnicí na desktopu. Stav odškrtnutí přežije zavření prohlížeče.
- **Tipy od rodiny** jako lístečky u receptu.
- **Účty zakládá správce.** Jen uživatelské jméno a heslo, první přihlášení vynutí změnu hesla.

## Stack

| Vrstva | Technologie |
|---|---|
| Aplikace | Next.js 16 (App Router, Server Components, Proxy), React 19, TypeScript |
| Vzhled | Tailwind CSS v4 (tokeny v `src/app/globals.css`), `class-variance-authority`, ikony Lucide |
| Data | PostgreSQL, Drizzle ORM |
| Přihlášení | Better Auth (plugin username, registrace vypnutá) |
| Fotky | sharp: WebP max 1600 px a náhled 800×600, bez EXIF, uložené na disku |

Vizuální jazyk (paleta, písma, mřížka, komponenty) je popsaný v [`docs/DESIGN.md`](docs/DESIGN.md), produktové problémy a plán v [`docs/PLAN-produkt.md`](docs/PLAN-produkt.md).

### Jak je to postavené

- `src/proxy.ts`: jedna brána pro přihlášení. Nepřihlášený dostane u API `401`, stránky přesměrují na `/login`; účet s vynucenou změnou hesla jde na `/set-password`.
- Cizí soukromý recept vrací `404`, ne `403`, aby neprozradil, že existuje. Fotky soukromých receptů se servírují s `Cache-Control: private`.
- `src/lib/photos.ts` je jediná hranice pro práci se soubory fotek a `getPhotoUrl()` jediné místo, kde vzniká jejich URL. Přesun úložiště je změna jednoho souboru.
- Verze receptu se ukládají jako `jsonb` s verzovaným formátem změn (`{ version: 1, ingredients: [...] }`), skládání je čistá funkce v `src/lib/variations.ts`.

## Spuštění

Potřeba: Node.js 20.9 nebo novější, PostgreSQL 15 nebo novější.

```bash
git clone https://github.com/jusbenny0/recepty.git
cd recepty
npm ci
cp .env.example .env          # doplň hodnoty, viz níže
createdb recepty
npx drizzle-kit push          # tabulky receptů ze schématu
npm run db:migrate            # tabulky přihlášení a oblíbených
npm run db:seed               # založí správce (heslo vypíše, když není v .env)
npm run dev                   # http://localhost:3000
```

Proměnné prostředí (`.env.example`):

| Proměnná | Význam |
|---|---|
| `DATABASE_URL` | připojení k PostgreSQL |
| `BETTER_AUTH_SECRET` | náhodný tajný klíč, např. `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | adresa, na které aplikace běží |
| `NEXT_PUBLIC_APP_URL` | veřejná adresa pro absolutní metadata (náhledy odkazů) |
| `TRUSTED_ORIGINS` | další povolené původy oddělené čárkou (volitelné) |
| `ADMIN_USERNAME`, `ADMIN_INITIAL_PASSWORD` | první účet správce (heslo volitelné, jinak se vygeneruje) |

Kontrola před commitem: `npm run lint` a `npm run build`. Fotky se ukládají do `data/uploads/` (v `.gitignore`).

## Stav

Osobní projekt, v provozu pro rodinu. Návrh i kód vznikly v roce 2026 jako spolupráce člověka s AI agenty: zadání, produktová rozhodnutí a kontrola výsledku jsou moje, většinu kódu napsali agenti podle specifikací v repozitáři.
