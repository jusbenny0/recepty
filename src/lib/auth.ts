import { createPublicKey, type JsonWebKey as CryptoJsonWebKey } from "node:crypto";
import { platneJmeno } from "./jmeno";
import { MIN_DELKA_HESLA } from "@/lib/heslo";
import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { username } from "better-auth/plugins/username";
import { twoFactor } from "better-auth/plugins/two-factor";
import { bearer } from "better-auth/plugins/bearer";
import { captcha } from "better-auth/plugins/captcha";
import { addOAuthServerContext, APIError, createAuthMiddleware, getOAuthState, isAPIError } from "better-auth/api";
import { deleteSessionCookie, expireCookie } from "better-auth/cookies";
import { generateRandomString } from "better-auth/crypto";
import { tryGetCurrentAuthEndpointContext } from "@better-auth/core/context";
import { createHMAC } from "@better-auth/utils/hmac";
import { zarizeni, zobrazovaneJmeno } from "@/lib/nastaveni-hodnoty";
import { db } from "@/db";
import { zrusDuveruAVyzvy } from "@/lib/dvoufazove";
import * as schema from "@/db/schema";
import { resolveAuthBaseUrl, resolveTrustedOrigins, checkTrustedOrigin } from "@/lib/auth-origins";
import { CLIENT_IP_HEADERS } from "@/lib/client-ip";
import { posliEmail } from "@/lib/email";
import * as sablony from "@/lib/email-sablony";
import { and, eq } from "drizzle-orm";
import { registraceOtevrena } from "@/lib/registrace";
import { overTurnstile, siteverifyOverride, turnstileZapnuty } from "@/lib/turnstile";
import { CHYB_DO_CAPTCHY, smiPrihlaseni, chceCaptchu, zaznamenejChybu, zaznamenejUspech } from "@/lib/prihlaseni-limit";
import { klicPrihlaseni } from "@/lib/prihlaseni-ucet";
import { LIMITY, povolit, type Limit } from "@/lib/limit";
import { clientIpFromHeaders } from "@/lib/client-ip";
import { bezpecnyNavrat } from "@/lib/navrat";
import { cisteJmenoZGooglu, googleOAuthOverride, googleZapnuty, stahniProfilovkuZGooglu } from "@/lib/google";

/** Přihlášení, u kterých se počítají chyby a po 5 chybách chce captcha (kap. 5.1). */
const PRIHLASENI = new Set(["/sign-in/username", "/sign-in/email"]);
const OVERENI_KODU = new Set(["/two-factor/verify-totp", "/two-factor/verify-backup-code"]);
const OAUTH_PRIHLASENI = new Set(["/callback/:id", "/sign-in/social"]);
const TRUST_DEVICE_MAX_AGE = 30 * 24 * 60 * 60;
const TWO_FACTOR_COOKIE_MAX_AGE = 600;

/** Turnstile i Google se čtou při startu (jako vypínač registrace): klíče do .env → restart služby. */
const sTurnstile = turnstileZapnuty();
const sGoogle = googleZapnuty();
const googleOverride = googleOAuthOverride();

/** URL profilové fotky z Googlu předaná v rámci jednoho požadavku z `mapProfileToUser` do `hooks.after`. */
const googleFotkyPozadavku = new WeakMap<object, string>();
/** URL profilové fotky odložená po dobu 2FA výzvy (userId -> { url, expiresAt }). */
const odlozeneGoogleFotky = new Map<string, { url: string; expiresAt: number }>();

function zapamatujOdlozenouFotku(userId: string, url: string) {
  const now = Date.now();
  if (odlozeneGoogleFotky.size > 1000) {
    for (const [k, v] of odlozeneGoogleFotky) {
      if (v.expiresAt <= now) odlozeneGoogleFotky.delete(k);
    }
    if (odlozeneGoogleFotky.size > 1000) odlozeneGoogleFotky.clear();
  }
  odlozeneGoogleFotky.set(userId, { url, expiresAt: now + TWO_FACTOR_COOKIE_MAX_AGE * 1000 });
}

function vyzvedniOdlozenouFotku(userId: string): string | null {
  const rec = odlozeneGoogleFotky.get(userId);
  odlozeneGoogleFotky.delete(userId);
  if (!rec || rec.expiresAt <= Date.now()) return null;
  return rec.url;
}

const baseURL = resolveAuthBaseUrl();

const betterAuthSecret = process.env.BETTER_AUTH_SECRET;
if (!betterAuthSecret) {
  throw new Error("BETTER_AUTH_SECRET environment variable is missing.");
}

/** Typ požadavku z ověřovacího tokenu (JWT od Better Auth). Podpis tu není potřeba: token jen rozlišuje šablonu. */
function druhOverovacihoTokenu(token: string): "zmena" | "overeni" {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")) as {
      updateTo?: unknown;
    };
    return typeof payload.updateTo === "string" ? "zmena" : "overeni";
  } catch {
    return "overeni";
  }
}

