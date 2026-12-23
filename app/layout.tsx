import type { Metadata, Viewport } from "next";
import "./globals.css";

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
    <html lang="fr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Outfit:wght@300..700&family=Space+Grotesk:wght@700&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
