import type { NextConfig } from "next";
import { execSync } from "node:child_process";
import packageJson from "./package.json";

/** Verze pro /api/health: krátký git sha v okamžiku buildu, bez gitu verze z package.json. */
function verzeBuildu(): string {
  try {
    const sha = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    if (/^[0-9a-f]{7,40}$/.test(sha)) return sha;
  } catch {
    // build mimo git checkout
  }
  return packageJson.version;
}

/**
 * CSP zatím jen jako Report-Only: prohlížeč porušení hlásí do konzole, nic neblokuje.
 * 'unsafe-inline' u skriptů kvůli vloženým skriptům Next.js (bez nonce); obrázky i blob: (náhled fotky
 * před nahráním) a data: (SVG zástupné fotky). frame-ancestors v Report-Only nic nevynucuje,
 * vložení do rámu blokuje X-Frame-Options.
 * D7: Cloudflare Turnstile (skript, rámeček widgetu a jeho požadavky) z challenges.cloudflare.com.
 */
const TURNSTILE = "https://challenges.cloudflare.com";
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${TURNSTILE}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' ${TURNSTILE}`,
  `frame-src ${TURNSTILE}`,
  "media-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  // Rok, bez includeSubDomains a preload (bmq.cz má i jiné služby). Prohlížeč ji bere jen přes https.
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  // Vypnuté, co web nepoužívá. Wake Lock (režim vaření) a schránka (sdílení, nákupní seznam) zůstávají pro web sám.
  {
    key: "Permissions-Policy",
    value:
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), midi=(), browsing-topics=(), screen-wake-lock=(self), clipboard-write=(self)",
  },
  { key: "Content-Security-Policy-Report-Only", value: contentSecurityPolicy },
];

const nextConfig: NextConfig = {
  // Produkční build lze směrovat do vedlejší složky (NEXT_DIST_DIR=.next-new),
  // aby běžící aplikace nepřišla o svoje .next během buildu → nasazení bez výpadku.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  env: { RECEPTY_VERZE: verzeBuildu() },
  // Proxy ve výchozím stavu usekne tělo nad 10 MB, takže fotka těsně nad limitem
  // by skončila jako nečitelný obrázek místo 413. 12 MB nechá routě prostor odpovědět.
  experimental: {
    proxyClientMaxBodySize: "12mb",
    // Zkušební server (TEST_PORT) mezipaměť na disk neukládá: zapisoval by přes 1 GB a zahltil disk.
    turbopackFileSystemCacheForDev: !process.env.TEST_PORT,
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
