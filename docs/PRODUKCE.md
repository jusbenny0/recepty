# Receptář pro kohokoli: návrh (NÁVRH, nic z toho není implementované)

Zadání (Adam, 20. 12.): „udělej prostě production ready app, kde si user může udělat účet a používat app sám, bmq.cz vezmu“.
Cíl: kdokoli si založí účet a má vlastní kuchařku. Lenčiny recepty (164) zůstanou rodině.

Stav dokumentu: návrh k rozhodnutí. Vychází z větve `produkce` (commit `1f6124e`, ten samý commit běží na produkci).
Značky: **[prod]** = ověřeno čtecím dotazem na produkční DB nebo na Hermesovi 20. 12. 2026, **[kód]** = jen z kódu,
**[neověřeno]** = ceny, limity a chování cizích služeb, které jsem nečetl u zdroje.

---

## 1. Současný stav a co chybí

### Čísla z produkce [prod]
| co | počet |
|---|---|
| účty | 2 (1 admin), oba s e-mailem `<jméno>@recepty.local`, `email_verified = true`, `must_change_password = false` |
| recepty | 164, všechny živé (Koš prázdný), **všechny `visibility = 'public'`**, jediný vlastník: jeden účet, který není admin (podle zadání Lenčin), `user_id IS NULL` 0, kopie 0 |
| zástupné fotky | 100 receptů má `photo_placeholder = true` |
| variace | 8 (všech 8 s vlastní fotkou) |
| lístečky | 26 |
| oblíbené | 1, rozhodnutí (`recipe_decisions`) 10 |
| sdílecí odkazy aktivní | 0, editoři 0 |
| relace | 11, řádky `verification` 0, žádosti o heslo 0 |
| `data/uploads` | 172 souborů + 172 náhledů v `thumb/`, celkem 18 MB |
| velikost DB | 9 MB (PostgreSQL 17.11) |
| tabulky | `account`, `recipe_decisions`, `recipe_editors`, `recipe_shares`, `recipe_variations`, `recipes`, `session`, `sticky_notes`, `user`, `user_favorites`, `verification` |

### Jak to dnes funguje [kód]
- **Přihlášení:** Better Auth 1.7.31 (`src/lib/auth.ts`), `emailAndPassword.disableSignUp: true`, plugin `username` (přihlášení jménem,
  `/api/auth/sign-in/username`), plugin `bearer({ requireSignature: true })` pro appku, relace na rok (`expiresIn` 365 dní, `updateAge` 1 den).
  Účty zakládá jen admin (`createUser` v `src/app/actions/users.ts`, e-mail se vymyslí jako `<jméno>@recepty.local`, heslo min. 6 znaků,
  `mustChangePassword = true`). Better Auth má jinak výchozí minimum 8 znaků.
- **Zapomenuté heslo:** bez e-mailu. `POST /api/zapomenute-heslo { username }` zapíše `user.password_reset_requested_at`, admin ve Správě nastaví
  dočasné heslo (`applyTemporaryPassword` v `src/lib/password-reset.ts`), limit 10 žádostí / 15 min / IP v paměti.
- **Viditelnost receptu:** `recipes.visibility IN ('private','public')` (CHECK `recipes_visibility_check`). `public` znamená
  **„vidí každý přihlášený účet“** (popisek ve formuláři: „Recept uvidí všichni přihlášení uživatelé.“). Oprávnění jsou v `src/lib/recipe-access.ts`
  (`computeRecipeAccess`, `visibleRecipeSql`, `visibleRecipeCondition`): vidí veřejný + vlastník + editor + admin, upravuje vlastník/editor/admin,
  maže a mění viditelnost/editory vlastník a admin.
- **Editoři:** `recipe_editors (recipe_id, user_id, added_by)`; výběr editora z `GET /api/users`, který vrací **všechny účty** každému přihlášenému.
- **Sdílení odkazem:** `recipe_shares (token, revoked_at)`, stránka `/s/<token>` bez přihlášení, fotka přes `/s/<token>/foto` jen u `public`.
- **Kopie:** `recipes.copied_from*`, kopie je soukromá a patří kopírujícímu.
- **Oblíbené:** `user_favorites` per účet (sloupec `recipes.is_favorite` je pozůstatek, API ho počítá z `user_favorites`).
- **Vaření / historie:** `recipe_decisions` per účet, ale `COOKING.COOLDOWN_SCOPE = "household"` (`src/lib/cooking.ts`) a `GET /api/history` berou
  záznamy **všech účtů** k receptům, které vidím.
- **Koš:** `recipes.deleted_at`, 30 dní (`TRASH_DAYS`), úklid bez cronu při zobrazení Koše.
- **Admin:** `/admin` (správa účtů, reset hesla), `GET /api/admin/users`. Admin vidí i cizí soukromé recepty (`computeRecipeAccess`).
  `deleteUser` převede recepty smazaného účtu na admina.
- **Fotky:** `src/lib/photos.ts`, vstup max 10 MB, ověření přes `sharp`, uloží se WebP 1600 px + náhled 800×600 do `data/uploads/<uuid>.webp`.
  Fotka nemá v DB vlastníka ani velikost; přístup se odvozuje od receptu (`/api/photos/[key]`).
- **Rate limit:** Better Auth (v produkci zapnutý, paměť): obecně 100 / 10 s, `/sign-in*`, `/sign-up*`, `/change-password`, `/change-email` 3 / 10 s,
  `/request-password-reset`, `/send-verification-email` 3 / 60 s (ověřeno v `node_modules/better-auth/dist/api/rate-limiter/index.mjs`).
  IP z `cf-connecting-ip` (`src/lib/client-ip.ts`). Vlastní API (`/api/recipes` apod.) limit nemá.
- **CSRF / původ:** `trustedOrigins` přes `checkTrustedOrigin` (`src/lib/auth-origins.ts`), cookie `SameSite=Lax`, `Secure` při https.
  CSP jen jako Report-Only (`next.config.ts`).
- **Proxy (`src/proxy.ts`):** bez přihlášení jen `/api/auth/*`, `/s/*`, `/zapomenute-heslo`, `/api/zapomenute-heslo`, `/login`.
- **Migrace:** `src/scripts/migrate-appka.ts`, idempotentní a aditivní, spouští ji `scripts/nasadit.sh` (krok 5).
- **Nasazení:** `scripts/nasadit.sh` na Hermesovi: záloha `pg_dump -Fc` do `recepty-zalohy/`, ff-merge `origin/master`, install, migrace, build do
  `.next-new`, výměna, kontrola `/login` 200 a `/api/recipes` 401, při chybě návrat **jen buildu** (DB se nevrací).