/**
 * Relace požadavku v `hooks.before`. Ten běží dřív než hooky pluginů, takže `getSessionFromCtx` tam ještě nezná
 * token z hlavičky Authorization. Volání přes API projde i plugin bearer. Návratový typ drží TypeScript mimo kruh.
 */
async function relacePozadavku(headers: Headers | undefined): Promise<{ user: { id: string } } | null> {
  return headers ? auth.api.getSession({ headers, query: { disableRefresh: true } }) : null;
}

async function maPripojenyGoogle(userId: string): Promise<boolean> {
  const rows = await db
    .select({ id: schema.account.id })
    .from(schema.account)
    .where(and(eq(schema.account.userId, userId), eq(schema.account.providerId, "google")))
    .limit(1);
  return rows.length > 0;
}

function jePoruseniUnikatnihoGooglu(err: unknown): boolean {
  let cur: unknown = err;
  for (let i = 0; i < 4 && cur && typeof cur === "object"; i++) {
    const rec = cur as { code?: unknown; constraint?: unknown; cause?: unknown };
    if (rec.code === "23505" && rec.constraint === "account_one_google_per_user") return true;
    cur = rec.cause;
  }
  return false;
}

async function overSoucasneHeslo(
  ctx: Parameters<Parameters<typeof createAuthMiddleware>[0]>[0],
  userId: string,
  moznosti: {
    pouzeKdyzMaHeslo?: boolean;
    limitKlic: string;
    limit: Limit;
    zpravaChybi: string;
    zpravaLimit: string;
  }
) {
  const account = await ctx.context.internalAdapter.findCredentialAccount(userId);
  if (moznosti.pouzeKdyzMaHeslo && !account?.password) return;
  const body = ctx.body as { currentPassword?: unknown; password?: unknown } | undefined;
  const password =
    typeof body?.currentPassword === "string"
      ? body.currentPassword
      : typeof body?.password === "string" && moznosti.pouzeKdyzMaHeslo
        ? body.password
        : "";
  if (!password || password.length > ctx.context.password.config.maxPasswordLength) {
    throw new APIError("BAD_REQUEST", { code: "CURRENT_PASSWORD_REQUIRED", message: moznosti.zpravaChybi });
  }
  if (!povolit(`${moznosti.limitKlic}:${userId}`, moznosti.limit)) {
    throw new APIError("TOO_MANY_REQUESTS", { code: "LIMIT", message: moznosti.zpravaLimit });
  }
  if (!account?.password || !(await ctx.context.password.verify({ hash: account.password, password }))) {
    throw new APIError("BAD_REQUEST", { code: "INVALID_PASSWORD", message: "Současné heslo nesedí." });
  }
}

/**
 * Plugin twoFactor v Better Auth 1.7 hlídá jen přihlášení jménem, e-mailem a telefonem.
 * Pro OAuth (`/callback/:id` a `/sign-in/social`) musíme druhý krok vynutit sami stejně přísně:
 * při aktivním `twoFactorEnabled` (bez platného `trust_device`) okamžitě smažeme prozatímní relaci i cookie,
 * vystavíme `two_factor` výzvu a přesměrujeme na zadání kódu.
 */
