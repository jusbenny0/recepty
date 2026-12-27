# Receptář pro kohokoli: návrh a stav (D1–D6 jsou implementované ve větvi `produkce`, zbytek je návrh)

Zadání (Adam, 20. 12.): „udělej prostě production ready app, kde si user může udělat účet a používat app sám, bmq.cz vezmu“.
Cíl: kdokoli si založí účet a má vlastní kuchařku. Lenčiny recepty (164) zůstanou rodině.

Stav dokumentu: otázky O1–O6 **rozhodnuté 20. 12.** (kap. 11), D1 hotová v kódu a ověřená na kopii produkční DB (kap. 2.6), D2 hotová v kódu, ověřená na testovací DB, na produkci čeká na nasazení (kap. 2.7), D3 hotová v kódu, na Hermesovi čeká na instalaci (kap. 7, 8,
`deploy/hermes/INSTALACE.md`). Vychází z větve `produkce` (commit `1f6124e`, ten samý commit běží na produkci).
**Doplněk 20. 12. večer:** podle zadání jsou D1, D2 a D3 na produkci nasazené (`origin/master` 357bff7, z vývojového stroje neověřeno).
D4 (e-maily zatím jen do logu, profil `/ucet`) je hotová v kódu, ověřená na testovací DB, na produkci čeká na nasazení (kap. 3.5).
**Doplněk 20. 12. noc:** podle zadání jsou D1–D4 na produkci nasazené (`origin/master` 3e817a3, z vývojového stroje neověřeno).
D5 (skupiny a pozvánky) je hotová v kódu, ověřená na testovací DB, na produkci čeká na nasazení (kap. 4.1).
**Doplněk 20. 12. pozdě v noci:** podle zadání jsou D1–D5 na produkci nasazené (`origin/master` 9cd3c47, z vývojového stroje neověřeno).
D6 (GDPR: export, smazání účtu, `/soukromi`, `/podminky`) je hotová v kódu, ověřená na testovací DB, na produkci čeká na nasazení (kap. 6.5).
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
- **Proxy (`src/proxy.ts`):** bez přihlášení jen `/api/auth/*`, `/s/*`, `/zapomenute-heslo`, `/api/zapomenute-heslo`, `/login` (D3 přidala `/api/health`, D4 `/overeno` a `/reset-hesla`).
- **Migrace:** `src/scripts/migrate-appka.ts`, idempotentní a aditivní, spouští ji `scripts/nasadit.sh` (krok 5).
- **Nasazení:** `scripts/nasadit.sh` na Hermesovi: záloha `pg_dump -Fc` do `recepty-zalohy/`, ff-merge `origin/master`, install, migrace, build do
  `.next-new`, výměna, kontrola `/login` 200 a `/api/recipes` 401, při chybě návrat **jen buildu** (DB se nevrací).
  > **POZOR po návratu na starší build (automatickém i ručním): NEMAZAT ÚČTY a NEVYSYPÁVAT KOŠ** (ani „Smazat natrvalo“),
  > dokud znovu neběží nová verze. Starý kód nezná tabulku `recipe_photos`: při smazání účtu by smazal i soubory dalších
  > fotek receptů, které mají zůstat, a po vysypání Koše (i jeho pouhém otevření, které maže recepty starší
  > 30 dnů) by soubory dalších fotek zůstaly na disku bez evidence.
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
6. Zálohy s rotací a kontrolou, test obnovy, upozornění; health endpoint a hlídání dostupnosti (D3; zálohy jen lokálně na Hermesovi, O5).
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
| admin aplikace | vidí i cizí soukromé recepty, se štítkem „Soukromé“ (O3, rozhodnuto 20. 12.) | | |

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
- **Návrat D2** (když by se vracel build před D2): `UPDATE recipes SET visibility = 'public' WHERE visibility = 'group' AND group_id = (SELECT id FROM groups WHERE legacy_family);` a `DELETE FROM app_migrations WHERE name = 'd2-viditelnost-skupina';` (přesný postup a ověření v 2.7).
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