- **Zálohy [prod]:** cron root `30 4 * * * /usr/local/sbin/recepty-backup.sh`: `pg_dump | gzip` + `tar` uploads do `/srv/backups/recepty`,
  drží posledních 7 kusů od každého (dnes 107 MB). Slabiny: leží na stejném disku jako aplikace, `tar … || true` polkne chybu, selhání nikdo nehlásí,
  zkouška obnovy není nikde zapsaná [neověřeno], adresář `recepty-zalohy/` (dumpy z `nasadit.sh` po ~83 kB a jeden ruční tar fotek, celkem 16 MB) se nerotuje. Na Hermesovi je `rclone` bez nastavených remotů; Lotes už denně kopíruje
  zálohu na úložiště `media:` (skript `/usr/local/sbin/lotes-backup`), to je hotový vzor zdarma.
- **Doména [prod]:** `recepty.bmq.cz` jde přes Cloudflare Tunnel na `127.0.0.1:3010`. Apex `bmq.cz` dnes obsluhuje **jiný web** (odpověď 307 na `/en`).
  DNS bmq.cz je u Cloudflare, nemá MX, SPF ani DMARC.
- **Appka [kód]:** `../app` (Expo, Android `com.jusbenny0.recepty`, scheme `recepty`). Adresa natvrdo `https://recepty.bmq.cz` v `src/lib/config.ts`
  a `src/app/login.tsx`. Přihlášení jménem (`/api/auth/sign-in/username`), token z hlavičky `set-auth-token`, 403 „Vyžadována změna hesla“ posílá na web.

### Co chybí pro „kdokoli si založí účet“
1. **Oddělení dat.** Hodnota `public` by po otevření registrace ukázala všech 164 receptů každému cizímu účtu. Stejně tak `GET /api/users`
   (seznam všech účtů), `addEditor` (přijme libovolné `userId`), historie a cooldown vaření („household“ = všechny účty).
2. Registrace e-mailem, ověření e-mailu, zapomenuté heslo e-mailem, změna e-mailu. Dnes aplikace žádné e-maily neposílá.
3. Skupiny (rodina, domácnost) a pozvánky místo „všichni přihlášení“.
4. Ochrana proti botům (Turnstile), limity pro API a nahrávání, kvóty.
5. GDPR: smazání účtu uživatelem, export, podmínky, zásady.
6. Zálohy mimo Hermes, test obnovy, upozornění; health endpoint a hlídání dostupnosti.
7. Appka: přihlášení e-mailem, registrace, viditelnost „skupina“.

---

## 2. Datový model

### 2.1 Princip
- **Vlastník:** `recipes.user_id` zůstává vlastníkem (beze změny).
- **Viditelnost** (`recipes.visibility`): `private` (vlastník + editoři), `group` (členové skupiny `recipes.group_id` + editoři).
  Hodnota `public` se ruší jako „všichni přihlášení“: po migraci ji žádný recept nemá a server ji od starých klientů **čte jako `group`**, nikdy jako „svět“.
- **Veřejný odkaz:** zůstává stávající `recipe_shares` (`/s/<token>`), nic nového. Jen se změní podmínka: odkaz smí vytvořit vlastník (u `group` receptu
  i admin skupiny); fotka na `/s/<token>/foto` se ukáže, když recept má vlastní fotku a odkaz není zrušený (dnes navíc `visibility = 'public'`).
- **Recept patří nejvýš do jedné skupiny** (`recipes.group_id`). Kdo chce recept ve dvou skupinách, uloží si kopii (stávající `copyRecipe`).

### 2.2 Nové tabulky (SQL do `src/scripts/migrate-appka.ts`, Drizzle do `src/db/schema.ts`)
```sql
CREATE TABLE IF NOT EXISTS groups (
  id serial PRIMARY KEY,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  created_by text REFERENCES "user"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS group_members (
  group_id integer NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id  text    NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  role     text    NOT NULL DEFAULT 'member',
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id),
  CONSTRAINT group_members_role_check CHECK (role IN ('owner', 'admin', 'member'))
);
CREATE INDEX IF NOT EXISTS idx_group_members_user ON group_members (user_id);

CREATE TABLE IF NOT EXISTS group_invites (
  id serial PRIMARY KEY,
  group_id integer NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,           -- sha256(token); samotný token jen v odkazu
  email text,                                -- NULL = odkaz pro kohokoli, jinak jen pro tuhle adresu
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  created_by text REFERENCES "user"(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,           -- výchozí now() + 7 dní
  max_uses integer NOT NULL DEFAULT 1 CHECK (max_uses BETWEEN 1 AND 20),
  uses integer NOT NULL DEFAULT 0,
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_group_invites_group ON group_invites (group_id);

-- Fotky s vlastníkem a velikostí (kvóty, export, smazání účtu)
CREATE TABLE IF NOT EXISTS uploads (
  key text PRIMARY KEY,                      -- <uuid>.webp, stejné jako photo_key
  user_id text REFERENCES "user"(id) ON DELETE SET NULL,
  bytes integer NOT NULL,                    -- plná + náhled
  placeholder boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_uploads_user ON uploads (user_id);

ALTER TABLE recipes ADD COLUMN IF NOT EXISTS group_id integer REFERENCES groups(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_recipes_group_id ON recipes (group_id) WHERE group_id IS NOT NULL;
```
- Vlastník skupiny je vždy právě jeden (`role = 'owner'`); částečný unikátní index
  `CREATE UNIQUE INDEX IF NOT EXISTS group_members_one_owner ON group_members (group_id) WHERE role = 'owner';`.
- Smazání skupiny: `recipes.group_id` → NULL přes FK a recepty se v téže transakci přepnou na `private` (jinak by `group` bez skupiny viděl jen vlastník,
  což je správně, ale UI by ukazovalo nesmysl).
- `uploads` se plní v `processAndSavePhoto` / `copyPhotoFile` (nový parametr `userId`) a maže v `deletePhotoFile`. Zástupné fotky (`placeholder = true`)
  se do kvóty nepočítají.

### 2.3 Oprávnění (nový `src/lib/recipe-access.ts`)
| | vidí | upravuje | maže, mění viditelnost/skupinu, editory, sdílí odkaz |
|---|---|---|---|
| vlastník | ano | ano | ano |
| editor (`recipe_editors`) | ano | ano | ne |
| člen skupiny (`group`) | ano | ne (jako dnes „veřejný“ pro ostatní) | ne |
| admin/owner skupiny | ano | ano | jen odebrat ze skupiny (`group_id` NULL → vrací se vlastníkovi jako `private`) |
| admin aplikace | viz otázka O3 | | |

- `visibleRecipeSql(alias, userParam)` se změní na:
  `deleted_at IS NULL AND (user_id = $u OR EXISTS editor OR (visibility = 'group' AND EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = r.group_id AND gm.user_id = $u)))`.
  Totéž `visibleRecipeCondition`, `computeRecipeAccess` dostane `isGroupMember`, `groupRole` (načte `loadRecipeAccess` jedním dotazem).
