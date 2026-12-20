import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import "./globals.css";

// Písmo: Atkinson Hyperlegible Next, dobře čitelné i pro starší oči (stejné jako appka).
const atkinson = Atkinson_Hyperlegible_Next({
  variable: "--font-atkinson",
  weight: ["400", "500", "600"],
  adjustFontFallback: false,
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#2a1a12",
  width: "device-width",
  initialScale: 1,
  // Stránka až k okrajům displeje (iPhone s výřezem, web přidaný na plochu). Odsazení od výřezu
  // a home indikátoru řeší proměnné --safe-* v globals.css; bez výřezu jsou 0 a nic se nemění.
  viewportFit: "cover",
};

export const metadata: Metadata = {
  // Veřejná adresa pro absolutní metadata (og:image apod.) — MUSÍ být veřejná doména,
  // ne LAN IP, jinak si sociální sítě / Discord obrázek nestáhnou.
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL ||
      process.env.BETTER_AUTH_URL ||
      "http://localhost:3010"
  ),
  title: {
    default: "Receptář: rodinná kuchařka s variacemi",
    template: "%s | Receptář",
  },
  description: "Osobní rodinný receptář s fotografiemi, variacemi receptů, poznámkami a interaktivním režimem vaření.",
  manifest: "/manifest.json",
  // iPhone, web přidaný na plochu: „default“ = světlý stavový řádek s tmavým textem nad stránkou
  // (čitelný proti krémové hlavičce). „black-translucent“ by dal bílý text přes hlavičku, nečitelné.
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Receptář",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    // 180×180 bez průhlednosti (scripts/generate-pwa-icons.ts)
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    locale: "cs_CZ",
    siteName: "Receptář",
    title: "Receptář: rodinná kuchařka s variacemi",
    description: "Osobní rodinný receptář s fotografiemi, variacemi receptů, poznámkami a interaktivním režimem vaření.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Receptář: rodinná kuchařka s variacemi",
    description: "Osobní rodinný receptář s fotografiemi, variacemi receptů, poznámkami a interaktivním režimem vaření.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="cs" className={`${atkinson.variable} h-full`}>
      <body className="min-h-full flex flex-col bg-paper text-ink font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