### 2.6 D1: stav implementace (20. 12., hotovo v kódu; podle zadání D2 je na produkci nasazená, `origin/master` 7a24211)
**Co je v kódu.** Schéma v `src/db/schema.ts` (`groups`, `groupMembers`, `groupInvites`, `uploads`, `appMigrations`, `recipes.group_id`),
SQL v `src/scripts/migrate-appka.ts` (`migrateD1Schema`, `migrateD1Data`): jen `CREATE … IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, FK přes `DO $$ … IF NOT EXISTS`.
`visibility` a CHECK `recipes_visibility_check` beze změny, oprávnění (`recipe-access.ts`) nové tabulky nečtou. O3 (štítek „Soukromé“) model nepotřebuje, je to jen UI v D2.

**Odchylky od 2.4 (rozhodnuté při implementaci):**
- Krok 0: víc vlastníků receptů = chyba a rollback (nic se nezmění, `nasadit.sh` skončí před buildem). Bez účtů (čerstvá DB) se krok přeskočí a **nezapíše**,
  proběhne při dalším běhu. Bez receptů je zakladatelem Rodiny nejstarší admin.
- Krok 3: `group_id` dostanou recepty `public` **nebo** recepty členů Rodiny (i soukromé). `group_id` je „domovská“ skupina, kdo recept vidí, určuje v D2 dál
  `visibility`. Kdyby soukromý recept `group_id` neměl, po přepnutí na `public` mezi D1 a D2 by ho převod v D2 udělal soukromým.
- Opakovaný krok při každém běhu: recept člena Rodiny bez `group_id` ho dostane (pojistka pro recepty uložené starým buildem během nasazení).
  **D2/D5 ho musí zamknout** (`app_migrations`), až půjde Rodinu opustit, jinak by vracel do Rodiny recepty bývalého člena.
- `uploads` se doplňují při každém běhu podle klíčů v DB (`recipes.photo_key`, `recipe_variations.photo_key`), ne průchodem adresáře. Velikost = plná + náhled
  z `data/uploads` (jiný adresář: proměnná `MIGRATE_UPLOAD_DIR`). Chybějící soubor se přeskočí a vypíše počet. Vlastník fotky receptu = vlastník receptu,
  fotky variace = `created_by` variace (jinak vlastník receptu).

**Kód aplikace plní nové sloupce (chování se nemění, nic je nečte):**
- `POST /api/recipes` a kopie (`copyRecipe`): `group_id` = Rodina, když je autor jejím členem (`familyGroupIdFor` v `src/lib/rodina.ts`), jinak NULL.
  Kopie zůstává soukromá. Zdůvodnění: bez toho by recepty založené mezi D1 a D2 neměly skupinu a převod v D2 by je skryl rodině.
- `createUser` (Správa): nový účet se ve stejné transakci přidá do Rodiny (správce aplikace s rolí `admin`, ostatní `member`). Dnes každý účet vidí všechny
  „veřejné“ recepty, po D2 jen člen. Bez toho by účet založený mezi D1 a D2 po D2 recepty rodiny ztratil. Bez Rodiny (čerstvá DB) nic.
- `src/lib/photos.ts`: `processAndSavePhoto` a `copyPhotoFile` zapíšou řádek do `uploads` (vlastník = kdo nahrál, velikost, příznak zástupné),
  `deletePhotoFile` ho smaže. Zápis je best-effort: chyba se zaloguje a nahrávání nikdy neshodí.
- Odpovědi API, které vracejí celý řádek receptu, mají navíc pole `group_id` (web ani appka ho nečtou).

**Testy:** `scripts/test-model.ts` (bez serveru, v transakci s ROLLBACK: stav jako produkce, migrace 1× a 2×, počty, md5 receptů a CHECK beze změny,
víc vlastníků = chyba, prázdná DB = přeskočeno) a `scripts/test-model.sh` (přes API: nový recept člena má `group_id`, nečlena NULL, kopie, `uploads` u nahrané,
zástupné i kopírované fotky, smazání z Koše řádek uklidí). Obojí v `scripts/test-all.sh`. Testovací DB potřebuje předem `migrate-appka`.

**Kopie produkce [prod] (20. 12., `pg_dump -Fc | pg_restore -f -` na Hermesovi, rourou do lokální DB, pak smazáno):** před migrací 164 receptů, 2 účty.
Po 1. běhu: Rodina 1, členové 2 (vlastník receptů `owner`, admin `admin`), `group_id` u 164 z 164 receptů, `uploads` 172 řádků (100 zástupných, 17 969 630 B,
soubory nasimulované prázdnými soubory stejných jmen a velikostí jako na Hermesovi, fotky se nestahovaly), `app_migrations` = `skupina-rodina`.
2. běh nic nezměnil. md5 receptů bez `group_id` (včetně `visibility`, `updated_at`) a md5 účtů, variací, lístečků, oblíbených a rozhodnutí před a po stejné,
CHECK `recipes_visibility_check` stejný, všech 164 receptů dál `public`.

**Nasazení:** běžný `scripts/nasadit.sh` (záloha → merge → install → `migrate-appka` → build). Migrace musí proběhnout **před** startem nového buildu
(nový kód čte `recipes.group_id` při `select()`); `nasadit.sh` to tak dělá. Ve výpisu kroku 5 má být „Rodina: založena, členů 2, receptů se skupinou 164“
a „uploads: nově 172, soubor chybí 0“. Kontrola po nasazení (jen SELECT):
`SELECT (SELECT count(*) FROM recipes WHERE group_id IS NOT NULL), (SELECT count(*) FROM group_members), (SELECT count(*) FROM uploads);` → 164, 2, 172
(pokud mezitím nikdo nepřidal recept).

**Návrat D1** (D1 je aditivní, starý build nové tabulky ani sloupec nezná, takže návrat buildu stačí; tohle je jen pro úplné odstranění):
```sql
BEGIN;
ALTER TABLE recipes DROP CONSTRAINT IF EXISTS recipes_group_id_groups_id_fk;
DROP INDEX IF EXISTS idx_recipes_group_id;
ALTER TABLE recipes DROP COLUMN IF EXISTS group_id;
DROP TABLE IF EXISTS group_invites, group_members, uploads, app_migrations, groups;
COMMIT;
```
Ověřeno 20. 12. na kopii testovací DB: po návratu 11 původních tabulek, `migrate-appka` pak vše znovu založí a naplní. Další běh `migrate-appka` (nasazení kódu s D1) vše založí a naplní znovu.

### 2.7 D2: stav implementace (20. 12., hotovo v kódu, na produkci čeká na nasazení)
**Co je v kódu.**
- **Migrace** (`src/scripts/migrate-appka.ts`, `migrateD2`, volá ji `migrateAppka` po D1):
  1. CHECK `recipes_visibility_check` → `('private', 'group', 'public')`, jen když `'group'` ještě nezná (DROP + ADD v transakci migrace, při dalším běhu se nesahá).
  2. Převod `public` → `group` (recept má `group_id`) a `public` → `private` (nemá) **při každém běhu**: chytí i recepty, které uloží starý build mezi migrací
     a výměnou buildu v `nasadit.sh`. Po převodu je to 0 řádků.
  3. Jednorázový záznam `app_migrations` = `d2-viditelnost-skupina`. Od něj se **nespouští žádný krok Rodiny z D1** (jednorázový ani opakovaný doplněk
     `group_id`): členství má od D2 význam, migrace už nikoho nepřidá do Rodiny a nic do ní nepřesune.
  4. Převod a zámek čekají, dokud neproběhla D1 (stav `ceka-na-d1`, kromě CHECK se nic nemění ani nezapíše), i v prázdné DB bez účtů:
     čistá instalace pouští `migrate.ts` před `seed-admin.ts`, D1 a D2 pak proběhnou při dalším `migrate-appka`.
- **Oprávnění** (`src/lib/recipe-access.ts`): `computeRecipeAccess` dostává roli diváka ve skupině receptu, `AccessRecipe.group_id` je povinné.
  Vidí vlastník, editor, člen skupiny (`group`, uložené `public` se čte stejně, nikdy jako „všichni“; `group` bez `group_id` = jen vlastník), admin aplikace.
  Upravuje navíc owner/admin skupiny (tabulka 2.3). Nová pole `isGroupMember`, `groupRole`, `viaAdminOnly` (O3), `canCopy`, `canShare`.
  `visibleRecipeSql` / `visibleRecipeCondition` (seznamy, losování, swipe, historie) admina dál nezahrnují: cizí soukromé recepty vidí jen v detailu.
  Bez přihlášení se recept nevidí nikdy (jen přes `/s/<token>`).
- **Fotky** `/api/photos/[key]`: vždy přes `getRecipeAccess(...).canView || canRestore` (dřív se kontrolovaly jen soukromé).
- **Metadata stránky** `/recepty/[id]` (`generateMetadata`: název, popis, og:image) jen pro toho, kdo recept vidí; dřív je dostal každý přihlášený i u cizího soukromého receptu.
- **Spolučlenové:** `GET /api/users` vrací jen účty, se kterými sdílím skupinu (účet bez skupiny dostane prázdný seznam). `addEditor` přijme jen spolučlena toho,
  kdo přidává, jinak `404 user_not_found` (stejné jako neexistující účet). Vaření „domácnost“ (`householdDecisionSql`: lhůta, počty, „naposledy vařil“,
  `GET /api/history`) = moje záznamy + záznamy spolučlenů skupiny receptu, ke kterému záznam patří.
- **Zápis viditelnosti** (`src/lib/skupiny.ts`): `POST /api/recipes` s `public` (dnešní APK) nebo `group` → `group` ve výchozí skupině autora
  (Rodina, jinak nejstarší členství), autor bez skupiny → `private`. Bez pole → `private` (jako dřív). `group_id` = výchozí skupina autora i u soukromého
  (domovská). PATCH: `public` = `group`, stejná hodnota projde i editorovi, změnu smí vlastník a admin; `group` = dosavadní skupina receptu, když v ní autor je,
  jinak výchozí skupina **autora** (ne toho, kdo upravuje); autor bez skupiny → 400. PATCH bez `visibility` nic nemění.
- **Kopie a sdílení:** kopii smí člen skupiny (skupinový recept), vlastník a admin; editor soukromého ne. Sdílecí odkaz smí vlastník, admin a u skupinového
  receptu i člen. Fotka na `/s/<token>` a `/s/<token>/foto` u nesoukromého receptu s vlastní fotkou.
- **Smazání účtu** (`src/lib/ucet-smazani.ts`, volá `deleteUser` ve Správě): skupinové recepty zůstanou skupině s `user_id = NULL` (FK `SET NULL`),
  ostatní recepty účtu (i v Koši) se smažou natrvalo včetně souborů fotek a řádků `uploads`. Žádný převod na admina. Potvrzovací dialog ve Správě to říká.
- **UI:** formulář „Kdo recept uvidí: Jen já / <název skupiny autora>“ (autor bez skupiny: přepínač se neukazuje ani neposílá); detail „Soukromý“ / název skupiny;
  admin u cizího soukromého receptu štítek „Soukromé“ (O3); filtr v postranním panelu „Rodina“ (= nesoukromé); karta ukazuje autora u cizího nesoukromého receptu.
- `scripts/seed-obedy.ts` zapisuje `group` do skupiny vlastníka (bez skupiny `private`). `src/scripts/seed-admin.ts` (jen čerstvá DB) dál píše `public`,
  převede ho následná `migrate-appka`.

**Odchylky od plánu (rozhodnuté při implementaci):**
- `user.last_group_id` (kap. 9) se nepřidal: před D5 je každý účet nejvýš v jedné skupině, výchozí skupina = Rodina, jinak nejstarší členství. Doplnit v D5.
- Sdílecí odkaz smí i běžný člen skupiny (2.1 říká vlastník a admin skupiny). Zachovává dnešní chování („veřejný“ recept mohl sdílet každý, kdo ho viděl),
  test `test-share.sh` to tak čeká. Fotka na sdílené stránce zůstává jen u nesoukromého receptu (2.1 navrhuje i u soukromého).
- Převod `public` → `group` běží při každém nasazení (ne jen jednou), zámek v `app_migrations` hlídá D1 kroky Rodiny. Důvod: okno nasazení se starým buildem.
- O2 bez „snímku autora“ u receptu po smazání účtu (chybí sloupec) a bez předání vlastnictví skupiny: smazání vlastníka Rodiny (Lenky) by nechalo Rodinu
  bez `owner`. Obojí patří do D6, do té doby účet vlastníka skupiny ve Správě nemazat.
- Popisek filtru v postranním panelu je natvrdo „Rodina“ (D5 až se skupinami s jinými jmény).

**Testy (lokálně 20. 12., testovací DB `recepty_produkce_test`, `next dev` na 3026):** `scripts/test-skupiny-pristup.ts` (nový, v `test-all.sh`) 83 ok:
migrace D2 v transakci s ROLLBACK (stav jako produkce: vše `public`, starý CHECK → převod, počty, CHECK, md5 receptů bez `visibility` beze změny,
idempotence, zámek obou D1 kroků, čistá DB bez účtů, pozdní `public` ze starého buildu, návratové SQL vrací `id:visibility` Rodiny přesně) a přes API: cizí účet nevidí
recept, seznam, fotku, náhled, editory, historii, název ani ve stránce `/recepty/<id>` a `/upravit` (i `<head>`), nemůže kopírovat, sdílet, vařit; v `/api/users` není; editor jen spolučlen; člen čte, kopíruje, sdílí,
neupravuje; vaření bývalého člena se v domácnosti nepočítá; `public` z APK → `group`, cizí bez skupiny → `private`; přepínání tam a zpět; uložené `public`
vidí jen člen; admin vidí cizí soukromý recept a fotku, v seznamu ne, v detailu štítek „Soukromé“; smazání účtu podle O2.
Fixtury (`scripts/test-fixtures.ts`) zakládají skupinu sady a účet `cizi` mimo ni (`setup <sada> bez-skupiny` pro `test-model.sh`); `test-decisions.ts` má domácnost
jako skupinu; `test-model.ts` testuje jen D1 část migrace. Celý `scripts/test-all.sh` prošel (všech 22 položek), `tsc`, `eslint`, `npm run build` OK.

**Návratové SQL ověřené 20. 12. na kopii testovací DB** (`CREATE DATABASE … TEMPLATE recepty_produkce_test`, stav po D1: 106 receptů `public` se skupinou):
`migrate-appka` → 106 `group`, 2. běh nic, pak
```sql
BEGIN;
UPDATE recipes SET visibility = 'public'
  WHERE visibility = 'group' AND group_id = (SELECT id FROM groups WHERE legacy_family);