- `/api/photos/[key]`: místo `isPrivate = visibility === "private"` vždy `getRecipeAccess(...).canView || canRestore`.
- Editora lze přidat jen z „lidí, se kterými jsem ve skupině“ (`addEditor` ověří společnou skupinu; jinak `user_not_found`).
- `GET /api/users` vrátí jen spolučleny mých skupin (`SELECT DISTINCT … FROM group_members a JOIN group_members b USING (group_id) WHERE a.user_id = $1`).
- Vaření: `COOLDOWN_SCOPE = "household"` znamená „já + spolučlenové ve skupině receptu“; `GET /api/history` stejně.
- Kopie: `copyRecipe` povolí kopii, když divák recept vidí (dnes `public` nebo vlastník/admin); `group` recept smí zkopírovat člen skupiny.
  Editor soukromého receptu dál kopírovat nesmí.

### 2.4 Migrace existujících dat (aditivní, idempotentní)
Žádná ID ani jména v SQL; vlastníka receptů najde dotaz. Skript nejdřív ověří předpoklady a jinak skončí chybou (nic nezmění):
```sql
-- 0) Předpoklady: přesně jeden vlastník všech receptů; skupina „Rodina“ ještě neexistuje, nebo existuje s příznakem.
--    (v TS: SELECT count(DISTINCT user_id) FROM recipes WHERE user_id IS NOT NULL  → musí být 1)

-- 1) Skupina „Rodina“ (jednou). Příznak, ať ji příště najdeme bez jména:
ALTER TABLE groups ADD COLUMN IF NOT EXISTS legacy_family boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS groups_one_legacy_family ON groups (legacy_family) WHERE legacy_family;
INSERT INTO groups (name, created_by, legacy_family)
SELECT 'Rodina', (SELECT user_id FROM recipes WHERE user_id IS NOT NULL GROUP BY user_id ORDER BY count(*) DESC LIMIT 1), true
WHERE NOT EXISTS (SELECT 1 FROM groups WHERE legacy_family);

-- 2) Členové: všechny účty existující v okamžiku migrace (dnes 2). Vlastník receptů = owner, ostatní admin.
INSERT INTO group_members (group_id, user_id, role)
SELECT g.id, u.id,
       CASE WHEN u.id = g.created_by THEN 'owner' ELSE 'admin' END
FROM groups g CROSS JOIN "user" u
WHERE g.legacy_family
  AND NOT EXISTS (SELECT 1 FROM group_members m WHERE m.group_id = g.id AND m.user_id = u.id);
--    Krok je jednorázový (záznam v app_migrations, viz níže): jinak by po otevření registrace (D7) přidal do Rodiny každý nový účet.

-- 3) Recepty do skupiny (D1: jen group_id, visibility beze změny). Běží před převodem v D2;
--    po D2 se zamkne záznamem v app_migrations (jinak by později chytil cizí 'public' recepty starých klientů).
--    Kroky 1–3 jsou jedna jednorázová migrace 'skupina-rodina'.
UPDATE recipes r SET group_id = g.id
FROM groups g
WHERE g.legacy_family AND r.group_id IS NULL AND r.visibility = 'public';

-- 4) Fotky do uploads (TS: projde data/uploads, velikost z fs.stat plné + thumb; vlastník = vlastník receptu/variace)
INSERT INTO uploads (key, user_id, bytes, placeholder) VALUES (...) ON CONFLICT (key) DO NOTHING;
```
D2 (až s kódem, který `group` zná):
```sql
-- CHECK rozšířit (DROP + ADD v jedné transakci, název stejný):
ALTER TABLE recipes DROP CONSTRAINT IF EXISTS recipes_visibility_check;
ALTER TABLE recipes ADD CONSTRAINT recipes_visibility_check CHECK (visibility IN ('private', 'group', 'public'));
UPDATE recipes SET visibility = 'group' WHERE visibility = 'public' AND group_id IS NOT NULL;
UPDATE recipes SET visibility = 'private' WHERE visibility = 'public' AND group_id IS NULL;  -- dnes 0 řádků
```
- `public` v CHECK zůstává jen kvůli návratu na starý build. Odstranit až o dávku později.
- **Návrat D2** (když by se vracel build před D2): `UPDATE recipes SET visibility = 'public' WHERE visibility = 'group' AND group_id = (SELECT id FROM groups WHERE legacy_family);`
  Bez toho by starý kód `group` bral jako „ne veřejné“: druhý člen rodiny by recepty přestal vidět, ale fotky by `/api/photos` pustil každému přihlášenému
  (starý `isPrivate` testuje jen `'private'`). Dokud není otevřená registrace, jsou přihlášení jen 2 rodinné účty, takže to není únik, jen nepohodlí.
- Jednorázové kroky (2) hlídá tabulka `app_migrations (name text PRIMARY KEY, done_at timestamptz)`; `migrate-appka.ts` krok přeskočí, když je zapsaný.

### 2.5 Uživatelská jména a e-maily
- Přihlášení jménem (`/sign-in/username`) **zůstává** pro oba stávající účty i pro appku.
- Nové účty se registrují e-mailem a jménem pro zobrazení (`user.name`); `username` je volitelné (lze doplnit v profilu). Kde se dnes zobrazuje
  `display_username || username`, přidat `|| name` (`ownerLabel` v `src/lib/recipe-editors.ts`, `GET /api/users`, admin, appka).
- Přihlašovací pole „E-mail nebo jméno“: obsahuje `@` → `/api/auth/sign-in/email`, jinak `/api/auth/sign-in/username` (web i appka).
- Stávající účty mají `email = <jméno>@recepty.local` a `email_verified = true` [prod]. Proto:
  - `email_verified` se **nesmí** nastavit na false: username plugin by pak přihlášení odmítl (`node_modules/better-auth/dist/plugins/username/index.mjs`, ř. 200).
  - Doplnění e-mailu = Better Auth `/change-email` **bez** `sendChangeEmailConfirmation`: u ověřeného účtu pak Better Auth pošle odkaz
    (`requestType: "change-email-verification"`) rovnou na novou adresu a e-mail změní až po kliknutí. Ověřeno v `node_modules/better-auth/dist/api/routes/`:
    `update-user.mjs` (konec `changeEmail`) a `email-verification.mjs` (větev `change-email-verification`): `emailVerified` zůstane, jak bylo (true),
    přihlášená relace není potřeba (jen když existuje, musí patřit stejnému účtu), druhý e-mail neodchází. Potvrzení na starou adresu by šlo
    na neexistující `@recepty.local`, proto `sendChangeEmailConfirmation` nenastavovat.
  - `sendResetPassword`, `sendVerificationEmail` a všechny šablony **nic neposílají** na adresy `@recepty.local` (jen log). Dokud účet nemá skutečný e-mail,
    funguje dnešní reset přes admina (`/api/zapomenute-heslo`).

---

## 3. E-maily: registrace, ověření, zapomenuté heslo, změna e-mailu