async function vynutDvoufazoveProOAuth(
  ctx: Parameters<Parameters<typeof createAuthMiddleware>[0]>[0],
  googlePictureUrl?: string
): Promise<{ blokovano: boolean; response?: unknown }> {
  const data = ctx.context.newSession;
  if (!data?.user || !("twoFactorEnabled" in data.user) || !data.user.twoFactorEnabled) {
    return { blokovano: false };
  }

  const trustCookieMeta = ctx.context.createAuthCookie("trust_device", { maxAge: TRUST_DEVICE_MAX_AGE });
  const trustCookie = await ctx.getSignedCookie(trustCookieMeta.name, ctx.context.secret);
  let trusted = false;
  let oldTrustId: string | null = null;
  if (trustCookie) {
    const [hmacToken, trustIdentifier] = trustCookie.split("!");
    if (hmacToken && trustIdentifier) {
      const expected = await createHMAC("SHA-256", "base64urlnopad").sign(
        ctx.context.secret,
        `${data.user.id}!${trustIdentifier}`
      );
      if (hmacToken === expected) {
        const rec = await ctx.context.internalAdapter.findVerificationValue(trustIdentifier);
        if (rec && rec.value === data.user.id && rec.expiresAt > new Date()) {
          trusted = true;
          oldTrustId = trustIdentifier;
        }
      }
    }
  }

  if (trusted && oldTrustId) {
    await ctx.context.internalAdapter.deleteVerificationByIdentifier(oldTrustId);
    const newTrustId = `trust-device-${generateRandomString(32)}`;
    const newHmac = await createHMAC("SHA-256", "base64urlnopad").sign(
      ctx.context.secret,
      `${data.user.id}!${newTrustId}`
    );
    if (
      await ctx.context.internalAdapter.createVerificationValue({
        value: data.user.id,
        identifier: newTrustId,
        expiresAt: new Date(Date.now() + TRUST_DEVICE_MAX_AGE * 1000),
      })
    ) {
      await ctx.setSignedCookie(
        trustCookieMeta.name,
        `${newHmac}!${newTrustId}`,
        ctx.context.secret,
        trustCookieMeta.attributes
      );
    } else {
      expireCookie(ctx, trustCookieMeta);
    }
    return { blokovano: false };
  }

  if (trustCookie) {
    expireCookie(ctx, trustCookieMeta);
  }

  deleteSessionCookie(ctx, true);
  await ctx.context.internalAdapter.deleteSession(data.session.token);
  ctx.context.setNewSession(null);

  const identifier = `2fa-${generateRandomString(20)}`;
  const expiresAt = new Date(Date.now() + TWO_FACTOR_COOKIE_MAX_AGE * 1000);
  const created2fa = await ctx.context.internalAdapter.createVerificationValue({
    value: data.user.id,
    identifier,
    expiresAt,
  });
  const createdAttempts = created2fa
    ? await ctx.context.internalAdapter.createVerificationValue({
        value: "0",
        identifier: `2fa-attempts-${identifier}`,
        expiresAt,
      })
    : null;
  if (!created2fa || !createdAttempts) {
    if (created2fa) await ctx.context.internalAdapter.deleteVerificationByIdentifier(identifier);
    throw new APIError("INTERNAL_SERVER_ERROR", {
      code: "FAILED_TO_CREATE_VERIFICATION",
      message: "Nepodařilo se připravit dvoufázové ověření.",
    });
  }

  const twoFactorCookie = ctx.context.createAuthCookie("two_factor", { maxAge: TWO_FACTOR_COOKIE_MAX_AGE });
  await ctx.setSignedCookie(twoFactorCookie.name, identifier, ctx.context.secret, twoFactorCookie.attributes);
  if (googlePictureUrl) {
    zapamatujOdlozenouFotku(data.user.id, googlePictureUrl);
  }

  if (ctx.path === "/callback/:id") {
    const puvodniCil = ctx.context.responseHeaders?.get("location");
    let navrat: string | null = null;
    if (puvodniCil) {
      try {
        const u = new URL(puvodniCil, baseURL);
        navrat = bezpecnyNavrat(u.pathname + u.search);
      } catch {
        navrat = null;
      }
    }
    const cil = new URL("/login", baseURL);
    cil.searchParams.set("dvoufazove", "1");
    if (navrat) cil.searchParams.set("navrat", navrat);
    ctx.setHeader("Location", cil.pathname + cil.search);
    return { blokovano: true };
  }

  const tf = await ctx.context.adapter.findOne<{ verified?: boolean }>({
    model: "twoFactor",
    where: [{ field: "userId", value: data.user.id }],
  });
  return {
    blokovano: true,
    response: ctx.json({
      twoFactorRedirect: true,
      twoFactorMethods: tf && tf.verified !== false ? ["totp"] : [],
    }),
  };
}

