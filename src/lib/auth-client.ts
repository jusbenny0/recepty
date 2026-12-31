import { createAuthClient } from "better-auth/react";
import { usernameClient, twoFactorClient, inferAdditionalFields } from "better-auth/client/plugins";
import type { auth } from "./auth";

export const authClient = createAuthClient({
  baseURL:
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL || "http://localhost:3000",
  plugins: [usernameClient(), twoFactorClient(), inferAdditionalFields<typeof auth>()],
});

export const { useSession, signIn, signOut } = authClient;