### 3.1 Better Auth (`src/lib/auth.ts`)
```ts
emailAndPassword: {
  enabled: true,
  disableSignUp: process.env.REGISTRACE !== "zapnuta",   // vypínač pro D7
  requireEmailVerification: true,
  minPasswordLength: 8,                                   // sjednotit s createUser / setUserPassword (dnes 6)
  autoSignIn: false,
  revokeSessionsOnPasswordReset: true,
  resetPasswordTokenExpiresIn: 60 * 60,                   // 1 h
  sendResetPassword: ({ user, url }) => posliEmail(sablony.resetHesla(user, url)),
  onExistingUserSignUp: ({ user }) => posliEmail(sablony.uzMateUcet(user)),   // proti zjišťování účtů
},
emailVerification: {
  sendOnSignUp: true,
  autoSignInAfterVerification: true,
  expiresIn: 60 * 60 * 24,
  sendVerificationEmail: ({ user, url }) => posliEmail(sablony.overeni(user, url)),
},
user: {
  changeEmail: { enabled: true },                         // bez sendChangeEmailConfirmation, viz 2.5
  deleteUser: { enabled: true, sendDeleteAccountVerification, beforeDelete },  // D6
  additionalFields: { mustChangePassword: { defaultValue: false, … } },       // dnes true → samoregistrovaný by skončil na /set-password
}
```
- `mustChangePassword`: `defaultValue` přepnout na `false`. `createUser` (admin) ho nastavuje výslovně na `true`, takže se jeho chování nemění.
- S `requireEmailVerification` vrací registrace na existující e-mail stejnou odpověď jako na nový (`sign-up.mjs`, `shouldReturnGenericDuplicateResponse`).
- Přesměrování po ověření: `callbackURL=/overeno`. Po resetu stránka `/reset-hesla?token=…`.

### 3.2 Odesílání (nové `src/lib/email.ts`, `src/lib/email-sablony.ts`)
- `posliEmail({ to, subject, text, html })`: `fetch("https://api.resend.com/emails", { Authorization: Bearer RESEND_API_KEY })`, bez SDK (žádná nová závislost).
  Timeout 10 s, chyba do logu, nikdy nespadne request (Better Auth volá přes `runInBackgroundOrAwait`).
- Odesílatel `EMAIL_FROM` (výchozí `Receptář <no-reply@send.bmq.cz>`), `EMAIL_REPLY_TO` (viz O6).
- Bez `RESEND_API_KEY`: jen `console.info("[email] <šablona> pro <doména adresy>")`. Odkaz s tokenem do logu jen při `NODE_ENV !== "production"`.
- Adresy `@recepty.local` a `*.local` se přeskočí vždy.
- Šablony česky, text + jednoduché HTML bez obrázků a sledování:
  `overeni` („Potvrďte e-mail pro Receptář“), `resetHesla`, `zmenaEmailu` (ověření nové adresy), `uzMateUcet`, `pozvanka` (D5), `smazaniUctu` (D6).
  Každý e-mail: proč přišel, odkaz, platnost, „Pokud jste o nic nežádali, e-mail ignorujte.“
- Nové env (jen názvy): `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO`.

### 3.3 Zapomenuté heslo (sjednocená stránka `/zapomenute-heslo`)
Jedno pole „E-mail nebo jméno“ a vždy stejná odpověď („Pokud účet existuje, poslali jsme e-mail, nebo dostal žádost správce.“).
Stránka volá jen `POST /api/zapomenute-heslo { identifikator }` (rozšířená stávající routa), ta rozhodne:
- e-mail → `auth.api.requestPasswordReset({ body: { email, redirectTo: "/reset-hesla" } })`,
- jméno → účet se skutečným ověřeným e-mailem: totéž na jeho e-mail; účet s `@recepty.local`: dnešní `recordPasswordResetRequest` (žádost správci).

Pozor: captcha plugin i limit Better Auth běží jen nad HTTP požadavky na `/api/auth/*` (`onRequest` v `plugins/captcha/index.mjs`,
`onRequestRateLimit` v `api/index.mjs`), volání `auth.api.*` ze serveru je obchází. Proto si routa `/api/zapomenute-heslo` sama:
ověří Turnstile (`x-captcha-response` → `siteverify`, sdílená funkce se 5.1), drží dnešní limit 10 / 15 min / IP a přidá 3 / h na identifikátor.
Appka tuhle routu nevolá [kód: `../app/src` ji nezná], zapomenuté heslo v ní otevře web, takže Turnstile appku nerozbije.

### 3.4 DNS pro `send.bmq.cz` (krok pro Adama, Cloudflare DNS)
Přesné hodnoty ukáže Resend po přidání domény `send.bmq.cz`. Typicky [neověřeno]:
| typ | název | hodnota |
|---|---|---|
| TXT (DKIM) | `resend._domainkey.send.bmq.cz` | veřejný klíč z Resendu |
| MX | `send.send.bmq.cz` | `feedback-smtp.<region>.amazonses.com`, priorita 10 |
| TXT (SPF) | `send.send.bmq.cz` | `v=spf1 include:amazonses.com ~all` |
| TXT (DMARC) | `_dmarc.bmq.cz` | `v=DMARC1; p=none; rua=mailto:<Adamova adresa>` → po 2–4 týdnech bez chyb `p=quarantine` |
- bmq.cz dnes nemá MX, SPF ani DMARC [prod, dig]. DMARC na `_dmarc.bmq.cz` platí i pro subdomény.
- Záznamy v Cloudflare **bez proxy** (šedý mráček).
- Resend: bezplatný tarif řádově 3 000 e-mailů / měsíc, 100 / den [neověřeno], pro start stačí.

---

## 4. Skupiny a pozvánky

### Obrazovky (web)
- `/skupiny`: moje skupiny, „Nová skupina“.
- `/skupiny/[id]`: členové s rolí, pozvat (odkaz / e-mail), aktivní pozvánky (zrušit), přejmenovat, odejít, smazat (jen owner).
- `/pozvanka/[token]`: veřejná stránka (proxy výjimka). Nepřihlášený: „Přihlaste se nebo si založte účet“ s návratem sem. Přihlášený: „Přidat se ke skupině X“.
- Formulář receptu: „Kdo recept uvidí: Jen já / Skupina ▾“ (výběr skupiny, když je členem víc skupin). Nový recept: výchozí poslední použitá volba.

