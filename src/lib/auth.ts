import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { username } from "better-auth/plugins/username";
import { bearer } from "better-auth/plugins/bearer";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { resolveAuthBaseUrl, resolveTrustedOrigins, checkTrustedOrigin } from "@/lib/auth-origins";
import { CLIENT_IP_HEADERS } from "@/lib/client-ip";
import { posliEmail } from "@/lib/email";
import * as sablony from "@/lib/email-sablony";
import { eq } from "drizzle-orm";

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
 * Better Auth configuration for recepty.
 * Přihlášení jménem (plugin username) i e-mailem, registrace vypnutá (D7). D4: e-maily (src/lib/email.ts),
 * reset hesla odkazem, ověření a změna e-mailu. Role jen isAdmin a mustChangePassword.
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
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),
  emailAndPassword: {
    enabled: true,
    // Registrace zůstává vypnutá až do D7 (docs/PRODUKCE.md kap. 10).
    disableSignUp: true,
    requireEmailVerification: true,
    // Platí pro nová hesla (reset, změna); stávající kratší hesla dál fungují, přihlášení délku nekontroluje.
    minPasswordLength: 8,
    autoSignIn: false,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }) => {
      await posliEmail(sablony.resetHesla(user.email, url), { userId: user.id });
    },
    // Po resetu odkazem: žádná vynucená změna hesla a žádost správci (pokud byla) je vyřízená.
    onPasswordReset: async ({ user }) => {
      await db
        .update(schema.user)
        .set({ mustChangePassword: false, passwordResetRequestedAt: null, updatedAt: new Date() })
        .where(eq(schema.user.id, user.id));
    },
  },
  emailVerification: {
    autoSignInAfterVerification: true,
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
  plugins: [
    username({
      usernameValidator: (u) => /^[\p{L}\p{N}_.\s-]+$/u.test(u),
      usernameNormalization: (u) => u.trim().toLowerCase(),
      displayUsernameNormalization: (u) => u.trim(),
    }),
    // Mobilní appka: přihlášení tokenem v hlavičce Authorization (token z hlavičky set-auth-token).
    // requireSignature: nepodepsaný token se odmítne (jinak by si ho plugin podepsal sám).
    bearer({ requireSignature: true }),
  ],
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
