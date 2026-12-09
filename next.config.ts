import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Produkční build lze směrovat do vedlejší složky (NEXT_DIST_DIR=.next-new),
  // aby běžící aplikace nepřišla o svoje .next během buildu → nasazení bez výpadku.
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