### API (`src/app/api/skupiny/…`, logika v `src/lib/skupiny.ts`)
| metoda a cesta | kdo | co |
|---|---|---|
| `GET /api/skupiny` | přihlášený | moje skupiny s rolí a počtem členů |
| `POST /api/skupiny` `{ name }` | přihlášený | vytvoří skupinu, já = owner (limit 10 skupin na účet) |
| `PATCH /api/skupiny/[id]` `{ name }` | owner, admin | přejmenuje |
| `DELETE /api/skupiny/[id]` | owner | smaže; recepty skupiny → `private` u svých vlastníků |
| `GET /api/skupiny/[id]/clenove` | člen | členové (id, jméno pro zobrazení, role), bez e-mailů |
| `PATCH /api/skupiny/[id]/clenove/[userId]` `{ role }` | owner | `admin`/`member`; předání vlastnictví = `role: "owner"` (starý owner → admin) |
| `DELETE /api/skupiny/[id]/clenove/[userId]` | owner, admin (ne vlastníka), sám sebe | odebrat / odejít |
| `POST /api/skupiny/[id]/pozvanky` `{ email?, role?, maxUses? }` | owner, admin | vrátí odkaz `https://…/pozvanka/<token>`; s e-mailem ho i pošle |
| `DELETE /api/skupiny/[id]/pozvanky/[inviteId]` | owner, admin | zruší (`revoked_at`) |
| `POST /api/pozvanky/[token]/prijmout` | přihlášený s ověřeným e-mailem | přidá do `group_members`, `uses + 1` (v transakci `SELECT … FOR UPDATE`) |

- Token: 32 bajtů `crypto.randomBytes` → base64url, v DB jen `sha256`. Platnost 7 dní, výchozí `max_uses = 1`.
  Pozvánka s e-mailem jde přijmout jen účtem s tím ověřeným e-mailem.
- **Odchod ze skupiny:** moje recepty ve skupině → `private` (zůstanou mně), moje oblíbené/rozhodnutí u cizích receptů zůstanou, ale recepty přestanu vidět.
  Owner nejdřív předá vlastnictví, nebo skupinu smaže; poslední člen = smazání skupiny.
- **Editoři vs. skupina:** editor je dál jednotlivec s právem úprav na konkrétní recept (z okruhu spolučlenů). Člen skupiny bez editora jen čte, kopíruje,
  vaří, píše si oblíbené. (Dnes „veřejný“ recept ostatní také jen čtou.)
- **Lístečky** (`sticky_notes`) nemají autora: upravuje je, kdo smí upravovat recept (beze změny).

---

## 5. Ochrana

### 5.1 Cloudflare Turnstile
- Better Auth plugin `captcha` (`better-auth/plugins`), `provider: "cloudflare-turnstile"`, `secretKey: TURNSTILE_SECRET_KEY`,
  `endpoints: ["/sign-up/email", "/request-password-reset"]`. Token v hlavičce `x-captcha-response`.
  Plugin platí plošně pro endpoint, „až po chybách“ neumí, a na `/sign-in/username` by rozbil appku (bearer, bez widgetu). Proto **ne na přihlášení**.
- **Přihlášení po chybách** vlastní hook (`hooks.before` v `auth.ts`, logika v `src/lib/prihlaseni-limit.ts`): počítadlo neúspěchů podle
  (normalizovaný identifikátor) i (IP), v paměti procesu jako dnešní `allowRequestFromIp`. Po 5 chybách za 15 min vyžaduje `x-captcha-response`
  (ověří stejné `siteverify`), jinak `403 { code: "CAPTCHA_REQUIRED" }`. Web ukáže widget, appka hlášku „Zkuste to za 15 minut nebo se přihlaste na webu“.
- `/api/zapomenute-heslo` ověřuje Turnstile sama (3.3), protože interní `auth.api.requestPasswordReset` plugin obchází.
  `POST /api/pozvanky/*/prijmout` bez captcha, jen limity.
- Env: `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`. Bez klíčů (dev) se captcha nezapíná.
- CSP: přidat `script-src https://challenges.cloudflare.com`, `frame-src https://challenges.cloudflare.com`, `connect-src https://challenges.cloudflare.com`.
- Turnstile je zdarma [neověřeno, platí pro základní použití].

### 5.2 Rate limit
| endpoint | limit | kde |
|---|---|---|
| `/api/auth/sign-up/email` | 5 / h / IP | `rateLimit.customRules` |
| `/api/auth/sign-in/*` | 3 / 10 s / IP (výchozí) + hook z 5.1 | Better Auth |
| `/api/auth/request-password-reset`, `/send-verification-email` | 3 / 60 s / IP (výchozí) | Better Auth |
| `/api/auth/change-email` | 3 / 10 s (výchozí) + 5 / den / účet | `customRules` + hook |
| `/api/zapomenute-heslo` | 10 / 15 min / IP (dnes) | beze změny |
| `POST /api/recipes`, `POST …/copy` | 60 / h / účet | nový `src/lib/limit.ts` (zobecněný `allowRequestFromIp`) |
| nahrání fotky (POST/PATCH s fotkou) | 30 / h / účet | `src/lib/limit.ts` |
| `POST /api/skupiny/*/pozvanky` | 20 / den / účet, e-mailové pozvánky 10 / den | `src/lib/limit.ts` |
| `POST /api/pozvanky/*/prijmout` | 10 / h / účet | `src/lib/limit.ts` |
- Úložiště limitů: paměť procesu (jedna instance, po restartu se nuluje). Stačí. Při víc instancích `rateLimit.storage: "database"`.

### 5.3 Kvóty a validace
- Fotka: vstup max 10 MB (dnes), uložená WebP ~50–150 kB [prod: 18 MB / 344 souborů].
- Na účet: max **500 receptů**, max **200 MB** v `uploads` (bez zástupných), max **10 variací** na recept, max 20 lístečků na recept.
  Kontrola `SELECT coalesce(sum(bytes),0) FROM uploads WHERE user_id = $1 AND NOT placeholder` před uložením; odpověď `413 { code: "quota" }`.
- Texty: `title` ≤ 200 znaků (DB dovolí 1000), `instructions` ≤ 20 000, ingredience ≤ 100 položek, štítky ≤ 20. Validace v `src/lib/recipe-input.ts` (zod).
- Jméno pro zobrazení 1–60 znaků, bez řídicích znaků; e-mail normalizovaný na malá písmena (Better Auth).

### 5.4 CSRF a původ
- Better Auth kontroluje `Origin` u cookie požadavků přes `trustedOrigins` (beze změny).
- Vlastní `POST/PATCH/DELETE /api/*` s cookie (ne bearer): v `src/proxy.ts` odmítnout, když `Origin` chybí nebo není v `resolveTrustedOrigins()`. Appka posílá bearer, nedotkne se jí to.
- Server Actions (`src/app/actions/*`) kontroluje Next sám [kód Next 16, ověřit v `node_modules/next/dist/docs` při implementaci].