DELETE FROM app_migrations WHERE name = 'd2-viditelnost-skupina';
COMMIT;
```
→ md5 celé tabulky `recipes` (včetně `updated_at`), `app_migrations` a `group_members` stejné jako před D2; liší se jen CHECK (zůstává rozšířený, starému buildu nevadí).
Další `migrate-appka` převede znovu (106 → `group`). Kopie smazána. Recepty, které D2 převedla `public` → `private` (bez skupiny; na produkci podle kontroly před nasazením 0),
návrat nevrací. Úplné odstranění `'group'` z CHECK (jen když žádný recept `group` nemá):
`ALTER TABLE recipes DROP CONSTRAINT recipes_visibility_check; ALTER TABLE recipes ADD CONSTRAINT recipes_visibility_check CHECK (visibility IN ('private', 'public'));`
Po návratu buildu před D2 i bez SQL: starý kód bere `group` jako „ne veřejný“ (druhý člen recepty nevidí, fotky by ale pustil každému přihlášenému), proto SQL hned po návratu buildu.

**Nasazení** (provede hlavní session po Adamově „ano“: merge `produkce` → `master`, na Hermesovi `scripts/nasadit.sh`; záloha před migrací je v něm).
Před nasazením na Hermesovi jen čtení:
```sql
SELECT visibility, (group_id IS NOT NULL) AS ma_skupinu, count(*) FROM recipes GROUP BY 1, 2 ORDER BY 1, 2;
-- čekáno: public | t | 164 (nebo kolik receptů je), žádný řádek public | f (ten by po D2 viděl jen autor → nejdřív rozhodnout)
SELECT g.name, m.role, count(*) FROM group_members m JOIN groups g ON g.id = m.group_id GROUP BY 1, 2 ORDER BY 1, 2;
-- čekáno: Rodina | admin | 1, Rodina | owner | 1
SELECT count(*) FROM "user" u WHERE NOT EXISTS (SELECT 1 FROM group_members m WHERE m.user_id = u.id);
-- čekáno: 0 (účet mimo Rodinu by po D2 rodinné recepty neviděl)
```
Ve výpisu kroku 5 `nasadit.sh`: „D2: CHECK recipes_visibility_check rozšířen o 'group'.“ a „D2: viditelnost převedena: public → group 164, public → private 0.“
(čísla podle první kontroly). Po nasazení jen čtení:
```sql
SELECT visibility, count(*) FROM recipes GROUP BY 1;            -- group | 164 (= public | t z kontroly před), žádné public
SELECT name FROM app_migrations ORDER BY 1;                     -- d2-viditelnost-skupina, skupina-rodina
SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'recipes_visibility_check';  -- obsahuje 'group'
```
**Kontrola po nasazení (2 min, Adam a Lenka):** oba se přihlásí na webu i v appce a vidí všech 164 receptů včetně fotek; Lenka (vlastník) u receptu
v úpravách vidí „Kdo recept uvidí: Jen já / Rodina“ s vybranou Rodinou; nový recept z appky (dnešní APK posílá `public`) uvidí i druhý z nich;
Vařím u jednoho receptu se druhému ukáže v historii a lhůtě. Kdyby rodina recepty neviděla: návrat buildu + návratové SQL výše.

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
- Odesílatel `EMAIL_FROM` (výchozí `Receptář <no-reply@send.bmq.cz>`), `EMAIL_REPLY_TO` = `adam@bmq.cz` (O6).
- Bez `RESEND_API_KEY`: jen `console.info("[email] <šablona> pro <doména adresy>")`. Odkaz s tokenem do logu jen při `NODE_ENV !== "production"`.
- Adresy `@recepty.local` a `*.local` se přeskočí vždy.
- Šablony česky, text + jednoduché HTML bez obrázků a sledování:
  `overeni` („Potvrďte e-mail pro Receptář“), `resetHesla`, `zmenaEmailu` (ověření nové adresy), `uzMateUcet`, `pozvanka` (D5), `smazaniUctu` (D6).
  Každý e-mail: proč přišel, odkaz, platnost, „Pokud jste o nic nežádali, e-mail ignorujte.“
- Nové env (jen názvy): `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO`.
- **Rozhodnutí 20. 12.:** Resend až později. D4 zatím jen logování (chování „bez `RESEND_API_KEY`“ výše), účet, klíč a DNS z 3.4 počkají.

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

### 3.5 D4: stav implementace (20. 12., hotovo v kódu, na produkci čeká na nasazení)
**Co je v kódu.**
- **Odesílání** `src/lib/email.ts` (`posliEmail`): s `RESEND_API_KEY` Resend přes `fetch` (bez nové závislosti, timeout 10 s, `from` = `EMAIL_FROM`,
  výchozí `Receptář <no-reply@send.bmq.cz>`, `reply_to` = `EMAIL_REPLY_TO`, výchozí `adam@bmq.cz`). Bez klíče jen řádek do logu
  `[email] <šablona> (účet <id>, adresa na <doména>): neodesláno, chybí RESEND_API_KEY (jen log).` Odkaz s tokenem se připíše **jen mimo produkci**
  (dev, testy); v produkci v logu nikdy token ani celá adresa (kap. 8), jen id účtu a doména. Adresy v doméně `.local` (i subdomény) se nepošlou nikdy,
  ani s klíčem. Funkce nikdy nevyhodí výjimku (chyba Resendu = `HTTP <kód>` do logu, tělo odpovědi se neloguje). Klíč se čte při každém volání
  (doplnit do `.env` a restartovat službu). `emailyZapnute()` = klíč je, nebo nejde o produkci.
- **Šablony** `src/lib/email-sablony.ts`: `overeni`, `resetHesla` (platí 1 h), `zmenaEmailu` (24 h). Text + HTML (tabulky, inline styly, barvy Cihlová,
  bez obrázků a sledování, proměnné escapované), vykání, bez emoji, věta „Pokud jste o nic nežádali, e-mail ignorujte.“
- **Better Auth** (`src/lib/auth.ts`): `requireEmailVerification`, `minPasswordLength: 8`, `revokeSessionsOnPasswordReset`, `resetPasswordTokenExpiresIn` 1 h,
  `sendResetPassword`, `onPasswordReset` (vynuluje `must_change_password` a `password_reset_requested_at`, jinak by proxy po resetu poslala na `/set-password`),
  `emailVerification` (24 h, `autoSignInAfterVerification`, jedna `sendVerificationEmail` pro ověření i změnu: šablonu určí `updateTo` v tokenu),
  `user.changeEmail.enabled` **bez** `sendChangeEmailConfirmation` (2.5), `mustChangePassword` `defaultValue: false` (Správa ho dál nastavuje výslovně).
  Registrace dál `disableSignUp: true` (D7).
- **Zapomenuté heslo** (`src/lib/zapomenute-heslo.ts`, `POST /api/zapomenute-heslo`): tělo `{ identifikator }`, staré `{ username }` dál platí.
  Jméno nebo e-mail → účet se skutečným ověřeným e-mailem a `emailyZapnute()` dostane odkaz (`requestPasswordReset`, `redirectTo: "/reset-hesla"`),
  ostatní (účty `@recepty.local`, nebo produkce bez klíče) žádost správci jako dřív, neexistující nic. Odpověď je vždy stejná:
  „Žádost jsme přijali. Pokud máte u účtu e-mail, poslali jsme vám na něj odkaz na nové heslo. Jinak vám správce nastaví dočasné heslo, …“
  Limit 10 / 15 min / IP beze změny, navíc nejvýš 3 odkazy e-mailem / h na účet (tiše, stejná odpověď).
- **Stránky** (bez přihlášení přesnou shodou v `src/proxy.ts`, s `Referrer-Policy: no-referrer` a `no-store`, protože token je v adrese):
  `/reset-hesla?token=…` (nové heslo 2×, min. 8 znaků; bez tokenu nebo s `?error=` hláška a odkaz na nový), `/overeno` (`?co=email` po změně e-mailu,
  chyby `TOKEN_EXPIRED`, `INVALID_TOKEN`, `USER_NOT_FOUND`, `INVALID_USER` česky). `/zapomenute-heslo`: pole „Uživatelské jméno nebo e-mail“.
  `/ucet` (přihlášení): jméno, e-mail (adresa `@recepty.local` se neukazuje, účet je „bez e-mailu“; formulář „Doplnit / Změnit e-mail“ → odkaz na novou adresu,
  v produkci bez klíče místo formuláře věta „Posílání e-mailů zatím není zapnuté“), změna hesla (současné + nové 2×, ostatní zařízení zůstanou přihlášená),
  „Odhlásit se“. Přihlášení na webu: pole „Uživatelské jméno nebo e-mail“, s `@` → `/sign-in/email` (2.5).
- **Lišta:** odkaz „Účet“. Na mobilu (< 640 px) je „Odhlásit“ jen na stránce Můj účet (jinak by se lišta správce s „Přidat“ nevešla na 320 a 390 px),
  popisek „Náhodný recept“ je do 1024 px zkrácený na „Náhodný“, mezery mezi akcemi od 768 px. Ověřeno: nic nepřetéká na 320, 379, 390, 639, 640, 700, 768, 1024 px.
- **Hesla:** minimum 8 znaků i ve Správě (`createUser`, `resetUserPassword`), v `/set-password` a v jejich formulářích. Stávající kratší hesla dál fungují
  (přihlášení délku nekontroluje, ověřeno v `node_modules/better-auth`: `assertPasswordNotTooShort` jen u registrace, resetu, změny a nastavení hesla).
- **Migrace žádná.** `must_change_password` má v DB výchozí `false` už dnes, tabulka `verification` existuje (kap. 1). `migrate-appka.ts` beze změny.

**Odchylky od plánu (rozhodnuté při implementaci):**
- Limit „3 / h na identifikátor“ z 3.3 je **na účet a jen pro odkazy e-mailem**, tiše. Žádosti správci dál hlídá 10min prodleva v DB a limit IP
  (původní `test-zapomenute-heslo.sh` posílá na jedno jméno 4 žádosti a čeká přepsání času).
- Turnstile v `/api/zapomenute-heslo` až s D7 (bez klíče nejde ověřit).
- Text odpovědi na zapomenuté heslo je nový (jedna věta pro obě cesty); v `test-zapomenute-heslo.sh` se změnil jen očekávaný text.
- Přihlášení e-mailem na webu je hotové už v D4 (2.5 neurčuje dávku); appka v D8.
- `uzMateUcet`, `sendOnSignUp`, `onExistingUserSignUp` až s registrací v D7. Denní limit `change-email` na účet (5.2) až v D7, do té doby jen výchozí limit Better Auth.
- Produkce bez klíče: e-mail nejde doplnit a zapomenuté heslo jde vždy správci (odkaz by nikam nedošel). Kdo si e-mail doplní v dev/testu, nic se neodešle.
- Profil zatím bez změny jména pro zobrazení.

**Testy (lokálně 20. 12., testovací DB `recepty_produkce_test`, `next dev` na 3026):** `scripts/test-email.ts` (nový, v `test-all.sh`) 125 ok:
log bez klíče (dev s odkazem, produkce bez tokenu a bez adresy), `@recepty.local` a `*.local` se nepošlou ani s klíčem, tvar požadavku na Resend
s podvrženým `fetch` (URL, Bearer, `to`, `from`, `reply_to`, timeout), chyba 500 i síťová chyba nic neshodí, šablony (bez emoji, escapování, platnost);
přes HTTP: stejná odpověď pro jméno, e-mail, `@recepty.local`, neexistující jméno i adresu, odkaz jen účtu se skutečným e-mailem, limit 3 odkazy / h,
reset tokenem (přesměrování na `/reset-hesla?token=`, 7 znaků odmítnuto, token jen jednou, relace zrušené, `must_change_password` a žádost vynulované),
přihlášení jménem i e-mailem, staré 6znakové heslo dál funguje, registrace 400; `/ucet`, `/reset-hesla`, `/overeno` (hlavičky), změna hesla v profilu;
změna e-mailu ověřeného účtu: jediný e-mail jde na novou adresu, e-mail se změní až po kliknutí a zůstane ověřený, odkaz podruhé neplatí,
doplnění e-mailu účtu `@recepty.local`, obsazená adresa nic nepošle ani neprozradí. Celý `scripts/test-all.sh`, `tsc`, `eslint`, `npm run build` OK.
Resend sám **neověřený** (bez klíče a účtu se nic neodeslalo; pole `reply_to` podle dokumentace Resendu [neověřeno]).

**Nasazení** (provede hlavní session po Adamově „ano“: merge `produkce` → `master`, na Hermesovi `scripts/nasadit.sh`). Nové proměnné nejsou potřeba.
Před nasazením na Hermesovi jen čtení:
```sql
SELECT count(*) FROM "user" WHERE NOT email_verified;            -- čekáno 0 (requireEmailVerification by takový účet nepustil ani jménem)
SELECT count(*) FROM "user" WHERE email NOT LIKE '%@recepty.local'; -- čekáno 0 (jen pro přehled: nikdo zatím nemá skutečný e-mail)
```
Krok 5 `nasadit.sh` (migrace) nevypíše nic nového. Po nasazení:
```sh
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3010/reset-hesla   # 200
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3010/overeno       # 200
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3010/ucet          # 307 (na /login)
journalctl -u recepty --since -10min | grep -c '\[email\]'                    # 0 (nikdo nic nežádal)
```
**Kontrola po nasazení (2 min, Adam a Lenka):** oba se přihlásí jménem na webu i v appce; v liště je „Účet“, stránka Můj účet ukazuje jméno,
„Zatím nemáte e-mail“ a „Posílání e-mailů zatím není zapnuté“; změna hesla (nové aspoň 8 znaků) projde a appka zůstane přihlášená;
„Zapomněla jste heslo?“ s vymyšleným jménem vrátí „Žádost jsme přijali…“. Žádost se skutečným jménem by ve Správě založila žádost o heslo, tu pak správce zruší resetem.

**Návrat:** jen build (návrat v `nasadit.sh`), DB D4 nemění. Řádky v `verification` (nepoužité tokeny) starému buildu nevadí. Hesla změněná po D4 platí dál.

**Až bude Resend (krok pro Adama):** účet Resend, doména `send.bmq.cz` a DNS podle 3.4, API klíč do `.env` na Hermesovi (`RESEND_API_KEY=…`,
volitelně `EMAIL_FROM`, `EMAIL_REPLY_TO`), restart služby `recepty`. Ověření: v Mém účtu doplnit vlastní e-mail, přijde „Potvrďte nový e-mail“
(zkontrolovat i složku spam), po kliknutí `/overeno`, pak „Zapomněla jste heslo?“ s e-mailem → odkaz → `/reset-hesla`. V logu `[email] … odesláno.`
Bez téhle zkoušky je odesílání **neověřené**.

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

### 4.1 D5: stav implementace (20. 12., hotovo v kódu, na produkci čeká na nasazení)
**Co je v kódu.**
- **Logika** `src/lib/skupiny.ts` (role, chyby `SkupinaChyba` → `{ error, code }`), **API** přesně podle tabulky výše + `GET /api/skupiny/[id]`
  (název, moje role, členové) a `GET /api/skupiny/[id]/pozvanky` (aktivní pozvánky, jen owner/admin, bez odkazu). Nečlen dostane u všeho 404 jako u neexistující skupiny.
- **Pozvánka:** token 32 B base64url jen v odkazu, v DB `sha256`; 7 dní; `max_uses` 1–20 (s e-mailem vždy 1). Odkaz se vrací jen při vytvoření
  (pak jde jen zrušit a vytvořit nový). Roli `admin` smí dát jen owner. E-mailem přes `posliEmail` + šablona `pozvanka`; bez `RESEND_API_KEY` jen log,
  proto UI vždy ukáže odkaz ke zkopírování. **V produkci bez klíče se e-mailová pozvánka vůbec nevytvoří** (400 `emaily_vypnute`, pole v UI skryté):
  nikdo nemá ověřený skutečný e-mail, nešla by přijmout.
- **Přijetí** (`POST /api/pozvanky/[token]/prijmout`, jen POST; stránka GET nic nemění kvůli náhledům odkazů): pozvánka `FOR UPDATE`,
  pořadí: existuje (404) → nezrušená / neprošlá (410 `zrusena`, `vyprsela`) → už člen = 200 `uzClenem` bez spotřebování → nevyčerpaná (410 `vycerpana`)
  → e-mail sedí na ověřený e-mail účtu (403 `jiny_email`, adresu neprozradí) → účet má `email_verified` (stávající účty ano).
- **Odchod / odebrání** (jedna funkce, transakce, skupina zamčená): recepty toho člena ve skupině **i v Koši** → `private` a `group_id = NULL`;
  `last_group_id` vynulovat; zrušit `recipe_editors` mezi ním a lidmi, se kterými už nesdílí žádnou skupinu (oběma směry). Oblíbené a vaření zůstávají.
  Owner neodejde, dokud jsou ve skupině další (409 `owner`); sám = smazání skupiny. Owner odebere kohokoli, admin kohokoli kromě ownera.
- **Předání vlastnictví:** `PATCH …/clenove/[userId] { role: "owner" }` jen owner: starý owner → admin, nový owner (dva příkazy kvůli `group_members_one_owner`).
- **Smazání skupiny** (owner): recepty skupiny (i v Koši) → `private` u autorů, recepty bez autora (O2) dostane jako soukromé **ten, kdo maže**,
  členové a pozvánky kaskádou, editoři uklizeni. **Rodinu (`legacy_family`) smazat nejde** (409 `rodina`), ani odchodem posledního člena.
- **Smazání účtu** (`ucet-smazani.ts`, kap. 6.1 krok 1 už teď): vlastněné skupiny předá nejstaršímu správci, jinak nejstaršímu členovi; skupinu, kde je sám,
  smaže (její recepty jsou pak soukromé a smažou se s účtem). Riziko z 2.7 „smazání Lenky nechá Rodinu bez ownera“ tím odpadá.
- **Výchozí skupina** (`defaultGroupIdFor`): `user.last_group_id` (když v ní účet pořád je) → Rodina → nejstarší členství. `last_group_id` se zapíše
  při uložení skupinového receptu s výslovnou skupinou (POST, PATCH vlastníkem). `POST /api/recipes` a PATCH berou `group_id` (musí to být skupina
  **autora**, jinak 400); přesun do jiné skupiny je změna viditelnosti (jen vlastník a admin aplikace). `public` ze staré APK → výchozí skupina.
- **Formulář receptu:** jedna skupina = beze změny „Jen já / Rodina“ (group_id se neposílá); víc skupin = svislý výběr „Jen já / Skupina X / Skupina Y“
  (výchozí vybraná = poslední použitá). Výchozí viditelnost nového receptu na webu zůstává „Jen já“ jako dosud.
- **Stránky:** `/skupiny` (moje skupiny, Nová skupina), `/skupiny/[id]` (členové s Upravit: správce / předat / odebrat; Pozvat; Platné pozvánky se Zrušit;
  Přejmenovat; Odejít / Smazat), `/pozvanka/[token]` (výjimka v `src/proxy.ts` jen pro tvar `/pozvanka/<token>`, `no-referrer`, `no-store`, `noindex`):
  nepřihlášený „Přihlásit se a přijmout“ (+ věta, že účet zakládá správce, registrace do D7 vypnutá), přihlášený „Přidat se ke skupině X“, už člen,
  `must_change_password` → nejdřív heslo, neplatná pozvánka bez názvu skupiny. `/login?navrat=/pozvanka/<token>` vrací po přihlášení zpět
  (jiný cíl se ignoruje, `src/lib/navrat.ts`). Můj účet: karta „Skupiny“ s odkazem. Filtr v postranním panelu nese název jediné skupiny, při víc skupinách „Skupiny“.
- **Limity** `src/lib/limit.ts` (paměť procesu): pozvánky 20 / den / účet, s e-mailem 10 / den; přijetí 10 pokusů / h / účet (i neúspěšných);
  zakládání: nejvýš 10 **vlastněných** skupin (členství neomezená).
- **Migrace** (`migrateD5`): jen `ALTER TABLE "user" ADD COLUMN IF NOT EXISTS last_group_id integer` (bez FK, NULL = výchozí pravidlo). Data se nemění.

**Odchylky od plánu (rozhodnuté při implementaci):**
- Rodinu nejde smazat (plán to neřeší; jeden klik by zesoukromil 164 receptů). Přejmenovat ji jde.
- Admin skupiny nesmí pozvat správce (jen owner) a nemění role; plán říká jen „owner, admin“ u pozvánek.
- „Admin skupiny smí recept jen odebrat ze skupiny“ (2.3) není v UI ani API; admin skupiny recepty skupiny dál upravuje jako v D2.
- Recepty bez autora při smazání skupiny dostane mazající owner (jinak by je neviděl nikdo). Editorská práva se při odchodu ruší.
- Nový účet založený adminem má `must_change_password`: po nastavení hesla se na pozvánku nevrací, odkaz musí otevřít znovu (stránka to říká).
- Turnstile na přijetí není (plán ho tam nechce), Origin kontrola vlastních API až v D7 (5.4).

**Testy (lokálně 20. 12., `recepty_produkce_test`, `next dev` na 3026):** `scripts/test-skupiny.ts` (nový, v `test-all.sh`) 159 ok:
migrace D5 v transakci s ROLLBACK ve stavu jako produkce (Rodina: vlastník receptů owner, admin aplikace admin, 164 receptů `group`): 2 běhy, md5 receptů,
členů, skupin a `app_migrations` beze změny, oba vidí 164 přes `visibleRecipeSql`, cizí 0, bývalého člena migrace do Rodiny nevrátí;
Rodina v testovací DB nejde smazat ani opustit; přes API se stavem jako produkce v obyčejné skupině (fixtura, ne kopie produkce): vytvoření, limit 10,
pozvánka (sha256 v DB, náhled stránky nic nespotřebuje, už člen, vyčerpaná, max 2, prošlá, zrušená, neplatná), e-mailová (jiný e-mail 403, správný přijme,
šablona escapuje), role a oprávnění member/admin/owner, recepty ve víc skupinách (`group_id`, cizí 400, `last_group_id`, APK `public`, PATCH přesun, formulář
přepínač vs. výběr), odchod (recepty i v Koši → private, editor zrušen, nevidí), odebrání správcem, předání vlastnictví, cizí účet 404 na všech 10 cestách
+ cizí pozvánka přes vlastní skupinu, poslední člen, smazání (recept bez autora), limity 20/10/10, stránky a návrat z přihlášení (open redirect ne),
smazání účtu předá skupinu; na konci Lenka i Adam vidí 164. Celý `scripts/test-all.sh` prošel (včetně `test-skupiny-pristup`, `test-email`), `tsc`, `eslint`,
`npm run build` OK. Snímky 390 px v poznámkách session (`recepty-app/d5/`), na 320 a 390 px nic nepřetéká (scrollWidth = šířka).

**Nasazení** (provede hlavní session po Adamově „ano“: merge `produkce` → `master`, na Hermesovi `scripts/nasadit.sh`). Nové proměnné nejsou.
Před nasazením jen čtení:
```sql
SELECT g.name, g.legacy_family, m.role, count(*) FROM group_members m JOIN groups g ON g.id = m.group_id GROUP BY 1, 2, 3 ORDER BY 1, 3;
-- čekáno: Rodina | t | admin | 1 a Rodina | t | owner | 1 (jiné skupiny zatím nejsou)
SELECT visibility, count(*) FROM recipes WHERE deleted_at IS NULL GROUP BY 1;   -- group | 164 (nebo kolik receptů je), private jen nové soukromé
```
Krok 5 `nasadit.sh` vypíše navíc „D5: sloupec "user".last_group_id přidán.“ (jen poprvé). Po nasazení jen čtení:
```sql
SELECT count(*) FROM information_schema.columns WHERE table_name = 'user' AND column_name = 'last_group_id';  -- 1
SELECT count(*) FROM "user" WHERE last_group_id IS NOT NULL;                                                  -- 0
SELECT count(*) FROM groups;  SELECT count(*) FROM group_members;  SELECT count(*) FROM group_invites;        -- 1, 2, 0
SELECT count(*) FROM recipes WHERE group_id = (SELECT id FROM groups WHERE legacy_family) AND visibility = 'group';  -- 164 (stejně jako před)
```
```sh
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3010/pozvanka/xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx   # 200 (stránka „Pozvánka neplatí“)
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3010/api/skupiny                                         # 401
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3010/skupiny                                             # 307 (na /login)
```
**Kontrola po nasazení (2 min, Adam a Lenka):** oba vidí všech 164 receptů na webu i v appce; Můj účet → karta „Skupiny: Jste ve skupině Rodina“ →
Moje skupiny → Rodina se 2 členy (Lenka Vlastník, Adam Správce skupiny); u nového receptu je dál „Jen já / Rodina“; v postranním panelu filtr „Rodina“.
Volitelně Adam: Nová skupina „Zkouška“ → Vytvořit odkaz → odkaz otevřít v anonymním okně (ukáže „Přihlásit se a přijmout“) → skupinu Smazat.

**Návrat:** jen build (návrat v `nasadit.sh`). Sloupec `last_group_id` starému buildu nevadí (Drizzle ho nevybírá, Better Auth ho nezná).
Skupiny a členství vytvořené po D5 starý build (D2–D4) respektuje (viditelnost přes `group_members`), jen je neumí spravovat. Úplné odstranění sloupce
(jen když je build před D5): `ALTER TABLE "user" DROP COLUMN IF EXISTS last_group_id;`. Skupiny vytvořené uživateli se nemažou (byla by to ztráta dat).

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

### 5.5 Doména (O1 rozhodnuto 20. 12.: zůstává `recepty.bmq.cz`)
- **Zůstává `recepty.bmq.cz`.** Nic se nemění: `BETTER_AUTH_URL`, cookies, appka (adresa je v ní natvrdo), tunel, sdílené odkazy `/s/…`.
- Pro případ pozdější změny: kdyby appka šla na apex `bmq.cz` [prod: dnes tam běží jiný web]:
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
  2. Recepty: `private` → smazat natrvalo včetně fotek (`purge` z `src/lib/trash.ts`). `group` → podle rozhodnutí O2: **zůstanou skupině**
     s `user_id = NULL` a `copied_from_owner`-style snímkem autora, spravují je admin/owner skupiny.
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
- **Osnova /podminky k obsahu uživatelů (Adam 20. 12., texty schválí Adam):**
  1. Uživatel prohlašuje, že k nahranému obsahu (fotky, texty) má práva, a odpovídá za něj.
  2. Provozovatel obsah předem nekontroluje a za obsah uživatelů neodpovídá.
  3. Po nahlášení provozovatel protiprávní obsah bez zbytečného odkladu odstraní (postup nahlášení v D9).
  4. Uživatel uděluje provozovateli licenci obsah zobrazovat (v rozsahu služby: skupina, odkaz, katalog po zveřejnění).
- **Poznámka k odpovědnosti:** výluka odpovědnosti za obsah uživatelů platí jen do doby, než se provozovatel o protiprávním obsahu dozví
  (DSA čl. 6). Po nahlášení musí jednat (skrýt nebo odstranit). Proto nahlašování (D9) a jeho fronta ve Správě.
- **Nahrání fotky:** u výběru fotky krátká věta „Nahráním potvrzujete, že k fotce máte práva.“ (případně zaškrtávátko). Patří k D6, v appce k D8.

### 6.4 Zpracovatelé
| kdo | co | poznámka |
|---|---|---|
| Resend | e-mailová adresa, text e-mailu | až s odesíláním e-mailů (D4 zatím jen log); USA; DPA a SCC podle Resendu [neověřeno] |
| Cloudflare | veškerý provoz (tunel, DNS, Turnstile) | DPA součástí podmínek [neověřeno] |
| Hermes (vlastní server Adama) | DB, fotky, zálohy | není třetí strana |


### 6.5 D6: stav implementace (20. 12., hotovo v kódu, na produkci čeká na nasazení)
**Co je v kódu.**
- **Migrace** (`migrateD6`): jen `ALTER TABLE recipes ADD COLUMN IF NOT EXISTS author_name text` a `ALTER TABLE "user" ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz`.
  Data se nemění. `terms_accepted_at` zatím nic nezapisuje (zaškrtávátko u registrace je D7).
- **Smazání vlastního účtu** (`src/lib/ucet-smazani.ts`, `GET`/`POST /api/ucet/smazat`): vždy jen přihlášený účet (id se nebere z požadavku), potvrzení heslem
  (ověření přes `auth.$context.password.verify` proti `account.password`, funguje s cookie i bearer), limit 5 pokusů / 15 min / účet.
  Jedna transakce: zamknout účet → **vlastník skupiny, ve které jsou další lidé, účet nesmaže** (409 `vlastnik_skupiny`, nic se nezmění; nejdřív
  „Předat vlastnictví skupiny“) → posledního admina aplikace nesmaže (409 `posledni_admin`) → skupina, kde je sám, se smaže (D5) → skupinové recepty
  zůstanou skupině s `user_id = NULL` a **`author_name` = jméno autora** (O2) → ostatní recepty (soukromé, **cokoli v Koši včetně skupinových**, ze smazané skupiny) natrvalo pryč →
  nepoužité tokeny resetu → účet (kaskády: relace = odhlášení všude, web i appka; oblíbené, vaření, členství, editoři). Po COMMIT soubory fotek a řádky
  `uploads` smazaných receptů, variací a nahraných fotek účtu, na které už nic neodkazuje. Odpověď maže cookie relace.
  `GET` = náhled pro dialog: co brání, a jinak přesné počty ze stejného kódu v transakci s ROLLBACK.
  Better Auth `user.deleteUser` (`/api/auth/delete-user`) zůstává **vypnutý** (404): mazal by bez pravidel O2.
- **Správa** (`deleteUser` v `src/app/actions/users.ts`) volá stejnou funkci bez `vlastni`: skupiny dál předává automaticky (D5).
- **Jméno autora po smazání:** `author_name` jako záloha u `owner_name` (přehled, `GET /api/recipes`, Koš), v detailu („Autorka: …“) a u kopií („Podle receptu … od …“).
- **Export** (`GET /api/ucet/export`, `src/lib/ucet-export.ts`): ZIP `receptar-moje-data-RRRR-MM-DD.zip` s `data.json` (účet bez hesla, přihlášená zařízení bez tokenů
  (IP, prohlížeč, časy), moje recepty i v Koši s verzemi a lístečky, moje verze u cizích receptů, oblíbené, vaření, skupiny s rolí, recepty, kde jsem editor,
  moje sdílené odkazy bez tokenu, nahrané fotky) a `fotky/<klíč>` (bez zástupných). U cizích receptů jen id a název, název jen když recept dnes vidím;
  žádná jména ani e-maily jiných lidí (ani autor originálu u kopie). Vymyšlený `@recepty.local` e-mail se neexportuje. Limit 1× / 10 min / účet (429).
  ZIP bez nové závislosti (`src/lib/zip.ts`: metoda stored, CRC32 tabulkou, proudově po souborech; `fflate` z 6.2 se nepřidal, `node_modules` se neměnil).
- **Stránky** `/soukromi` a `/podminky` (`src/components/PravniStranka.tsx`), výjimka v `src/proxy.ts` (přesná shoda cest), odkazy (`PravniOdkazy`)
  na přihlášení, v Mém účtu a v patičce přehledu receptů. **Můj účet:** karty „Vaše data“ (Stáhnout moje data) a „Smazat účet“ (dvoukrokový dialog
  s důsledky podle O2 a počty, heslo, „Smazat účet natrvalo“ / „Nechat účet“); po smazání `/login?smazano=1` s hláškou.
- **Věta o právech k fotce** „Nahráním potvrzujete, že k fotce máte práva.“ u fotky receptu i variace (web). Appka v D8.

**Odchylky od plánu:**
- 6.1 chtěl Better Auth `deleteUser` + `beforeDelete` + odkaz e-mailem. Místo toho vlastní endpoint s heslem: celé smazání je jedna transakce (Better Auth
  by účet mazal mimo ni) a e-maily zatím neodcházejí. Až bude Resend, lze přidat potvrzení e-mailem.
- Vlastník skupiny s dalšími členy si účet sám nesmaže (zadání D6); plán 6.1 krok 1 (automatické předání) platí jen pro smazání ve Správě.
- Posledního admina aplikace nejde smazat ani sám (Správa to hlídala už dřív).
- Export bez `fflate` (vlastní ZIP, viz výše). Test se jmenuje `scripts/test-gdpr.ts` (plán: `test-smazani-uctu.ts`) a pokrývá i export a stránky.
- `terms_accepted_at` jen sloupec; zaškrtávátko a zápis v D7 (registrace). Turnstile a souhlas při registraci doplněné v D7 (čeká na schválení textu Adamem).
- Retence journald (kap. 8) **ještě není nastavená** (Adam 20. 12.: zatím vynechat), proto `/soukromi` neslibuje 30 dní, jen „po dobu potřebnou k řešení
  poruch a zabezpečení, automaticky přepisované“ (výchozí rotace journald podle velikosti). Po nastavení MaxRetentionSec lze vrátit konkrétní lhůtu.
  „Ze záloh zhruba do 6 měsíců“ platí jen s nainstalovanými timery D3 (jsou); dumpy z `nasadit.sh` maže úklid po nasazení (starší 30 dní, vždy 10 nejnovějších), takže jednotlivý dump může zůstat i déle a staré `db-*.sql.gz` se mažou jen ručně (kap. 7).
- Skupinový recept, který autor už dal do Koše, se se smazáním účtu smaže (Koš vidí jen autor a admin; bez autora by ho neviděl nikdo).

**Testy (lokálně 20. 12., `recepty_produkce_test`, `next dev` na 3026):** `scripts/test-gdpr.ts` (nový, v `test-all.sh`) 84 ok: migrace D6 v transakci
s ROLLBACK (bez sloupců → přidá, 2. běh nic, md5 receptů a účtů stejné); export (ZIP ověřený nezávisle `python3 zipfile.testzip`, moje recepty vč. Koše,
lísteček, oblíbené, vaření, skupiny, fotky; cizí soukromý recept, postup cizího receptu, jméno a id cizího účtu, hash hesla a tokeny relací v archivu nejsou;
`?userId=` cizího účtu se ignoruje; 2. export 429; bez přihlášení 401); smazání (vlastník skupiny 409 a nic se nezmění, cizí heslo a `userId` v těle 403,
`/api/auth/delete-user` 404, náhled = skutečnost 4/1/1 a nic nezmění (md5 receptů a členství), skupinový recept v Koši se smaže, špatné heslo 403, po smazání: účet a relace pryč, bearer 401, cookie → `/login`, přihlášení 401,
cookie smazaná, soukromé recepty, Koš a skupina „sama“ pryč i se soubory a `uploads`, skupinový recept zůstal s `author_name`, Bára ho vidí se jménem
v seznamu i detailu, poslední admin); stránky bez přihlášení 200, odkazy na přihlášení a v Mém účtu, věta u fotky. Celý `scripts/test-all.sh` prošel
(všech 25 položek), `tsc`, `eslint` (0 chyb), `npm run build` OK. Snímky 390 px v poznámkách session (`recepty-app/d6/`), na 320 i 390 px nic nepřetéká.

**Nasazení** (provede hlavní session po Adamově „ano“ k textům: merge `produkce` → `master`, na Hermesovi `scripts/nasadit.sh`). Nové proměnné nejsou.
Před nasazením na Hermesovi (jednorázově, **jen s Adamovým OK, platí pro všechny služby na Hermesovi**): retence logů podle textu zásad
`sudo mkdir -p /etc/systemd/journald.conf.d && printf '[Journal]\nMaxRetentionSec=30day\n' | sudo tee /etc/systemd/journald.conf.d/retence.conf && sudo systemctl restart systemd-journald`.
Krok 5 `nasadit.sh` vypíše navíc „D6: sloupec recipes.author_name přidán.“ a „D6: sloupec "user".terms_accepted_at přidán.“ (jen poprvé). Po nasazení jen čtení:
```sql
SELECT table_name, column_name FROM information_schema.columns WHERE column_name IN ('author_name', 'terms_accepted_at');  -- 2 řádky
SELECT count(*) FROM recipes WHERE author_name IS NOT NULL;                                                                -- 0
SELECT count(*) FROM "user";  SELECT visibility, count(*) FROM recipes WHERE deleted_at IS NULL GROUP BY 1;               -- stejné jako před
```
```sh
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3010/soukromi          # 200
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3010/podminky          # 200
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3010/api/ucet/export   # 401
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3010/api/ucet/smazat   # 401
curl -s -o /dev/null -w '%{http_code}\n' -X POST http://127.0.0.1:3010/api/auth/delete-user  # 404 (nebo 401), nikdy 200
```
**Kontrola po nasazení (2 min, Adam):** na webu odhlášený otevře `/soukromi` a `/podminky` (bez přihlášení); přihlášení má dole oba odkazy; Můj účet →
Stáhnout moje data → ZIP se otevře a `data.json` má jeho recepty; Smazat účet → **jen otevřít dialog** (u Lenky se ukáže „Nejdřív předejte vlastnictví
skupiny Rodina“, u Adama počty) a dát Nechat účet. Nic nemazat. Nový recept: pod fotkou věta o právech k fotce.

**Návrat:** jen build (návrat v `nasadit.sh`). Sloupce `author_name` a `terms_accepted_at` starému buildu nevadí (Drizzle je nevybírá). Úplné odstranění
(jen když je build před D6): `ALTER TABLE recipes DROP COLUMN IF EXISTS author_name; ALTER TABLE "user" DROP COLUMN IF EXISTS terms_accepted_at;`
(po smazání účtu by se ztratilo jméno autora u skupinových receptů).

---

## 7. Zálohy (D3, implementováno, na Hermesovi čeká na instalaci)

**Rozhodnutí O5 (20. 12.):** zálohy jen lokálně na Hermesovi. Žádná kopie na `media:` ani do cloudu (původní návrh: kopie na `media:`
jako Lotes `/usr/local/sbin/lotes-backup` → `media:/mnt/omv/media/_backups/<projekt>`, šifrovaně rclone + gpg do R2/B2; kód se nepsal,
při změně rozhodnutí doplnit). Riziko: záloha leží na stejném disku jako aplikace, výpadek disku Hermese = ztráta dat i záloh (kap. 12).

Soubory v repozitáři `deploy/hermes/` (instalace `deploy/hermes/INSTALACE.md`, provede hlavní session):
- `recepty-zaloha.sh` → `/usr/local/sbin/recepty-zaloha`, `recepty-zaloha.{service,timer}` (04:30, `Persistent=true`,
  `OnFailure=recepty-upozorneni@%n.service`). Nahrazuje cron root `30 4 * * * /usr/local/sbin/recepty-backup.sh` (řádek se zakomentuje, skript zůstane).
  1. **DB:** `pg_dump -Fc` do `.part`, kontrola `pg_restore --list` (počet `TABLE DATA` ≥ `MIN_TABULEK`, výchozí 10 jako v `nasadit.sh`; po D1 zvýšit),
     pak `db/denni/recepty-RRRR-MM-DD.dump` + `.pocty` (počet receptů a účtů v okamžiku zálohy pro test obnovy).
  2. **Fotky:** `rsync -a --delete --link-dest=<předchozí den>` do `fotky/denni/RRRR-MM-DD/`, kontrola počtu souborů, bez `|| true`.
  3. **Rotace:** 7 denních, 4 týdenní (první záloha v ISO týdnu), 6 měsíčních (první v měsíci); týdenní a měsíční jsou hardlinky.
     Řadí se podle data v názvu, ne podle mtime. Maže jen vlastní položky (`recepty-RRRR-MM-DD.*`, složky `RRRR-MM-DD`).
  4. **Dumpy z `nasadit.sh`** (`recepty-zalohy/recepty-*-pred-*.dump`) starší než 30 dní se mažou, nejnovější zůstane vždy. Jiné soubory tam (`.mjs`, `.sql`, tar) se nemažou.
  5. Zámek `flock` (`/run/lock/recepty-zaloha.lock`, sdílí ho test obnovy), log do journald (`SyslogIdentifier=recepty-zaloha`, chyby s prioritou err),
     jakákoli chyba = nenulový exit → `OnFailure` → upozornění.
  6. Odhad místa: DB ~85 kB × 17, fotky 18 MB + přírůstky → desítky MB. Staré `db-*.sql.gz` a `uploads-*.tar.gz` (dnes 107 MB) skript nemaže, smazat ručně
     po týdnu běhu nového (s Adamovým OK).
- **Test obnovy** `recepty-test-obnovy.sh` + `recepty-test-obnovy.timer` (neděle 05:15): nejnovější dump do `recepty_test_obnovy` (jméno natvrdo,
  odmítne běh, pokud by se rovnalo živé DB), `pg_restore --exit-on-error`, počty receptů a účtů přesně proti `.pocty` a s tolerancí 5 proti živé DB,
  5 náhodných `photo_key` musí být v kopii fotek, `dropdb` vždy (trap). Záloha starší než 2 dny = chyba. Na živé DB jen `SELECT count(*)`.
- **Lokálně ověřeno 20. 12.** (kontejner `recepty-editori-db`, kopie DB `recepty_produkce_test`, cíl ve scratch): záloha, opakovaný běh, rotace
  s podvrženými starými zálohami (i s obráceným mtime), povýšení týdenní/měsíční, úklid dumpů z nasazení, chyby (málo tabulek, špatná DB, chybí
  uploads, nečitelná fotka, držený zámek → exit 1 a žádné `.part`), test obnovy (OK i 4 chybové případy). Na Hermesovi **neověřeno** (čeká na instalaci).
- Ruční obnova celé appky ze zálohy: postup na konci `INSTALACE.md` (jen s Adamovým souhlasem).

---

## 8. Monitoring a logy (D3, implementováno, na Hermesovi čeká na instalaci)
- **Health:** `GET`/`HEAD /api/health` (`src/app/api/health/route.ts`, logika `src/lib/health.ts`): `SELECT 1` s limitem 2 s →
  `200 {"ok":true,"db":true,"verze":"<git sha>"}`, jinak `503 {"ok":false,"db":false,…}`. Bez textu chyby, `Cache-Control: no-store`, bez cookie.
  Verze = krátký git sha zapečený při buildu (`next.config.ts`, `RECEPTY_VERZE`), bez gitu verze z `package.json`. Výjimka v `src/proxy.ts` je přesná
  shoda cesty (`/api/health/x` dál 401). Vlastní rate limit nemá (jen `SELECT 1`, provoz jde přes Cloudflare); zápis do `data/uploads/.health`
  z původního návrhu se nedělá.
- **`nasadit.sh`:** po startu dál `/login` 200 a `/api/recipes` 401, navíc `/api/health` 200, pokud nový kód obsahuje `src/app/api/health/route.ts`
  (starší build se nekontroluje, zpětně kompatibilní). První nasazení s D3 ještě poběží se starou verzí skriptu (bash ji drží otevřenou i po `git merge`).
- **Kontrola na Hermesovi:** `recepty-kontrola.sh` + timer každých 5 min: `curl 127.0.0.1:3010/api/health`; 401/404 (build bez endpointu) se bere
  jako v pořádku, když `/login` vrací 200. Upozornění při 2. chybě po sobě a při zotavení, mezitím ticho; stav v `/run/recepty-kontrola/`.
- **Upozornění:** `recepty-upozorneni@.service` (`OnFailure` záloh a testu obnovy) a `recepty-kontrola` volají `recepty-upozorneni`: ntfy
  (`NTFY_URL`, `NTFY_TOPIC`, volitelně `NTFY_TOKEN` v `/etc/recepty-zaloha.env`, JSON publikace), bez nich jen záznam v journalu. **Volitelné, čeká na téma od Adama.**
- **Dostupnost zvenku (volitelné, Adam):** UptimeRobot (zdarma, 5min interval [neověřeno]) na `https://recepty.bmq.cz/api/health`. Lokální timer
  nepozná výpadek tunelu ani internetu doma, proto externí. Postup v `INSTALACE.md` kap. 8.
