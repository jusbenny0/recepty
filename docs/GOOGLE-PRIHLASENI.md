# Přihlášení přes Google

Volitelné přihlášení, registrace a profilová fotka přes Google. Bez nastavených proměnných `GOOGLE_CLIENT_ID` a `GOOGLE_CLIENT_SECRET` se nic nemění (tlačítko na přihlášení a registraci ani volba v Nastavení se neukazují).

## Návratová adresa

```
<BETTER_AUTH_URL>/api/auth/callback/google
```

Příklady:
- produkce: `https://recepty.bmq.cz/api/auth/callback/google`
- místní vývoj: `http://localhost:3000/api/auth/callback/google`

## Jak klíče získat (Google Cloud Console)

1. Otevřete [Google Cloud Console](https://console.cloud.google.com/) a vyberte nebo založte projekt.
2. V nabídce otevřete **Google Auth Platform** (nebo **APIs & Services → OAuth consent screen**):
   - typ **External** (Externí),
   - název aplikace **Receptář**, kontaktní e-mail správce,
   - povolená doména (`bmq.cz`), odkazy na `/podminky` a `/soukromi`,
   - oprávnění (scopes): pouze `openid`, `email`, `profile`,
   - stav publikování přepněte na **In production** (jinak se přihlásí jen ručně přidaní testovací uživatelé).
3. V části **Clients** (nebo **Credentials → Create Credentials → OAuth client ID**) vytvořte klienta typu **Web application**:
   - **Authorized JavaScript origins**: např. `https://recepty.bmq.cz` (pro vývoj `http://localhost:3000`),
   - **Authorized redirect URIs**: `https://recepty.bmq.cz/api/auth/callback/google` (pro vývoj `http://localhost:3000/api/auth/callback/google`).
4. Zkopírujte **Client ID** a **Client secret**.

## Co nastavit v Receptáři

1. Do `.env` doplňte oba klíče:

```env
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
```

2. Pokud nasazujete aktualizaci na stávající databázi, spusťte idempotentní migraci:

```bash
npm run db:migrate:appka
```

3. Restartujte službu (`GOOGLE_CLIENT_ID` i `GOOGLE_CLIENT_SECRET` se čtou při startu).

## Chování v provozu

- **Zavřená registrace** (bez `REGISTRACE=zapnuta`): nový účet přes Google nevznikne; stávající účet (připojený dříve v Nastavení nebo se stejným ověřeným e-mailem) se přihlásí.
- **Propojení podle e-mailu**: jen když je adresa ověřená u nás i u Googlu. Jinak se musí uživatel nejdřív přihlásit heslem a Google připojit v **Nastavení → Přihlášení a zabezpečení**.
- **Dvoufázové přihlášení**: u účtu se zapnutým druhým krokem vyžaduje po Googlu zadání kódu z aplikace nebo záložního kódu (pokud není zařízení důvěryhodné).
- **Tokeny**: požadují se jen `openid email profile`, přístupové tokeny Googlu se neukládají.
- **Profilová fotka**: stáhne se jen při prvním přihlášení/připojení u účtu bez vlastní fotky (jen HTTPS z `*.googleusercontent.com`, bez přesměrování, do 10 MB přes `processPhoto` a kvótu). Vlastní ani dříve odebraná fotka se nepřepisuje.