### 5.5 Doména (viz O1)
- **Doporučení: zůstat na `recepty.bmq.cz`.** Nic se nemění: `BETTER_AUTH_URL`, cookies, appka (adresa je v ní natvrdo), tunel, sdílené odkazy `/s/…`.
- Kdyby appka šla na apex `bmq.cz` [prod: dnes tam běží jiný web]:
  1. Cloudflare tunel: `bmq.cz` → `127.0.0.1:3010` (místo dnešního cíle), `recepty.bmq.cz` dál směrovat na appku (nebo 301 na `bmq.cz`, ale ne pro `/api/*`, kvůli appce).
  2. `.env`: `BETTER_AUTH_URL=https://bmq.cz`, `NEXT_PUBLIC_APP_URL=https://bmq.cz`, `TRUSTED_ORIGINS` doplnit `https://recepty.bmq.cz`.
  3. Cookies jsou vázané na host: všichni se na nové doméně přihlásí znovu (web). Appka s bearer tokenem ne, pokud bude dál volat `recepty.bmq.cz`.
  4. Sdílené odkazy, QR kódy (`src/lib/qr.ts`) a e-maily berou adresu z `BETTER_AUTH_URL`; staré odkazy na `recepty.bmq.cz` musí dál fungovat.
  5. HSTS (`next.config.ts`) je bez `includeSubDomains`, beze změny.

---

## 6. GDPR

### 6.1 Smazání účtu (`/ucet` → „Smazat účet“)
- Better Auth `user.deleteUser` se `sendDeleteAccountVerification` (odkaz e-mailem; u účtu bez skutečného e-mailu heslo + potvrzení na webu).
- `beforeDelete(user)` v transakci:
  1. Skupiny, kde je owner: předat nejstaršímu adminovi, jinak nejstaršímu členovi; prázdná skupina se smaže.
  2. Recepty: `private` → smazat natrvalo včetně fotek (`purge` z `src/lib/trash.ts`). `group` → podle volby (O2): **zůstanou skupině**
     s `user_id = NULL` a `copied_from_owner`-style snímkem autora, spravují je admin/owner skupiny; nebo smazat.
  3. Fotky smazaných receptů ze souborů a z `uploads`.
- Kaskády už existují: `session`, `account`, `user_favorites`, `recipe_decisions`, `recipe_editors`, `group_members` (`ON DELETE CASCADE`), `recipe_shares.created_by`,
  `recipe_variations.created_by` (`SET NULL`).
- Admin `deleteUser` (`src/app/actions/users.ts`) přestane převádět recepty na admina; použije stejnou funkci jako uživatel.
- Zálohy: smazaná data zmizí ze záloh nejpozději po 6 měsících (rotace v kap. 7); uvést v /soukromi.

### 6.2 Export dat (`GET /api/ucet/export`)
- ZIP: `data.json` (profil bez hesla, mé recepty vč. variací a lístečků, oblíbené, rozhodnutí, členství ve skupinách) + `fotky/<key>.webp`.
- Knihovna `fflate` (malá, bez nativních částí) nebo `tar.gz` přes `node:zlib` bez nové závislosti; doporučuji `fflate` (ZIP otevře každý).
- Limit 1× za 10 min na účet, generuje se proudově (paměť).

### 6.3 Stránky (veřejné, výjimka v `src/proxy.ts`)
- `/podminky`: kdo provozuje (O6), co služba je (osobní kuchařka zdarma, bez záruky), účet a heslo, obsah uživatele (práva zůstávají autorovi;
  licence jen k zobrazení členům skupiny a přes odkaz), zakázaný obsah, kvóty a limity, ukončení účtu a smazání neaktivních (návrh: ne), změny podmínek, kontakt.
- `/soukromi`: správce a kontakt; jaká data (e-mail, jméno, heslo jako hash, recepty, fotky bez EXIF (`sharp` je odstraní), IP a prohlížeč u relací,
  záznamy vaření); účel a právní základ (plnění smlouvy, oprávněný zájem u bezpečnostních logů); doba uložení (účet do smazání, relace rok,
  logy 30 dní, zálohy do 6 měsíců); zpracovatelé (6.4); práva (přístup = export, výmaz = smazání účtu, oprava, stížnost u ÚOOÚ); kdo vidí co
  (skupina, editoři, odkaz, admin podle O3).
- Cookies: jen nezbytné (`better-auth.session_token` a související, `__Secure-` na https). Žádná analytika → **žádná cookie lišta**; věta v /soukromi.
  Turnstile nastavuje vlastní nezbytné údaje jen na stránkách s widgetem [neověřeno], zmínit.
- Registrace: zaškrtávátko „Souhlasím s podmínkami a beru na vědomí zásady“ (uložit `user.terms_accepted_at timestamptz`, aditivní sloupec).

### 6.4 Zpracovatelé
| kdo | co | poznámka |
|---|---|---|
| Resend | e-mailová adresa, text e-mailu | USA; DPA a SCC podle Resendu [neověřeno] |
| Cloudflare | veškerý provoz (tunel, DNS, Turnstile) | DPA součástí podmínek [neověřeno] |
| Hermes (vlastní server Adama) | DB, fotky, zálohy | není třetí strana |
| úložiště záloh mimo Hermes | šifrované zálohy | jen když se zvolí cloud (kap. 7) |

---

## 7. Zálohy

Nový skript ve repozitáři `scripts/zaloha.sh` (verzovaný), na Hermesovi instalace do `/usr/local/sbin/recepty-backup.sh`,
spouštění **systemd timerem** `recepty-backup.timer` (04:30, `Persistent=true`) místo řádku v crontabu (stejně jako `lotes-backup.timer`),
`OnFailure=recepty-upozorneni@%n.service` (kap. 8).

1. **DB:** `pg_dump -Fc` do `db/denni/recepty-<datum>.dump`, kontrola `pg_restore --list | grep -c "TABLE DATA" ≥ 14` (po D1), jinak chyba.
2. **Fotky:** `rsync -a --link-dest=../<včera>/ data/uploads/ uploads/<datum>/`. Fotky jsou neměnné (UUID), takže každá kopie stojí jen nové soubory.
   Bez `|| true`; chyba = selhání zálohy.
3. **Rotace (GFS):** 7 denních, 4 týdenní (neděle), 6 měsíčních (1. den v měsíci). Týdenní/měsíční = hardlink denní kopie. Odhad: DB ~50 kB × 17,
   fotky ~20 MB + přírůstky → pod 200 MB.
4. **Dumpy z `nasadit.sh`** (`recepty-zalohy/`): mazat starší než 30 dní (doplnit do `nasadit.sh` nebo do zálohy).
5. **Mimo Hermes:**
   - hned a zdarma: kopie na úložiště `media:` stejně jako Lotes (`scp`/`rsync` přes existující SSH klíč), drží 14 denních a 8 týdenních;
   - mimo dům (doporučeno po otevření registrace): `restic` (šifrovaně, deduplikace) do Cloudflare R2 nebo Backblaze B2. R2 má bezplatných 10 GB [neověřeno],
     B2 řádově 6 USD / TB / měsíc [neověřeno]; při ~200 MB prakticky zdarma. Heslo k restic repozitáři mimo vault (Tools).
