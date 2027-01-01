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

Vizuální jazyk (paleta, písma, mřížka, komponenty) je popsaný v [`docs/DESIGN.md`](docs/DESIGN.md), návrh a stav účtů, skupin a provozu v [`docs/PRODUKCE.md`](docs/PRODUKCE.md).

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

## Kde co je

| Úkol | Soubory |
|---|---|
| Seznam, detail a úprava receptu | `src/app/recepty/`, `src/components/recipe/` |
| API receptů, validace, kdo smí co | `src/app/api/recipes/`, `src/lib/recipe-input.ts`, `src/lib/recipe-access.ts` |
| Režim vaření a minutky | `src/components/recipe/RecipeDetailView.tsx`, `src/lib/cooking-text.ts`, `src/lib/timers.ts`, `src/lib/timers-store.ts` |
| Suroviny, porce, nákupní seznam | `src/lib/ingredients.ts`, `src/lib/ingredient-match.ts`, `src/lib/nakup.ts` |
| Fotky | `src/lib/photos.ts`, `src/lib/recipe-photos.ts`, `src/app/api/photos/` |
| Přihlášení, registrace, hesla | `src/proxy.ts`, `src/lib/auth.ts`, `src/lib/registrace.ts` |
| Skupiny a sekce | `src/lib/skupiny.ts`, `src/lib/sekce.ts`, `src/app/skupiny/`, `src/app/sekce/` |
| Sdílecí odkazy | `src/lib/shares.ts`, `src/app/s/` |
| Nastavení účtu | `src/app/nastaveni/`, `src/components/nastaveni/`, `src/lib/nastaveni.ts` |
| Předplatné | `src/lib/platby.ts`, `src/lib/platby-config.ts`, `src/app/api/platby/` |
| E-maily | `src/lib/email.ts`, `src/lib/email-sablony.ts` |
| Schéma a migrace databáze | `src/db/schema.ts`, `src/scripts/` |
| Nasazení, zálohy, monitoring | `scripts/nasadit.sh`, `deploy/hermes/INSTALACE.md` |

Generované soubory: `src/app/tokens.css` vzniká z `src/lib/design-tokens.ts` (`npm run tokens`, kontrola `npm run tokens:check`), neupravuje se ručně. Ikony aplikace vyrábí `scripts/generate-pwa-icons.ts` z `public/icons/icon.svg`.

### Testy

Testy bez databáze jdou spustit jednotlivě, např. `npx tsx scripts/test-ingredients.ts`. Celá sada `bash scripts/test-all.sh` potřebuje soubor `.env.test` s proměnnými jako `.env` a lokální databázi, jejíž jméno končí `_test`, s tabulkami založenými stejnými kroky jako výše a po `src/scripts/migrate-appka.ts`. Skripty potřebují `curl` a `jq`. Server na portu `TEST_PORT` (výchozí 3011) si sada spouští sama.

## Stav

Osobní projekt, v provozu pro rodinu, vzniklý v roce 2026.