- **Nezahrnuto v D3** (zůstává návrhem): retence journald 30 dní (`MaxRetentionSec=30day`), timer na chyby v logu aplikace
  (`journalctl -u recepty --since -15min | grep -ciE "error|exception"`), týdenní metriky pro Adama (nové účty, recepty, disk, velikost záloh).
- **Logy:** journald (`SyslogIdentifier=recepty`). Do logu nikdy tokeny, hesla ani celé e-maily (jen doména), IP jen u bezpečnostních událostí.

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
| **D1 model** (**hotovo v kódu 20. 12.**, ověřeno na kopii produkce, kap. 2.6; nasazení čeká) | tabulky `groups`, `group_members`, `group_invites`, `uploads`, `app_migrations`, `recipes.group_id`; naplnění „Rodina“ (2.4, kroky 0–4). `visibility` beze změny, kód tabulky nečte | `src/db/schema.ts`, `src/scripts/migrate-appka.ts`, `src/lib/photos.ts` (zápis do `uploads`), `src/lib/rodina.ts`, `POST /api/recipes`, `copyRecipe`, `createUser` | `scripts/test-model.ts` + `scripts/test-model.sh` (místo `test-migrace-skupiny.ts`): 2× spuštění = stejný stav; 164 receptů má `group_id`; 2 členové; `uploads` = počet souborů | nízké, nic nečte nové sloupce | nic |
| **D2 přístup** (po D1; **hotovo v kódu 20. 12.**, ověřeno na testovací DB, kap. 2.7; nasazení čeká) | `group` v CHECK a v `recipe-access.ts`; převod `public`→`group`; admin vidí i cizí soukromé recepty, ale se štítkem „Soukromé“ (O3); `/api/photos` přes `canView`; `/api/users`, `addEditor`, cooldown a historie jen pro spolučleny; `deleteUser` bez převodu na admina; popisky „Jen já / Rodina“; mapování `public` z `POST /api/recipes` (dnešní APK, kap. 9) | `src/lib/recipe-access.ts`, `src/lib/recipe-editors.ts`, `src/lib/cooking.ts`, `src/app/api/{photos,users,history,recipes}/…`, `src/components/recipe/RecipeForm.tsx`, `RecipeDetailView.tsx`, `src/app/actions/users.ts` | `scripts/test-skupiny-pristup.ts`: cizí účet nevidí recept, fotku, historii ani v `/api/users`; člen vidí; editor jen spolučlen; staré `public` → `group`; regrese `test-editors.sh`, `test-share.sh`, `test-kos.sh`, `test-vareni.ts` | **střední**: chyba = rodina nevidí recepty. Návratové SQL v 2.7 | po nasazení 2 min kontrola (Lenka vidí vše, Adam taky) |
| **D3 zálohy + monitoring** (**hotovo v kódu 20. 12.**, instalace na Hermesovi čeká) | zálohy s rotací 7/4/6 a kontrolou, test obnovy, systemd timery, `/api/health`, kontrola dostupnosti, upozornění ntfy (volitelné), UptimeRobot (volitelné); jen lokálně (O5) | `deploy/hermes/*` (skripty, `systemd/`, `INSTALACE.md`, `.env.example`), `src/app/api/health/route.ts`, `src/lib/health.ts`, `src/proxy.ts`, `next.config.ts`, `scripts/nasadit.sh` | `scripts/test-health.ts` (bez serveru, 503 a timeout), `scripts/test-health.sh` (v `test-all.sh`); záloha a test obnovy lokálně proti testovací DB | nízké | ntfy téma (volitelné); účet UptimeRobot (volitelné) |
| **D4 e-mail** (po D2; hotovo v kódu 20. 12., kap. 3.5) | e-maily zatím **jen do logu** (Resend později, rozhodnutí 20. 12.), šablony, ověření, reset e-mailem, změna/doplnění e-mailu, sjednocené zapomenuté heslo, `/ucet` (profil), `minPasswordLength` 8, `mustChangePassword` default false. Registrace **vypnutá** | `src/lib/auth.ts`, `src/lib/email.ts`, `src/lib/email-sablony.ts`, `src/lib/password-reset.ts`, `src/app/{ucet,overeno,reset-hesla,zapomenute-heslo}/…`, `src/proxy.ts` | `scripts/test-email.ts` bez klíče (log), `@recepty.local` se neposílá, reset tokenem, změna e-mailu u ověřeného účtu jde na novou adresu, přihlášení jménem dál funguje | střední: překlep v DNS = e-maily ve spamu | později: Resend účet + API klíč do `.env`, DNS záznamy 3.4; doplnit si e-mail v profilu (oba účty) |
| **D5 skupiny a pozvánky** (po D2, s D4 kvůli e-mailovým pozvánkám; **hotovo v kódu 20. 12.**, kap. 4.1; nasazení čeká) | API a stránky z kap. 4 | `src/lib/skupiny.ts`, `src/app/api/skupiny/**`, `src/app/api/pozvanky/**`, `src/app/skupiny/**`, `src/app/pozvanka/[token]/page.tsx`, `src/lib/limit.ts` | `scripts/test-skupiny.ts`: vytvoření, pozvání, přijetí (expirace, `max_uses`, cizí e-mail), odchod (recepty → `private`), předání vlastnictví, smazání | střední | nic |
| **D6 GDPR + stránky** (po D4; **hotovo v kódu 20. 12.**, kap. 6.5; nasazení čeká) | smazání účtu, export, `/podminky` (osnova k obsahu uživatelů v 6.3), `/soukromi`, `terms_accepted_at`, věta o právech k fotce u nahrání | `src/lib/ucet-smazani.ts`, `src/app/api/ucet/export/route.ts`, `src/app/{podminky,soukromi}/page.tsx` | `scripts/test-smazani-uctu.ts`: soukromé recepty a fotky pryč, skupinové podle O2, kaskády; export obsahuje jen moje data | střední (mazání) | přečíst a schválit texty (O2, O3, O6 rozhodnuté) |
| **D7 registrace = spuštění** (po D2–D6) | `/registrace`, Turnstile, hook „po chybách“, limity a kvóty (5.2–5.3), CSP, Origin kontrola v proxy, `REGISTRACE=zapnuta` | `src/lib/auth.ts`, `src/lib/prihlaseni-limit.ts`, `src/app/registrace/page.tsx`, `src/app/login/…`, `next.config.ts`, `src/proxy.ts`, `src/app/api/recipes/**` | `scripts/test-registrace.ts`: registrace → e-mail → ověření → přihlášení; duplicitní e-mail stejná odpověď; bez captcha 403; 6. chybné přihlášení chce captcha; kvóta 413; nový účet nevidí Rodinu | **vysoké** (otevření světu). Vypínač `REGISTRACE` | Turnstile site + secret klíč do `.env`; ruční zkouška registrace cizím e-mailem; „ano“ ke spuštění |
| **D8 appka** (po D4, plně po D7) | přihlášení e-mailem, chyby, odkazy na registraci a reset, výběr skupiny, profil | `../app/src/app/login.tsx`, `src/lib/auth.ts`, `src/app/ucet.tsx`, editor receptu, `src/lib/texty.ts` | ruční na zařízení; stará verze appky proti novému serveru (mapování `public`) | nízké | nainstalovat novou APK |
| **D9 katalog** (po D7) | veřejný katalog jako opt-in: autor „Zveřejnit v katalogu“ → admin schválí; „Nahlásit“ u receptu i fotky, nahlášení hned skryje do rozhodnutí admina, ochrana proti hromadnému nahlašování, fronta ve Správě (kap. 10.1) | `src/db/schema.ts`, `migrate-appka.ts`, `src/lib/katalog.ts`, `src/lib/nahlaseni.ts`, `src/app/katalog/**`, `src/app/api/katalog/**`, `src/app/api/nahlaseni/**`, `src/app/admin/nahlaseni/**`, `src/proxy.ts` | `scripts/test-katalog.ts`: idempotence nahlášení, limity (5/den, unique, stáří účtu, ověřený e-mail), pojistka 10/h, skóre důvěry, vlastní/adminův obsah se neskryje, skrytý recept nejde přes `/s/<token>` | střední (moderace, DSA) | schválit texty tlačítek a důvodů; ntfy pro pojistku |