6. **Test obnovy** každou neděli: `createdb recepty_obnova_test`, `pg_restore`, `SELECT count(*) FROM recipes` > 0 a shoda s produkcí ±, ověřit 5 náhodných
   `photo_key` v kopii fotek, `dropdb`. Výsledek do logu a při chybě upozornění. Ručně jednou před D7: obnovit celou appku na `localhost` z kopie z `media:`.

---

## 8. Monitoring a logy
- **Health:** `GET /api/health` (veřejný, výjimka v proxy): `SELECT 1`, zápis/čtení do `data/uploads/.health`, odpověď `{ ok, commit }` nebo 503.
  Bez detailů chyb. `nasadit.sh` přepnout z `/login` na `/api/health`.
- **Logy:** journald (`SyslogIdentifier=recepty`, dnes). Nastavit `journald` retenci 30 dní (`MaxRetentionSec=30day` v drop-inu). Do logu nikdy tokeny,
  hesla ani celé e-maily (jen doména), IP jen u bezpečnostních událostí.
- **Chyby:** timer každých 15 min: `journalctl -u recepty --since -15min | grep -ciE "error|exception"` > 0 → upozornění s prvními 5 řádky.
- **Upozornění:** jednotka `recepty-upozorneni@.service` → ntfy (push na telefon; veřejný ntfy.sh zdarma s tajným názvem tématu [neověřeno]) a/nebo e-mail
  přes Resend na Adama. Doporučuji ntfy (funguje i když vypadne Resend).
- **Dostupnost zvenku:** UptimeRobot (zdarma, 5min interval [neověřeno]) na `https://recepty.bmq.cz/api/health` s e-mailem/ntfy. Cloudflare Health Checks
  jsou placené [neověřeno]. Lokální timer na Hermesovi nepozná výpadek tunelu, proto externí.
- **Metriky pro Adama** (týdně ntfy/e-mail): nové účty, ověřené účty, recepty, místo na disku, velikost záloh.

---

## 9. Appka (`../app`)
- **Přihlášení** (`src/app/login.tsx`, `src/lib/auth.ts`): pole „E-mail nebo jméno“, s `@` → `/api/auth/sign-in/email`, jinak `/sign-in/username`.
  Nové chyby: `403 EMAIL_NOT_VERIFIED` („Potvrďte e-mail, poslali jsme vám odkaz“ + tlačítko „Poslat znovu“ → `/api/auth/send-verification-email`),
  `403 CAPTCHA_REQUIRED` (5.1), `429`.
- **Registrace:** tlačítko „Založit účet“ otevře web `/registrace` (Custom Tab, `expo-web-browser`), protože Turnstile v appce by potřeboval WebView.
  Ověřovací e-mail vede na web (`/api/auth/verify-email?…&callbackURL=/overeno`), stránka `/overeno` má tlačítko `recepty://login` (scheme `recepty` už existuje).
  Android App Links (`/.well-known/assetlinks.json`) až později.
- **Zapomenuté heslo:** odkaz na web `/zapomenute-heslo`.
- **Viditelnost:** editor receptu „Jen já / Skupina“ + výběr skupiny (`GET /api/skupiny`).
- **Dnešní APK a `group` [kód, ověřeno]:** appka posílá `visibility` jen při založení receptu, a to vždy `'public'` (`../app/src/lib/endpoints.ts`, `createRecipe`);
  úprava (`updateRecipe`, PATCH) viditelnost neposílá a appka ji nikde nezobrazuje (typ `'public' | 'private'` jen v `Recipe`). Pravidlo pro D2 na serveru:
  `POST /api/recipes` s `visibility = 'public'` → `group` do mé jediné skupiny, při víc skupinách do poslední použité (`user.last_group_id`, aditivní sloupec),
  bez skupiny → `private`. PATCH bez `visibility` nic nemění. Hodnotu `group` v odpovědích stará appka jen přenese, nic nerozbije.
- **Účet** (`src/app/ucet.tsx`): e-mail (doplnit/změnit → web), skupiny (seznam), odkazy na /podminky, /soukromi, „Smazat účet“ → web.
- **Změny v API:** nové `/api/skupiny*`, `/api/pozvanky/*`, `/api/ucet/export`, `/api/health`; `/api/users` vrací jen spolučleny; recepty přijímají
  `visibility: "private" | "group"` + `group_id`; `user` v odpovědích má `name` pro autory bez `username`.

---

## 10. Plán po dávkách
Každá dávka: vlastní větev z `produkce`, aditivní migrace v `migrate-appka.ts`, testy ve stylu `scripts/test-*.ts|sh`, nasazení přes `nasadit.sh`
(záloha před migrací je v něm). Pořadí je závazné tam, kde je napsáno „po“.

