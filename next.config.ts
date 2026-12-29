import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: { remotePatterns: [{ protocol: "https", hostname: "cdn.shopify.com" }] },
  // Captures d'écran des défis (déjà réduites sur le téléphone, mais on garde de la marge).
  // Polices et logo lus au rendu des visuels « Présenter la team ».
  outputFileTracingIncludes: { "/admin/presentation/visuel": ["./assets/**/*"], "/admin/ambassadeurs/pdf": ["./assets/**/*"] },
  // Un écran déjà ouvert se réaffiche tout de suite pendant 30 s ; une vente ou une action le remet à jour aussitôt.
  experimental: { staleTimes: { dynamic: 30 }, serverActions: { bodySizeLimit: "4mb" } },
};

export default nextConfig;