---

### 10.1 D9 katalog a nahlašování (specifikace, Adam 20. 12.; implementace v D9 po D7)
- **Zveřejnění (opt-in):** autor u receptu „Zveřejnit v katalogu“ → `catalog_status = 'ceka'`; admin ve Správě schválí (`'zverejneno'`) nebo zamítne
  (`'zamitnuto'`, s důvodem). Autor zveřejnění kdykoli zruší (`'soukrome'`). Katalog `/katalog` ukazuje jen `zverejneno` a ne skryté. **Otevřené (Adam):** vidí katalog jen přihlášené účty (návrh), nebo i nepřihlášení?
- **Nahlásit:** tlačítko u každého veřejného receptu a u každé fotky (katalog i sdílený odkaz `/s/<token>`). Formulář: důvod (výběr + text), Turnstile.
- **Nahlášení hned skryje** recept nebo fotku z katalogu i ze sdílených odkazů, dokud admin nerozhodne (Obnovit / Smazat). Autor svůj recept dál vidí
  se štítkem „Čeká na kontrolu“. Výjimky, kdy se nic neskryje (nahlášení jen čeká ve frontě): vlastní obsah nahlašovatele, obsah admina,
  nahlašovatel s nízkou důvěrou, spuštěná pojistka.
- **Ochrana proti hromadnému nahlašování:**
  - nahlásit smí jen přihlášený účet s ověřeným e-mailem, starší než 24 h;
  - jeden účet jednu položku jen jednou (unique `(reporter_id, target_type, target_id)`, opakování vrátí stejnou odpověď = idempotence);
  - nejvýš 5 nahlášení za den na účet (429);
  - Turnstile na formuláři;
  - skóre důvěry: když admin nahlašovateli 2× zamítne, jeho další nahlášení už nic neskryjí, jen čekají ve frontě;
  - pojistka: skryje-li se za poslední hodinu přes 10 položek, další se automaticky neskrývají a admin dostane upozornění (ntfy přes `recepty-upozorneni`, jinak log).