| dávka | co | soubory | testy | riziko | Adam |
|---|---|---|---|---|---|
| **D1 model** | tabulky `groups`, `group_members`, `group_invites`, `uploads`, `app_migrations`, `recipes.group_id`; naplnění „Rodina“ (2.4, kroky 0–4). `visibility` beze změny, kód tabulky nečte | `src/db/schema.ts`, `src/scripts/migrate-appka.ts`, `src/lib/photos.ts` (zápis do `uploads`) | `scripts/test-migrace-skupiny.ts`: 2× spuštění = stejný stav; 164 receptů má `group_id`; 2 členové; `uploads` = počet souborů | nízké, nic nečte nové sloupce | nic |
| **D2 přístup** (po D1) | `group` v CHECK a v `recipe-access.ts`; převod `public`→`group`; `/api/photos` přes `canView`; `/api/users`, `addEditor`, cooldown a historie jen pro spolučleny; `deleteUser` bez převodu na admina; popisky „Jen já / Rodina“; mapování `public` z `POST /api/recipes` (dnešní APK, kap. 9) | `src/lib/recipe-access.ts`, `src/lib/recipe-editors.ts`, `src/lib/cooking.ts`, `src/app/api/{photos,users,history,recipes}/…`, `src/components/recipe/RecipeForm.tsx`, `RecipeDetailView.tsx`, `src/app/actions/users.ts` | `scripts/test-skupiny-pristup.ts`: cizí účet nevidí recept, fotku, historii ani v `/api/users`; člen vidí; editor jen spolučlen; staré `public` → `group`; regrese `test-editors.sh`, `test-share.sh`, `test-kos.sh`, `test-vareni.ts` | **střední**: chyba = rodina nevidí recepty. Návratové SQL v 2.4 | po nasazení 2 min kontrola (Lenka vidí vše, Adam taky) |
| **D3 zálohy + monitoring** (může hned, paralelně s D1/D2) | `scripts/zaloha.sh`, systemd timer, kopie na `media:`, test obnovy, `/api/health`, upozornění ntfy, UptimeRobot | `scripts/zaloha.sh`, `scripts/systemd/*`, `src/app/api/health/route.ts`, `src/proxy.ts`, `scripts/nasadit.sh` | ruční obnova na localhost; `curl /api/health`; simulované selhání → přijde ntfy | nízké | ntfy téma do telefonu; účet UptimeRobot; (později) R2/B2 |
| **D4 e-mail** (po D2) | Resend, šablony, ověření, reset e-mailem, změna/doplnění e-mailu, sjednocené zapomenuté heslo, `/ucet` (profil), `minPasswordLength` 8, `mustChangePassword` default false. Registrace **vypnutá** | `src/lib/auth.ts`, `src/lib/email.ts`, `src/lib/email-sablony.ts`, `src/lib/password-reset.ts`, `src/app/{ucet,overeno,reset-hesla,zapomenute-heslo}/…`, `src/proxy.ts` | `scripts/test-email.ts` bez klíče (log), `@recepty.local` se neposílá, reset tokenem, změna e-mailu u ověřeného účtu jde na novou adresu, přihlášení jménem dál funguje | střední: překlep v DNS = e-maily ve spamu | Resend účet + API klíč do `.env`, DNS záznamy 3.4, doplnit si e-mail v profilu (oba účty) |
| **D5 skupiny a pozvánky** (po D2, s D4 kvůli e-mailovým pozvánkám) | API a stránky z kap. 4 | `src/lib/skupiny.ts`, `src/app/api/skupiny/**`, `src/app/api/pozvanky/**`, `src/app/skupiny/**`, `src/app/pozvanka/[token]/page.tsx`, `src/lib/limit.ts` | `scripts/test-skupiny.ts`: vytvoření, pozvání, přijetí (expirace, `max_uses`, cizí e-mail), odchod (recepty → `private`), předání vlastnictví, smazání | střední | nic |
| **D6 GDPR + stránky** (po D4) | smazání účtu, export, `/podminky`, `/soukromi`, `terms_accepted_at` | `src/lib/ucet-smazani.ts`, `src/app/api/ucet/export/route.ts`, `src/app/{podminky,soukromi}/page.tsx` | `scripts/test-smazani-uctu.ts`: soukromé recepty a fotky pryč, skupinové podle O2, kaskády; export obsahuje jen moje data | střední (mazání) | přečíst a schválit texty, O2, O3, O6 |
| **D7 registrace = spuštění** (po D2–D6) | `/registrace`, Turnstile, hook „po chybách“, limity a kvóty (5.2–5.3), CSP, Origin kontrola v proxy, `REGISTRACE=zapnuta` | `src/lib/auth.ts`, `src/lib/prihlaseni-limit.ts`, `src/app/registrace/page.tsx`, `src/app/login/…`, `next.config.ts`, `src/proxy.ts`, `src/app/api/recipes/**` | `scripts/test-registrace.ts`: registrace → e-mail → ověření → přihlášení; duplicitní e-mail stejná odpověď; bez captcha 403; 6. chybné přihlášení chce captcha; kvóta 413; nový účet nevidí Rodinu | **vysoké** (otevření světu). Vypínač `REGISTRACE` | Turnstile site + secret klíč do `.env`; ruční zkouška registrace cizím e-mailem; „ano“ ke spuštění |
| **D8 appka** (po D4, plně po D7) | přihlášení e-mailem, chyby, odkazy na registraci a reset, výběr skupiny, profil | `../app/src/app/login.tsx`, `src/lib/auth.ts`, `src/app/ucet.tsx`, editor receptu, `src/lib/texty.ts` | ruční na zařízení; stará verze appky proti novému serveru (mapování `public`) | nízké | nainstalovat novou APK |

---

## 11. Otevřené otázky pro Adama
1. **O1 Doména.** Appka na `bmq.cz`, nebo zůstat na `recepty.bmq.cz`? Na `bmq.cz` dnes běží jiný web a appka má `recepty.bmq.cz` natvrdo.
   **Doporučuji zůstat na `recepty.bmq.cz`**, `bmq.cz` případně později přesměrovat; nulové riziko pro appku a odkazy.
2. **O2 Smazání účtu a recepty ve skupině.** **Doporučuji: zůstanou skupině** (bez autora, spravují je admini skupiny); soukromé se smažou.
   Alternativa: smazat vše, skupina o recepty přijde.
3. **O3 Admin aplikace a cizí recepty.** Dnes admin vidí i cizí soukromé recepty. **Doporučuji, aby admin cizí recepty neviděl** (jen správa účtů:
   reset hesla, zablokování, smazání). Jednodušší /soukromi a důvěra cizích lidí.
4. **O4 Veřejný katalog.** Mají být recepty veřejně vidět všem účtům (komunitní „objevuj“)? **Doporučuji ne**, sdílet jen odkazem `/s/…`; katalog případně
   jako samostatná pozdější funkce s moderací.
5. **O5 Zálohy mimo dům.** Stačí kopie na `media:` (zdarma, ale ve stejném domě), nebo i šifrovaně do cloudu (R2/B2, odhad 0 Kč při 200 MB [neověřeno])?
   **Doporučuji obojí**: `media:` v D3, cloud před D7.
6. **O6 Provozovatel a kontakt v podmínkách.** Kdo je správce údajů a kam se píše? **Doporučuji Adam jako fyzická osoba** a kontakt `recepty@bmq.cz`
   přes Cloudflare Email Routing (přeposílání zdarma [neověřeno]) do Adamovy schránky; stejná adresa jako `EMAIL_REPLY_TO`.

---

## 12. Rizika
- **Únik rodinných receptů** při otevření registrace, pokud D2 nebude hotová a ověřená. Proto D7 až po D2 a test „nový účet nevidí Rodinu“ v D7.
- **Návrat po D2** vrací jen build, DB zůstává s `group`; bez návratového SQL (2.4) přestane druhý člen vidět recepty.
- **Starší appka** posílá `public`: bez mapování na serveru by uložila neplatnou hodnotu nebo (dnešní PATCH) přepsala na `private`.
- **E-maily ve spamu** (nová doména bez reputace): DKIM/SPF/DMARC, žádné odkazy na cizí domény, nízké objemy.
- **Spam registrace a zneužití úložiště:** Turnstile + limity + kvóty; nahrané fotky se přes `sharp` vždy překódují, nic se neservíruje tak, jak přišlo.
- **Limity v paměti** se po restartu nulují a nesdílí se mezi instancemi (dnes jedna instance, přijatelné).
- **Hermes je jeden stroj doma:** výpadek proudu/internetu = výpadek služby; zálohy mimo dům řeší data, ne dostupnost.
- **Právní:** cizí lidé = skutečné povinnosti správce (GDPR, obsah uživatelů). Texty /podminky a /soukromi z tohoto návrhu nejsou právní rada.
- **Better Auth** změny mezi verzemi (1.7.x): chování ověřeno v `node_modules` verze 1.7.31; při upgradu znovu projít 2.5 a 3.1.
- **Next 16.5** má odlišné konvence (`proxy.ts` místo middleware apod.); implementace musí číst `node_modules/next/dist/docs`. `AGENTS.md` je v hlavním checkoutu `receptar/` a v `app/`, v tomhle worktree chybí.
