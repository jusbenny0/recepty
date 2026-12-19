import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { username } from "better-auth/plugins/username";
import { bearer } from "better-auth/plugins/bearer";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { resolveAuthBaseUrl, resolveTrustedOrigins, checkTrustedOrigin } from "@/lib/auth-origins";

const baseURL = resolveAuthBaseUrl();

const betterAuthSecret = process.env.BETTER_AUTH_SECRET;
if (!betterAuthSecret) {
  throw new Error("BETTER_AUTH_SECRET environment variable is missing.");
}

/**
 * Better Auth configuration for recepty.
 * Configured with username+password authentication only.
 * No email input in UI, no role field; only isAdmin and mustChangePassword.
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
    disableSignUp: true,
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
    additionalFields: {
      isAdmin: {
        type: "boolean",
        required: false,
        defaultValue: false,
        input: false,
      },
      mustChangePassword: {
        type: "boolean",
        required: false,
        defaultValue: true,
        input: false,
      },
    },
  },
  advanced: {
    useSecureCookies: baseURL.startsWith("https://"),
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax",
      secure: baseURL.startsWith("https://"),
    },
  },
});