- **Správa** `/admin/nahlaseni`: fronta (položka, důvody, kdo nahlásil, počet nahlášení, stav), akce **Obnovit** (zruší skrytí), **Smazat**
  (obsah pryč, autor dostane důvod), **Zamítnout** (nahlášení neoprávněné, zvýší `reports_rejected` nahlašovatele). Každé rozhodnutí do logu.
  Nahlašovatel dostane odpověď o vyřízení (DSA notice & action; e-mailem až s Resendem, do té doby oznámení v aplikaci).
- **Data (aditivní migrace):**
  - `reports (id, reporter_id → user, target_type 'recipe'|'photo', target_id, reason, details, status 'nove'|'obnoveno'|'smazano'|'zamitnuto',
    hid_content boolean, decided_by → user, decision_note, created_at, decided_at)`, unique `(reporter_id, target_type, target_id)`;
  - `recipes.catalog_status text default 'soukrome'`, `catalog_reviewed_by`, `catalog_reviewed_at`;
  - `recipes.content_hidden_at timestamptz`, `recipes.hidden_reason text` (totéž pro fotky: `uploads.content_hidden_at`, `uploads.hidden_reason`);
  - skóre důvěry: `user.reports_rejected int default 0` (≥ 2 = nahlášení neskrývají), případně `user.reports_trusted boolean`;
  - log rozhodnutí: `moderation_log (id, report_id, actor_id, action, note, created_at)`.
