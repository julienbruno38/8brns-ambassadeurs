import type { Metadata, Viewport } from "next";
import { Outfit, Space_Grotesk } from "next/font/google";
import "./globals.css";

// Polices servies par l'app elle-même : plus d'attente de Google avant le premier affichage.
const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit" });
const grotesk = Space_Grotesk({ subsets: ["latin"], weight: "700", variable: "--font-grotesk", preload: false });

export const metadata: Metadata = {
  title: "8BRNS Ambassadeurs",
  description: "Ton code, tes points, tes vêtements.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "8BRNS", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#4A3420", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${outfit.variable} ${grotesk.variable}`}>
      <body>{children}</body>
    </html>
  );
}
