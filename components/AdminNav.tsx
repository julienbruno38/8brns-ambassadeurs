"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/admin", "Tableau de bord"],
  ["/admin/ambassadeurs", "Ambassadeurs"],
  ["/admin/candidatures", "Candidatures"],
  ["/admin/ajouter", "Ajouter un ambassadeur"],
  ["/admin/import", "Importer depuis Shopify"],
  ["/admin/evenements", "Événements"],
  ["/admin/defis", "Défis"],
  ["/admin/presentation", "Présenter la team"],
  ["/admin/message", "E-mail à la team"],
  ["/admin/reglages", "Points et réglages"],
] as const;

export default function AdminNav({ badges }: { badges: Record<string, number> }) {
  const path = usePathname();
  return (
    <nav className="stack" style={{ gap: 4 }} aria-label="Back-office">
      {LINKS.map(([href, label]) => {
        const active = href === "/admin" ? path === "/admin" : path.startsWith(href);
        return (
          <Link key={href} href={href} className={active ? "active" : ""} style={{ justifyContent: "space-between" }}>
            {label}
            {badges[href] ? <span className="tag" style={{ background: active ? "#111" : "#333", color: "#fff" }}>{badges[href]}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
