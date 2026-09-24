import type { Metadata, Viewport } from "next";
import { Inter, Outfit, Shadows_Into_Light } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

const shadowsIntoLight = Shadows_Into_Light({
  variable: "--font-shadows",
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#16a34a",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.BETTER_AUTH_URL || "http://localhost:3010"),
  title: {
    default: "Receptář – Rodinná kuchařka s variacemi",
    template: "%s | Receptář",
  },
  description: "Osobní rodinný receptář s fotografiemi, variacemi na lístečcích a interaktivním režimem vaření.",
  manifest: "/manifest.json",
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
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    type: "website",
    locale: "cs_CZ",
    siteName: "Receptář",
    title: "Receptář – Rodinná kuchařka s variacemi",
    description: "Osobní rodinný receptář s fotografiemi, variacemi na lístečcích a interaktivním režimem vaření.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Receptář – Rodinná kuchařka s variacemi",
    description: "Osobní rodinný receptář s fotografiemi, variacemi na lístečcích a interaktivním režimem vaření.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="cs"
      className={`${inter.variable} ${outfit.variable} ${shadowsIntoLight.variable} h-full`}
    >
      <body className="min-h-full flex flex-col bg-[#f8fafc] text-[#0f3653] font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