/** Jen pro lokální testy mimo produkci: přesměruje token i JWKS Googlu na místní testovací server. */
const googleTestPlugin: BetterAuthPlugin = {
  id: "google-test-override",
  init(ctx) {
    if (!googleOverride) return;
    const googleProvider = ctx.socialProviders.find((p) => p.id === "google");
    if (!googleProvider) return;
    googleProvider.validateAuthorizationCode = async ({ code, codeVerifier, redirectURI }) => {
      const body = new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectURI,
        client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
        client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
      });
      if (codeVerifier) body.set("code_verifier", codeVerifier);
      const res = await fetch(`${googleOverride}/token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
        body,
        redirect: "manual",
      });
      if (!res.ok) throw new Error(`Token exchange failed: ${res.status}`);
      const raw = (await res.json()) as Record<string, unknown>;
      return {
        tokenType: typeof raw.token_type === "string" ? raw.token_type : undefined,
        accessToken: typeof raw.access_token === "string" ? raw.access_token : undefined,
        refreshToken: typeof raw.refresh_token === "string" ? raw.refresh_token : undefined,
        idToken: typeof raw.id_token === "string" ? raw.id_token : undefined,
        scopes: typeof raw.scope === "string" ? raw.scope.split(" ").filter(Boolean) : undefined,
        raw,
      };
    };
    if (googleProvider.idToken && "jwks" in googleProvider.idToken) {
      googleProvider.idToken.jwks = async (header) => {
        const res = await fetch(`${googleOverride}/certs`, { redirect: "manual" });
        if (!res.ok) throw new Error(`Certs fetch failed: ${res.status}`);
        const data = (await res.json()) as { keys?: Array<Record<string, unknown> & { kid?: string }> };
        const jwk = data.keys?.find((k) => !header.kid || k.kid === header.kid);
        if (!jwk) throw new Error("JWK not found");
        return createPublicKey({ key: jwk as unknown as CryptoJsonWebKey, format: "jwk" });
      };
    }
  },
};

/**
 * Better Auth configuration for recepty.
 * Přihlášení jménem (plugin username), e-mailem i volitelně přes Google (GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET).
 * D4: e-maily (src/lib/email.ts), reset hesla odkazem, ověření a změna e-mailu.
 * D7: registrace e-mailem za vypínačem (src/lib/registrace.ts), Turnstile jen s klíči (src/lib/turnstile.ts),
 * captcha u přihlášení až po chybách (src/lib/prihlaseni-limit.ts), limity kap. 5.2.
 * Role jen isAdmin a mustChangePassword.
 */
export const auth = betterAuth({
  secret: betterAuthSecret,
  baseURL,
  trustedOrigins: (request): string[] =>
    checkTrustedOrigin({
      origin: request?.headers?.get("origin"),
      baseURL,
      extraOrigins: resolveTrustedOrigins(),
      isDev: process.env.NODE_ENV !== "production",
      onReject: (origin, reason) => {
        console.warn(`[auth] Odmítnutý origin "${origin}": ${reason}.`);
      },
    }),
  database: (() => {
    const zakladniAdapter = drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
        twoFactor: schema.twoFactor,
      },
    });
    return (options: Parameters<typeof zakladniAdapter>[0]) => {
      const adapter = zakladniAdapter(options);
      const puvodniCreate = adapter.create.bind(adapter);
      adapter.create = (async (args: Parameters<typeof puvodniCreate>[0]) => {
        const data = args.data as { providerId?: unknown; userId?: unknown };
        if (args.model === "account" && data.providerId === "google" && typeof data.userId === "string") {
          try {
            return await puvodniCreate(args);
          } catch (err) {
            if (jePoruseniUnikatnihoGooglu(err)) {
              const endpointCtx = tryGetCurrentAuthEndpointContext();
              if (endpointCtx?.path === "/link-social") {
                throw new APIError("CONFLICT", {
                  code: "GOOGLE_ALREADY_LINKED",
                  message: "K účtu už je připojený Google.",
                });
              }
              return null as never;
            }
            throw err;
          }
        }
        return puvodniCreate(args);
      }) as typeof puvodniCreate;
      return adapter;
    };
  })(),
  account: {
    // Tokeny Googlu neukládáme a při běžném přihlášení záznam účtu nepřepisujeme.
    updateAccountOnSignIn: false,
    accountLinking: {
      enabled: true,
      // Prázdné trustedProviders nutí Better Auth ověřit `emailVerified` od poskytovatele.
      trustedProviders: [],
      requireLocalEmailVerified: true,
      // Připojení Googlu z Nastavení smí propojit i účet založený správcem (`@recepty.local`).
      allowDifferentEmails: true,
    },
  },
  ...(sGoogle
    ? {
        socialProviders: {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID!.trim(),
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
            disableDefaultScope: true,
            scope: ["openid", "email", "profile"],
            includeGrantedScopes: false,
            // Z /login bez requestSignUp se nový účet nezaloží ani při otevřené registraci;
            // se zavřenou registrací nejde nový účet založit vůbec.
            disableImplicitSignUp: true,
            disableSignUp: !registraceOtevrena(),
            requireEmailVerification: true,
            ...(googleOverride ? { authorizationEndpoint: `${googleOverride}/auth` } : {}),
            mapProfileToUser: (profile) => {
              const endpointCtx = tryGetCurrentAuthEndpointContext();
              if (endpointCtx?.context && typeof profile.picture === "string") {
                googleFotkyPozadavku.set(endpointCtx.context, profile.picture);
              }
              return {
                name: cisteJmenoZGooglu(profile.name, profile.email),
                image: undefined,
              };
            },
          },
        },
      }
    : {}),
  emailAndPassword: {
    enabled: true,
    // D7: otevřená jen s REGISTRACE=zapnuta a funkčními e-maily (src/lib/registrace.ts); čte se při startu.
    disableSignUp: !registraceOtevrena(),
    requireEmailVerification: true,
    // Platí pro nová hesla (reset, změna); stávající kratší hesla dál fungují, přihlášení délku nekontroluje.
    minPasswordLength: MIN_DELKA_HESLA,
    autoSignIn: false,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }) => {
      // Nečekat na poštu: odpověď by u existujícího účtu trvala déle než u neznámého.
      void posliEmail(sablony.resetHesla(user.email, url), { userId: user.id });
    },
    // Registrace na existující adresu: stránka odpoví stejně jako u nové, majitel dostane e-mail (kap. 3.1).
    onExistingUserSignUp: async ({ user }) => {
      await posliEmail(sablony.uzMateUcet(user.email, `${baseURL}/zapomenute-heslo`), { userId: user.id });
    },
    // Po resetu odkazem: žádná vynucená změna hesla, žádost správci vyřízená a odpojený Google.
    onPasswordReset: async ({ user }) => {
      await zrusDuveruAVyzvy(user.id);
      await db.transaction(async (tx) => {
        await tx
          .delete(schema.account)
          .where(and(eq(schema.account.userId, user.id), eq(schema.account.providerId, "google")));
        await tx
          .update(schema.user)
          .set({ mustChangePassword: false, passwordResetRequestedAt: null, updatedAt: new Date() })
          .where(eq(schema.user.id, user.id));
      });
    },
  },
  emailVerification: {
    // Ověřovací e-mail hned po registraci (D7); bez něj se účet nepřihlásí (requireEmailVerification).
    sendOnSignUp: true,
    autoSignInAfterVerification: false,
    expiresIn: 60 * 60 * 24,
    // Jedna funkce pro ověření účtu i pro potvrzení nové adresy při změně e-mailu (user.email je tehdy nová adresa).
    sendVerificationEmail: async ({ user, url, token }) => {
      const zprava =
        druhOverovacihoTokenu(token) === "zmena"
          ? sablony.zmenaEmailu(user.email, url)
          : sablony.overeni(user.email, url);
      await posliEmail(zprava, { userId: user.id });
    },
  },
  // Přihlášení vydrží rok (výchozí je 7 dní). Platnost v DB se při používání posune nejvýš jednou
  // za den (updateAge); týká se webu (cookie) i appky (stejná relace přes bearer token).
  session: {
    expiresIn: 60 * 60 * 24 * 365,
    updateAge: 60 * 60 * 24,
  },
  // Dotaz „je jméno volné“ bez přihlášení prozrazoval, které účty existují; aplikace ho nepoužívá.
  disabledPaths: ["/is-username-available", "/verify-password"],
  plugins: [
    username({
      usernameValidator: (u) => /^[\p{L}\p{N}_.\s-]+$/u.test(u),
      usernameNormalization: (u) => u.trim().toLowerCase(),
      displayUsernameNormalization: (u) => u.trim(),
    }),
    // Před bearer: při výzvě ke kódu plugin zruší prozatímní relaci i cookie,
    // takže bearer už nemá z čeho vystavit set-auth-token.
    twoFactor({
      issuer: "Receptář",
      backupCodeOptions: { amount: 10, storeBackupCodes: "encrypted" },
      trustDeviceMaxAge: TRUST_DEVICE_MAX_AGE,
      accountLockout: {
        maxFailedAttempts: CHYB_DO_CAPTCHY.max,
        durationSeconds: CHYB_DO_CAPTCHY.oknoMs / 1000,
      },
    }),
    // Mobilní appka: přihlášení tokenem v hlavičce Authorization (token z hlavičky set-auth-token).
    // requireSignature: nepodepsaný token se odmítne (jinak by si ho plugin podepsal sám).
    bearer({ requireSignature: true }),
    // D7 (kap. 5.1): captcha na registraci a na přímé HTTP volání žádosti o reset hesla (web používá
    // /api/zapomenute-heslo, které ověřuje Turnstile samo). Na přihlášení ne (appka nemá widget), tam hook níže.
    ...(sTurnstile
      ? [
          captcha({
            provider: "cloudflare-turnstile",
            secretKey: process.env.TURNSTILE_SECRET_KEY!.trim(),
            endpoints: ["/sign-up/email", "/request-password-reset"],
            siteVerifyURLOverride: siteverifyOverride(),
          }),
        ]
      : []),
    ...(googleOverride ? [googleTestPlugin] : []),
  ],
  // Limity Better Auth platí jen v produkci (výchozí `enabled: isProduction`). D7 (kap. 5.2): registrace 5 / h / IP.
  // Změna e-mailu 5 / den / účet je v hooku níže (limit Better Auth počítá jen podle IP).
  rateLimit: {
    customRules: {
      "/sign-up/email": { window: 60 * 60, max: 5 },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      // Registrace: souhlas s podmínkami a zásadami je povinný i na serveru (zaškrtávátko na /registrace).
      if (ctx.path === "/sign-up/email") {
        const body = ctx.body as { souhlas?: unknown; name?: unknown } | undefined;
        if (body?.souhlas !== true) {
          throw new APIError("BAD_REQUEST", { code: "SOUHLAS_CHYBI", message: "Je potřeba souhlasit s podmínkami." });
        }
      }
      if (ctx.path === "/sign-up/email" || ctx.path === "/update-user") {
        const { name, username, displayUsername } = ctx.body ?? {};
        if ((ctx.path === "/sign-up/email" && !platneJmeno(name)) ||
            [name, username, displayUsername].some(value => value !== undefined && !platneJmeno(value))) {
          throw new APIError("BAD_REQUEST", { code: "JMENO_NEPLATNE", message: "Zadejte jméno do 60 znaků bez adres a odkazů." });
        }
      }
      // Přihlášení po 5 chybách chce captchu, ale jen když Turnstile je (bez klíčů by ji nikdo nevyplnil).
      if ((PRIHLASENI.has(ctx.path) || OVERENI_KODU.has(ctx.path)) && ctx.request) {
        const ip = clientIpFromHeaders(ctx.request.headers);
        const ucet = await klicPrihlaseni(ctx.path, ctx.body);
        if (PRIHLASENI.has(ctx.path) && !smiPrihlaseni(ucet, ip)) {
          throw new APIError("TOO_MANY_REQUESTS", { code: "LIMIT", message: "Příliš mnoho chybných přihlášení. Zkuste to za 15 minut." });
        }
        if (sTurnstile && chceCaptchu(ucet, ip)) {
          const token = ctx.request.headers.get("x-captcha-response");
          if (!(await overTurnstile(token, ip))) {
            throw new APIError("FORBIDDEN", {
              code: "CAPTCHA_REQUIRED",
              message: "Po několika chybných pokusech je potřeba potvrdit, že nejste robot.",
            });
          }
        }
        return;
      }
      if (ctx.path === "/change-password") {
        return { context: { body: { ...ctx.body, revokeOtherSessions: true } } };
      }
      // Obecná aktualizace profilu nesmí obejít kontrolu jména ani nahrání fotky.
      if (ctx.path === "/update-user" && ctx.body) {
        if (["image", "username", "displayUsername"].some(key => key in ctx.body)) {
          throw new APIError("BAD_REQUEST", { message: "Použijte nastavení profilu." });
        }
        if ("name" in ctx.body && !zobrazovaneJmeno(ctx.body.name)) {
          throw new APIError("BAD_REQUEST", { message: "Zkontrolujte jméno." });
        }
      }
      // Změna e-mailu: nejvýš 5 / den / účet (kap. 5.2).
      if (ctx.path === "/change-email") {
        const session = await relacePozadavku(ctx.headers);
        if (!session) throw new APIError("UNAUTHORIZED");
        await overSoucasneHeslo(ctx, session.user.id, {
          limitKlic: "zmenaEmailu",
          limit: LIMITY.zmenaEmailu,
          zpravaChybi: "Pro změnu e-mailu zadejte současné heslo.",
          zpravaLimit: "Příliš mnoho změn e-mailu, zkuste to zítra.",
        });
      }
      // Připojení Googlu u účtu s heslem vyžaduje současné heslo; u účtu bez hesla se heslo nežádá.
      // Pokud už účet jeden Google má, další připojení se vždy odmítne.
      if (ctx.path === "/link-social") {
        const session = await relacePozadavku(ctx.headers);
        if (!session) throw new APIError("UNAUTHORIZED");
        if (await maPripojenyGoogle(session.user.id)) {
          throw new APIError("CONFLICT", {
            code: "GOOGLE_ALREADY_LINKED",
            message: "K účtu už je připojený Google.",
          });
        }
        await overSoucasneHeslo(ctx, session.user.id, {
          pouzeKdyzMaHeslo: true,
          limitKlic: "hesloPripojeni",
          limit: LIMITY.smazaniUctu,
          zpravaChybi: "Pro připojení Googlu zadejte současné heslo.",
          zpravaLimit: "Příliš mnoho pokusů. Zkuste to prosím za 15 minut.",
        });
      }
      // Zahájení přihlášení/registrace přes Google:
      // 1) S běžící relací odmítne druhý Google a u účtu s heslem vyžaduje současné heslo.
      // 2) Nový účet (`requestSignUp === true`) smí vzniknout jen se souhlasem (`souhlas === true`).
      if (ctx.path === "/sign-in/social") {
        const session = await relacePozadavku(ctx.headers);
        if (session) {
          if (await maPripojenyGoogle(session.user.id)) {
            throw new APIError("CONFLICT", {
              code: "GOOGLE_ALREADY_LINKED",
              message: "K účtu už je připojený Google.",
            });
          }
          await overSoucasneHeslo(ctx, session.user.id, {
            pouzeKdyzMaHeslo: true,
            limitKlic: "hesloPripojeni",
            limit: LIMITY.smazaniUctu,
            zpravaChybi: "Pro tuto akci zadejte současné heslo.",
            zpravaLimit: "Příliš mnoho pokusů. Zkuste to prosím za 15 minut.",
          });
        }
        const body = (ctx.body ?? {}) as { requestSignUp?: unknown; souhlas?: unknown };
        if (body.requestSignUp === true) {
          if (body.souhlas !== true) {
            throw new APIError("BAD_REQUEST", { code: "SOUHLAS_CHYBI", message: "Je potřeba souhlasit s podmínkami." });
          }
          await addOAuthServerContext({ souhlas: true });
        } else if (body.requestSignUp !== undefined && body.requestSignUp !== false) {
          return { context: { body: { ...ctx.body, requestSignUp: false } } };
        }
      }
      // Odpojení účtu: heslo se tímto endpointem nikdy neodebírá a poslední způsob přihlášení nejde odpojit.
      if (ctx.path === "/unlink-account") {
        const session = await relacePozadavku(ctx.headers);
        if (!session) throw new APIError("UNAUTHORIZED");
        const accountId = typeof ctx.body?.accountId === "string" ? ctx.body.accountId : "";
        const accounts = await ctx.context.internalAdapter.findAccounts(session.user.id);
        const target = accounts.find((a) => a.id === accountId);
        if (!target) {
          throw new APIError("BAD_REQUEST", { code: "ACCOUNT_NOT_FOUND", message: "Účet nebyl nalezen." });
        }
        if (target.providerId === "credential") {
          throw new APIError("BAD_REQUEST", { code: "CANNOT_UNLINK_CREDENTIAL", message: "Přihlášení heslem nejde odpojit." });
        }
        const zbyvajici = accounts.filter(
          (a) => a.id !== accountId && (a.providerId !== "credential" || Boolean(a.password))
        );
        if (zbyvajici.length === 0) {
          throw new APIError("BAD_REQUEST", { code: "FAILED_TO_UNLINK_LAST_ACCOUNT", message: "Poslední způsob přihlášení nejde odpojit." });
        }
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (OAUTH_PRIHLASENI.has(ctx.path)) {
        const pictureUrl = googleFotkyPozadavku.get(ctx.context);
        if (pictureUrl) googleFotkyPozadavku.delete(ctx.context);
        const dvaFaktory = await vynutDvoufazoveProOAuth(ctx, pictureUrl);
        if (dvaFaktory.blokovano) {
          return dvaFaktory.response;
        }
        if (pictureUrl) {
          let userId = ctx.context.newSession?.user?.id ?? null;
          if (!userId && ctx.path === "/callback/:id") {
            const loc = ctx.context.responseHeaders?.get("location") ?? "";
            const maChybu = /[?&]error=/.test(loc);
            if (!maChybu) {
              userId = (await relacePozadavku(ctx.headers))?.user.id ?? null;
            }
          }
          if (userId) {
            await stahniProfilovkuZGooglu(userId, pictureUrl);
          }
        }
        return;
      }
      if (ctx.path === "/change-password" && ctx.context.session && ctx.context.returned && !isAPIError(ctx.context.returned)) {
        await zrusDuveruAVyzvy(ctx.context.session.user.id);
      }
      if (ctx.path === "/change-email" && ctx.context.session && !isAPIError(ctx.context.returned)) {
        const { id, email } = ctx.context.session.user;
        await posliEmail(sablony.zadostOZmenuEmailu(email), { userId: id });
      }
      if (OVERENI_KODU.has(ctx.path) && !isAPIError(ctx.context.returned) && ctx.context.newSession?.user?.id) {
        const odlozenaFotka = vyzvedniOdlozenouFotku(ctx.context.newSession.user.id);
        if (odlozenaFotka) {
          await stahniProfilovkuZGooglu(ctx.context.newSession.user.id, odlozenaFotka);
        }
      }
      // Při zapnutí a vypnutí plugin vymění aktuální relaci. Přihlášení kódem
      // nemá původní relaci, opakované vypnutí nemění stav.
      const pred = ctx.context.session?.user;
      const po = ctx.context.newSession?.user;
      if ((ctx.path === "/two-factor/verify-totp" || ctx.path === "/two-factor/disable") &&
          pred && po && pred.id === po.id && pred.twoFactorEnabled !== po.twoFactorEnabled && !isAPIError(ctx.context.returned)) {
        await zrusDuveruAVyzvy(po.id);
        await posliEmail(sablony.dvoufazove(po.email, po.twoFactorEnabled ? "zapnuto" : "vypnuto"), { userId: po.id });
      }
      if ((!PRIHLASENI.has(ctx.path) && !OVERENI_KODU.has(ctx.path)) || !ctx.request) return;
      const ident = await klicPrihlaseni(ctx.path, ctx.body);
      const vysledek = ctx.context.returned;
      if (isAPIError(vysledek)) {
        // Chybné údaje (401) i neověřený e-mail (403); limit 429 a vlastní CAPTCHA_REQUIRED se nepočítají.
        const status = vysledek.statusCode;
        if (status === 401 || (status === 403 && (vysledek.body as { code?: string } | undefined)?.code !== "CAPTCHA_REQUIRED")) {
          zaznamenejChybu(ident, clientIpFromHeaders(ctx.request.headers));
        }
      } else if (vysledek) {
        zaznamenejUspech(ident, clientIpFromHeaders(ctx.request.headers));
      }
    }),
  },
  verification: {
    additionalFields: { deviceLabel: { type: "string", required: false, input: false, returned: false } },
  },
  databaseHooks: {
    verification: {
      create: {
        before: async (data, ctx) => {
          if (!data.identifier.startsWith("trust-device-")) return;
          const agent = ctx?.headers?.get("user-agent") ?? ctx?.request?.headers.get("user-agent");
          return { data: { deviceLabel: zarizeni(agent ?? null) } };
        },
      },
    },
    session: {
      create: {
        // /verify-email je mimo přihlašovací hook pluginu. Adresa je v tu chvíli už
        // ověřená, ale samotný odkaz nesmí přihlásit účet s druhým faktorem.
        before: async (data, ctx) => {
          if (ctx?.path !== "/verify-email") return;
          const user = await ctx.context.internalAdapter.findUserById(data.userId);
          if (user && "twoFactorEnabled" in user && user.twoFactorEnabled) {
            throw ctx.redirect("/overeno");
          }
        },
      },
    },
    user: {
      create: {
        // Účet z registrace i z Googlu: čas souhlasu (D6 sloupec) jen po potvrzeném souhlasu s podmínkami,
        // jméno pro zobrazení (účet nemá uživatelské jméno; autor receptu a člen skupiny se ukazuje podle display_username).
        before: async (data, context) => {
          if (context?.path === "/sign-up/email") {
            const jmeno = typeof data.name === "string" ? data.name.trim() : "";
            return { data: { termsAcceptedAt: new Date(), ...(jmeno ? { displayUsername: jmeno } : {}) } };
          }
          if (context?.path === "/callback/:id" || context?.path === "/sign-in/social") {
            if (context.path === "/callback/:id") {
              const oauthState = (await getOAuthState()) as {
                requestSignUp?: unknown;
                serverContext?: { souhlas?: unknown };
              } | null;
              if (oauthState?.requestSignUp !== true || oauthState?.serverContext?.souhlas !== true) {
                throw new APIError("BAD_REQUEST", {
                  code: "SOUHLAS_CHYBI",
                  message: "Pro založení nového účtu je potřeba souhlasit s podmínkami na stránce registrace.",
                });
              }
            } else {
              const body = context.body as { requestSignUp?: unknown; souhlas?: unknown } | undefined;
              if (body?.requestSignUp !== true || body?.souhlas !== true) {
                throw new APIError("BAD_REQUEST", {
                  code: "SOUHLAS_CHYBI",
                  message: "Pro založení nového účtu je potřeba souhlasit s podmínkami na stránce registrace.",
                });
              }
            }
            if (!data.emailVerified) {
              throw new APIError("FORBIDDEN", { code: "EMAIL_NOT_VERIFIED", message: "E-mail u Googlu není ověřený." });
            }
            const jmeno = cisteJmenoZGooglu(data.name, data.email);
            return {
              data: {
                name: jmeno,
                displayUsername: jmeno,
                image: null,
                termsAcceptedAt: new Date(),
              },
            };
          }
        },
      },
    },
    account: {
      create: {
        before: async (data, context) => {
          if (data.providerId !== "google") return;
          if (typeof data.userId === "string" && (await maPripojenyGoogle(data.userId))) {
            if (context?.path === "/link-social") {
              throw new APIError("CONFLICT", {
                code: "GOOGLE_ALREADY_LINKED",
                message: "K účtu už je připojený Google.",
              });
            }
            return false;
          }
          return {
            data: {
              accessToken: null,
              refreshToken: null,
              idToken: null,
              accessTokenExpiresAt: null,
              refreshTokenExpiresAt: null,
            },
          };
        },
      },
      update: {
        before: async (data) => {
          if (
            data.accessToken === undefined &&
            data.refreshToken === undefined &&
            data.idToken === undefined &&
            data.accessTokenExpiresAt === undefined &&
            data.refreshTokenExpiresAt === undefined
          ) {
            return;
          }
          if (data.password === undefined) {
            return {
              data: {
                accessToken: null,
                refreshToken: null,
                idToken: null,
                accessTokenExpiresAt: null,
                refreshTokenExpiresAt: null,
              },
            };
          }
        },
      },
    },
  },
  user: {
    // Bez sendChangeEmailConfirmation: u ověřeného účtu jde odkaz rovnou na novou adresu a e-mail se změní
    // až po kliknutí (stará adresa je u stávajících účtů vymyšlená @recepty.local). Viz docs/PRODUKCE.md kap. 2.5.
    changeEmail: { enabled: true },
    additionalFields: {
      isAdmin: {
        type: "boolean",
        required: false,
        defaultValue: false,
        input: false,
      },
      // Výchozí false (D4): účty ze Správy si ho nastavují výslovně (createUser), budoucí registrace ne.
      mustChangePassword: {
        type: "boolean",
        required: false,
        defaultValue: false,
        input: false,
      },
      // D7: čas souhlasu s podmínkami (zapisuje databaseHooks při registraci; účty ze Správy NULL).
      termsAcceptedAt: {
        type: "date",
        required: false,
        input: false,
      },
    },
  },
  advanced: {
    // IP klienta pro limit přihlášení: hlavička od Cloudflare (viz src/lib/client-ip.ts).
    // Bez ní by podvržená X-Forwarded-For poslala všechny do jednoho společného koše.
    ipAddress: {
      ipAddressHeaders: CLIENT_IP_HEADERS,
    },
    useSecureCookies: baseURL.startsWith("https://"),
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax",
      secure: baseURL.startsWith("https://"),
    },
  },
});