- **Testy** (`scripts/test-katalog.ts`): idempotence (2× stejné nahlášení = 1 řádek), limity (6. za den 429, účet < 24 h a neověřený 403),
  pojistka (11. skrytí za hodinu neskryje a pošle upozornění), skóre (po 2 zamítnutích neskrývá), vlastní a adminův obsah se neskryje,
  skrytý recept nejde přes `/s/<token>` ani `/s/<token>/foto`, Obnovit vrátí viditelnost.

---

### 10.2 D7 implementace (20. 12., bez migrace)
- **Vypínač:** registrace je otevřená, jen když `REGISTRACE=zapnuta` **a zároveň** jsou zapnuté e-maily (`RESEND_API_KEY` v produkci;
  `src/lib/registrace.ts`). Bez Resendu by ověřovací odkaz nikdy nedošel a účet by nešel použít, proto se bez e-mailů registrace
  neotevře ani se zapnutým vypínačem. `/registrace` pak ukáže „Registrace zatím není otevřená“ a přihlášení nemá odkaz „Založit účet“.
- **Turnstile:** zapnutý jen s oběma klíči `TURNSTILE_SITE_KEY` (nebo `NEXT_PUBLIC_TURNSTILE_SITE_KEY`) a `TURNSTILE_SECRET_KEY`
  (`src/lib/turnstile.ts`). Bez nich se nic neověřuje a přihlášení nikdy nechce captchu. S klíči: registrace
  a `/request-password-reset` (plugin captcha Better Auth), `/api/zapomenute-heslo` a přihlášení po 5 chybách za 15 min
  na jméno/e-mail nebo IP (`src/lib/prihlaseni-limit.ts`, 403 `CAPTCHA_REQUIRED`). `TURNSTILE_SITEVERIFY_URL` platí jen mimo produkci (testy).
