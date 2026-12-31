/**
 * Pomocné funkce pro veřejnou adresu aplikace a povolené původy (Better Auth).
 */

export function normalizeOrigin(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  try {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function hostOf(origin?: string | null): string | null {
  const normalized = normalizeOrigin(origin);
  if (!normalized) return null;
  try {
    return new URL(normalized).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Veřejná adresa aplikace: BETTER_AUTH_URL → NEXT_PUBLIC_APP_URL → fallback.
 */
export function resolveAuthBaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const candidates = [env.BETTER_AUTH_URL, env.NEXT_PUBLIC_APP_URL];
  for (const candidate of candidates) {
    const normalized = normalizeOrigin(candidate);
    if (normalized) return normalized;
  }
  return "http://localhost:3000";
}

/**
 * Doplňkové povolené původy z `TRUSTED_ORIGINS` (čárkou oddělené) + lokální vývojové adresy.
 * Veřejná doména a LAN adresa serveru patří do `TRUSTED_ORIGINS` v `.env` serveru, ne do kódu
 * (produkce: https://recepty.bmq.cz a http://192.168.10.234:3010), aby strom na serveru zůstal čistý.
 */
export function resolveTrustedOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const list: string[] = env.NODE_ENV === "production" ? [] : [
    "http://localhost:3000",
    "http://localhost:3010",
    "http://localhost:3011",
  ];

  for (const raw of (env.TRUSTED_ORIGINS ?? "").split(",")) {
    const item = raw.trim();
    if (!item) continue;
    if (item.startsWith("*.")) {
      const suffix = item.slice(1).toLowerCase();
      if (!list.includes(item.toLowerCase())) list.push(item.toLowerCase());
      if (!list.includes(suffix)) list.push(suffix);
      continue;
    }
    const normalized = normalizeOrigin(item);
    if (normalized && !list.includes(normalized)) list.push(normalized);
  }

  return list;
}

export interface CheckTrustedOriginInput {
  origin?: string | null;
  baseURL: string;
  extraOrigins?: string[];
  isDev?: boolean;
  onReject?: (origin: string, reason: string) => void;
}

/**
 * Vrací seznam povolených původů pro daný request (Better Auth `trustedOrigins`).
 */
export function checkTrustedOrigin({
  origin,
  baseURL,
  extraOrigins = [],
  isDev = false,
  onReject,
}: CheckTrustedOriginInput): string[] {
  if (!origin) return [];

  const normalized = normalizeOrigin(origin);
  if (!normalized) {
    onReject?.(origin, "nelze parsovat jako URL");
    return [];
  }

  const host = hostOf(normalized);
  if (!host) {
    onReject?.(origin, "chybí hostname");
    return [];
  }

  const explicitHosts = new Set<string>();
  const baseHost = hostOf(baseURL);
  if (baseHost) explicitHosts.add(baseHost);
  const wildcards: string[] = [];

  for (const item of extraOrigins) {
    if (item.startsWith("*.")) {
      wildcards.push(item.slice(1));
      continue;
    }
    const itemHost = hostOf(item);
    if (itemHost) explicitHosts.add(itemHost);
  }

  const isLocal = isDev && ["localhost", "127.0.0.1", "::1"].includes(host);
  const matchesHost = isDev ? explicitHosts.has(host) :
    [baseURL, ...extraOrigins].some(item => !item.startsWith("*.") && normalizeOrigin(item) === normalized);
  const matchesWildcard = (isDev || normalized === `https://${host}`) && wildcards.some((suffix) => host.endsWith(suffix));

  if (isLocal || matchesHost || matchesWildcard) {
    return [origin];
  }

  onReject?.(
    origin,
    `hostname "${host}" není mezi povolenými (${[...explicitHosts].join(", ") || "žádné"})`
  );
  return [];
}
