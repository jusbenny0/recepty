/**
 * „Zapomněla jste heslo?“ přes správce (účty bez skutečného e-mailu; e-mailová cesta je v src/lib/zapomenute-heslo.ts): žádost jen zapíše čas do "user".password_reset_requested_at,
 * správce ve Správě uživatelů nastaví dočasné heslo (resetUserPassword) a tím žádost vynuluje.
 *
 * Záměrně mimo soubor s "use server": každá exportovaná funkce tam je veřejně volatelná akce,
 * a tady nejsou žádné kontroly přihlášení.
 */
import { randomUUID } from "node:crypto";
import { and, eq, isNull, lt, or, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { zrusDuveruAVyzvy } from "@/lib/dvoufazove";
import { user as userTable, account as accountTable, session as sessionTable } from "@/db/schema";
import { clientIpFromHeaders, sitKlienta } from "@/lib/client-ip";

/**
 * Jediná odpověď na žádost, ať účet existuje, nebo ne, a ať šla e-mailem, nebo správci (D4).
 * Neprozradí, kterou cestou žádost šla.
 */
export const FORGOT_PASSWORD_MESSAGE =
  "Žádost jsme přijali. Pokud máte u účtu e-mail, poslali jsme vám na něj odkaz na nové heslo. " +
  "Jinak vám správce nastaví dočasné heslo, které si po přihlášení změníte.";

/** Novější žádost téhož účtu než tohle se ignoruje (nepřepíše čas). */
export const REQUEST_COOLDOWN_MS = 10 * 60 * 1000;

/** Limit žádostí z jedné IP adresy (v paměti procesu, po restartu se nuluje). */
const IP_WINDOW_MS = 15 * 60 * 1000;
const IP_MAX_REQUESTS = 10;
const ipHits = new Map<string, number[]>();

/** Vrátí true, když IP ještě smí poslat žádost (a započítá ji). */
export function allowRequestFromIp(ip: string, now = Date.now()): boolean {
  const recent = (ipHits.get(ip) ?? []).filter((t) => now - t < IP_WINDOW_MS);
  if (recent.length >= IP_MAX_REQUESTS) {
    ipHits.set(ip, recent);
    return false;
  }
  recent.push(now);
  ipHits.set(ip, recent);
  // úklid, ať mapa neroste donekonečna
  if (ipHits.size > 5000) {
    for (const [key, hits] of ipHits) {
      if (hits.every((t) => now - t >= IP_WINDOW_MS)) ipHits.delete(key);
    }
  }
  return true;
}

/**
 * Klíč pro limit podle IP. Adresa se bere stejně důvěryhodně jako v Better Auth (src/lib/client-ip.ts);
 * bez důvěryhodné adresy jeden společný koš (jako Better Auth), ne první hodnota X-Forwarded-For od klienta.
 */
export function rateLimitKeyFromHeaders(headers: Headers): string {
  const ip = clientIpFromHeaders(headers);
  return ip ? sitKlienta(ip) : "neznámá";
}

/**
 * Zapíše žádost o nové heslo. Nic nevrací: volající nesmí podle výsledku poznat, zda účet existuje.
 * Jméno se normalizuje stejně jako při přihlášení (trim + malá písmena).
 * Jedna podmíněná UPDATE pro existující i neexistující účet; mladší žádost než 10 min se nepřepisuje.
 */
export async function recordPasswordResetRequest(rawUsername: unknown): Promise<void> {
  if (typeof rawUsername !== "string") return;
  const username = rawUsername.trim().toLowerCase();
  if (!username || username.length > 100) return;

  const now = new Date();
  const threshold = new Date(now.getTime() - REQUEST_COOLDOWN_MS);
  await db
    .update(userTable)
    .set({ passwordResetRequestedAt: now })
    .where(
      and(
        eq(userTable.username, username),
        or(isNull(userTable.passwordResetRequestedAt), lt(userTable.passwordResetRequestedAt, threshold))
      )
    );
}

/** Počet účtů s otevřenou žádostí o nové heslo (pro Správu a značku v hlavičce). */
export async function countPasswordResetRequests(): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(userTable)
    .where(isNotNull(userTable.passwordResetRequestedAt));
  return row?.count ?? 0;
}

/**
 * Nastaví účtu dočasné heslo (už zahashované), vynutí jeho změnu, smaže relace a vynuluje žádost.
 * Oprávnění kontroluje volající (resetUserPassword → requireAdmin).
 */
export async function applyTemporaryPassword(userId: string, passwordHash: string): Promise<void> {
  const now = new Date();
  await db.transaction(async (tx) => {
    const updated = await tx
      .update(accountTable)
      .set({ password: passwordHash, updatedAt: now })
      .where(and(eq(accountTable.userId, userId), eq(accountTable.providerId, "credential")))
      .returning({ id: accountTable.id });

    if (updated.length === 0) {
      await tx.insert(accountTable).values({
        id: randomUUID(),
        accountId: userId,
        providerId: "credential",
        userId,
        password: passwordHash,
        createdAt: now,
        updatedAt: now,
      });
    }

    // Po resetu hesla odpojíme případný účet Google, aby cizí připojení z ukradené relace nezůstalo platné.
    await tx
      .delete(accountTable)
      .where(and(eq(accountTable.userId, userId), eq(accountTable.providerId, "google")));

    await tx
      .update(userTable)
      .set({ mustChangePassword: true, passwordResetRequestedAt: null, updatedAt: now })
      .where(eq(userTable.id, userId));

    await zrusDuveruAVyzvy(userId, tx);
    // Revoke all existing sessions for this user
    await tx.delete(sessionTable).where(eq(sessionTable.userId, userId));
  });
}