- **Registrace:** `/registrace` (jméno ≤ 60, e-mail, heslo ≥ 8 dvakrát, souhlas). Server vyžaduje `souhlas: true` (400 `SOUHLAS_CHYBI`)
  a zapíše `terms_accepted_at` a `display_username` = jméno; účet nemá uživatelské jméno, přihlašuje se e-mailem po ověření.
  Existující e-mail dostane stejnou odpověď a majitel e-mail „Účet už máte“ (`uzMateUcet`). Limit 5 registrací / h na IP.
- **Ochrana:** Origin kontrola v `src/proxy.ts` pro cookie POST/PUT/PATCH/DELETE na `/api/*` (bearer appky a `/api/auth/*`
  výjimky, 403 `ORIGIN`). CSP zůstává Report-Only, přidán `https://challenges.cloudflare.com`. Kvóty a délky v `src/lib/kvoty.ts`
  (500 receptů vč. Koše, 200 MB fotek, 10 variací, 20 lístečků, postup 20 000 znaků, 100 surovin, 20 štítků; 413 `quota`),
  limity 60 receptů/h, 30 fotek/h, 5 změn e-mailu/den (429). `/api/users` ukazuje i účty bez uživatelského jména.
- **Testy:** `scripts/test-registrace.ts vypnuto|zapnuto`, test-all spouští server dvakrát (podruhé s vypínačem, klíči a náhradou siteverify).
- **Spuštění (až po Resendu a Turnstile):** do `.env` na Hermesovi `REGISTRACE=zapnuta`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`
  (a `RESEND_API_KEY` z D4), restart služby, ruční zkouška registrace cizím e-mailem.

## 11. Rozhodnutí Adama (O1–O6 rozhodnuté 20. 12.)
1. **O1 Doména:** zůstává `recepty.bmq.cz` (appka má adresu natvrdo, odkazy fungují).
2. **O2 Smazání účtu:** podle doporučení. Skupinové recepty zůstanou skupině (bez autora, spravují je admini skupiny), soukromé se smažou (6.1).
3. **O3 Admin aplikace:** admin vidí i cizí soukromé recepty, ale u nich je štítek „Soukromé“ (D2). Uvést v /soukromi.
4. **O4 Veřejný katalog:** ANO jako opt-in. Autor dá „Zveřejnit v katalogu“, admin schválí (moderace), tlačítko „Nahlásit“ (DSA). Nová dávka **D9** po D7 (10.1).
5. **O5 Zálohy:** jen lokálně na Hermesovi, bez kopie na `media:` a bez cloudu (kap. 7).
6. **O6 Provozovatel:** Adam jako fyzická osoba, kontakt `adam@bmq.cz` (přeposílání / routing e-mailu později). Stejná adresa jako `EMAIL_REPLY_TO`.
- **Resend:** později. D4 zatím jen logování (3.2).

---

## 12. Rizika
- **Únik rodinných receptů** při otevření registrace, pokud D2 nebude hotová a ověřená. Proto D7 až po D2 a test „nový účet nevidí Rodinu“ v D7.
- **Návrat po D2** vrací jen build, DB zůstává s `group`; bez návratového SQL (2.7) přestane druhý člen vidět recepty.
- **Smazání vlastníka skupiny** ve Správě: od D5 se skupina předá nejstaršímu správci / členovi (kap. 4.1). Rodina by po smazání Lenky patřila Adamovi.
- **Starší appka** posílá `public`: bez mapování na serveru by uložila neplatnou hodnotu nebo (dnešní PATCH) přepsala na `private`.
- **E-maily ve spamu** (nová doména bez reputace): DKIM/SPF/DMARC, žádné odkazy na cizí domény, nízké objemy.
- **Spam registrace a zneužití úložiště:** Turnstile + limity + kvóty; nahrané fotky se přes `sharp` vždy překódují, nic se neservíruje tak, jak přišlo.
- **Limity v paměti** se po restartu nulují a nesdílí se mezi instancemi (dnes jedna instance, přijatelné).
- **Hermes je jeden stroj doma:** výpadek proudu/internetu = výpadek služby. Zálohy jsou podle O5 jen na Hermesovi: selhání jeho disku
  znamená ztrátu dat i záloh. Kopie mimo stroj je připravená jako návrh (kap. 7), zapnout jde později.
- **Právní:** cizí lidé = skutečné povinnosti správce (GDPR, obsah uživatelů). Texty /podminky a /soukromi z tohoto návrhu nejsou právní rada.
- **Better Auth** změny mezi verzemi (1.7.x): chování ověřeno v `node_modules` verze 1.7.31; při upgradu znovu projít 2.5 a 3.1.
- **Next 16.5** má odlišné konvence (`proxy.ts` místo middleware apod.); implementace musí číst `node_modules/next/dist/docs`. `AGENTS.md` je v hlavním checkoutu `receptar/` a v `app/`, v tomhle worktree chybí.
