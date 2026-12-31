import { NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { auth } from "@/lib/auth";
import { bezpecnyNavrat } from "@/lib/navrat";
import { checkTrustedOrigin, resolveAuthBaseUrl, resolveTrustedOrigins } from "@/lib/auth-origins";

const MENICI_METODY = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Next.js 16 Proxy for recepty (F10 - Mandatory Login):
 * - Blocks anonymous users across all routes:
 *   (výjimky: /api/auth/*, /s/*, /zapomenute-heslo, /api/zapomenute-heslo, /overeno, /reset-hesla, /api/health, /pozvanka/<token>,
 *   /podminky, /soukromi, /registrace)
 *   - /api/* returns 401 Unauthorized (except /api/auth/*)
 *   - Pages redirect to /login with ?redirect=...
 * - Authenticated users with mustChangePassword are redirected to /set-password
 * - Authenticated users visiting /login are redirected to /recepty
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const sessionCookie = getSessionCookie(request);
  // Mobilní appka posílá token v hlavičce Authorization (plugin bearer v auth.ts), ne cookie.
  const hasBearer = /^Bearer\s+\S+/i.test(request.headers.get("authorization") ?? "");

  // 1. Auth endpoints: always allowed
  if (pathname === "/api/auth" || pathname.startsWith("/api/auth/")) {
    return NextResponse.next();
  }

  // 1b. Veřejné sdílené recepty (plán 5.8): /s/<token> a /s/<token>/foto bez přihlášení.
  // Nic jiného se neotevírá; API dál vyžaduje přihlášení.
  if (pathname.startsWith("/s/")) {
    const res = NextResponse.next();
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    res.headers.set("Referrer-Policy", "no-referrer");
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  }

  // 1c. Zapomenuté heslo: stránka a její jediný endpoint bez přihlášení (přesná shoda cest).
  if (pathname === "/zapomenute-heslo" || pathname === "/api/zapomenute-heslo") {
    return NextResponse.next();
  }

  // 1c'. D4: potvrzení e-mailu a nové heslo z e-mailu, bez přihlášení (přesná shoda cest). Token je v adrese:
  // bez Referer na cizí weby a bez ukládání do cache.
  if (pathname === "/overeno" || pathname === "/reset-hesla") {
    const res = NextResponse.next();
    res.headers.set("Referrer-Policy", "no-referrer");
    res.headers.set("Cache-Control", "private, no-store");
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    return res;
  }

  // 1c''. D5: pozvánka do skupiny /pozvanka/<token> (jen stránka, GET nic nemění). Bez přihlášení ukáže, ať se přihlásíte.
  // Token je v adrese: bez Referer, bez cache, bez indexování. API přijetí (/api/pozvanky/…) dál vyžaduje přihlášení.
  if (/^\/pozvanka\/[A-Za-z0-9_-]{1,64}$/.test(pathname)) {
    const res = NextResponse.next();
    res.headers.set("Referrer-Policy", "no-referrer");
    res.headers.set("Cache-Control", "private, no-store");
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    return res;
  }

  // 1c'''. D6: podmínky používání a ochrana soukromí, veřejné texty (přesná shoda cest). Přihlášenému se ukážou stejně.
  // D7: stránka registrace (sama ukáže „není otevřená“, když je vypínač vypnutý; přihlášeného pošle na /recepty).
  if (pathname === "/podminky" || pathname === "/soukromi" || pathname === "/registrace") {
    return NextResponse.next();
  }

  // Webhook platební brány: bez přihlášení a bez Origin, ověřuje se podpisem (přesná shoda cesty).
  if (pathname === "/api/platby/webhook") {
    return NextResponse.next();
  }

  // 1d. Kontrola dostupnosti (D3): /api/health bez přihlášení, přesná shoda cesty. Vrací jen ok/db/verze.
  if (pathname === "/api/health") {
    return NextResponse.next();
  }

  // 2. Login page (?navrat=/pozvanka/<token> z pozvánky: bez Referer a cache, token je v adrese)
  if (pathname === "/login") {
    const navrat = bezpecnyNavrat(request.nextUrl.searchParams.get("navrat"));
    if (sessionCookie) {
      try {
        const session = await auth.api.getSession({
          headers: request.headers,
        });

        if (session?.user) {
          if ((session.user as { mustChangePassword?: boolean })?.mustChangePassword) {
            return NextResponse.redirect(new URL("/set-password", request.url));
          }
          return NextResponse.redirect(new URL(navrat ?? "/recepty", request.url));
        }
      } catch (err) {
        console.error("[proxy] Error checking session on /login:", err);
      }
    }
    const res = NextResponse.next();
    if (navrat) {
      res.headers.set("Referrer-Policy", "no-referrer");
      res.headers.set("Cache-Control", "private, no-store");
    }
    return res;
  }

  // 3. Set-password page
  if (pathname === "/set-password") {
    if (!sessionCookie) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    return NextResponse.next();
  }

  // Helper to build redirect URL
  const getLoginRedirect = () => {
    const login = new URL("/login", request.url);
    const cil = pathname === "/ucet" ? "/nastaveni" : pathname;
    const navrat = bezpecnyNavrat(cil.startsWith("/nastaveni") ? cil + request.nextUrl.search : cil);
    if (navrat) login.searchParams.set("navrat", navrat);
    const res = NextResponse.redirect(login);
    if (login.search) res.headers.set("Referrer-Policy", "no-referrer");
    return res;
  };

  // 4. Any API request (/api/* including /api/photos/*, /api/recipes/*, etc.)
  if (pathname.startsWith("/api/")) {
    if (!sessionCookie && !hasBearer) {
      return NextResponse.json(
        { error: "Vyžadováno přihlášení (Unauthorized)" },
        { status: 401 }
      );
    }

    // D7 (kap. 5.4): požadavek s cookie, který něco mění, musí přijít z vlastního webu (hlavička Origin).
    // Appka posílá bearer token (cookie nemá, CSRF se jí netýká), /api/auth/* hlídá Better Auth sám (výše).
    if (!hasBearer && MENICI_METODY.has(request.method)) {
      const povolen = checkTrustedOrigin({
        origin: request.headers.get("origin"),
        baseURL: resolveAuthBaseUrl(),
        extraOrigins: resolveTrustedOrigins(),
        isDev: process.env.NODE_ENV !== "production",
      });
      if (povolen.length === 0) {
        return NextResponse.json({ error: "Požadavek nepřišel z Receptáře", code: "ORIGIN" }, { status: 403 });
      }
    }

    try {
      const session = await auth.api.getSession({
        headers: request.headers,
      });

      if (!session?.user) {
        return NextResponse.json(
          { error: "Vyžadováno přihlášení (Unauthorized)" },
          { status: 401 }
        );
      }

      if ((session.user as { mustChangePassword?: boolean })?.mustChangePassword) {
        return NextResponse.json(
          { error: "Vyžadována změna hesla" },
          { status: 403 }
        );
      }
    } catch {
      return NextResponse.json(
        { error: "Vyžadováno přihlášení (Unauthorized)" },
        { status: 401 }
      );
    }

    return NextResponse.next();
  }

  // 5. All application pages (/, /recepty, /recepty/*, /admin, etc.)
  if (!sessionCookie) {
    return getLoginRedirect();
  }

  try {
    const session = await auth.api.getSession({
      headers: request.headers,
    });

    if (!session?.user) {
      return getLoginRedirect();
    }

    if ((session.user as { mustChangePassword?: boolean })?.mustChangePassword) {
      return NextResponse.redirect(new URL("/set-password", request.url));
    }
  } catch (err) {
    console.error("[proxy] Error verifying session:", err);
    return getLoginRedirect();
  }

  const res = NextResponse.next();
  if (pathname.startsWith("/sekce-pozvanka/")) {
    res.headers.set("Referrer-Policy", "no-referrer");
    res.headers.set("Cache-Control", "private, no-store");
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return res;
}

export default proxy;
export const middleware = proxy;

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.json|icons/|apple-touch-icon.png|opengraph-image.png|twitter-image.png).*)",
  ],
};
