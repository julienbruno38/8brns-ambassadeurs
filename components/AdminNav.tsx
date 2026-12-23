"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon from "./Icon";

const LINKS = [
  ["/admin", "Tableau de bord", "home"],
  ["/admin/ambassadeurs", "Ambassadeurs", "users"],
  ["/admin/candidatures", "Candidatures", "inbox"],
  ["/admin/ajouter", "Ajouter un ambassadeur", "plus"],
  ["/admin/import", "Importer depuis Shopify", "download"],
  ["/admin/evenements", "Événements", "calendar"],
  ["/admin/defis", "Défis", "trophy"],
  ["/admin/presentation", "Présenter la team", "image"],
  ["/admin/message", "E-mail à la team", "mail"],
  ["/admin/reglages", "Points et réglages", "sliders"],
] as const;

export default function AdminNav({ badges }: { badges: Record<string, number> }) {
  const path = usePathname();
  return (
    <nav aria-label="Back-office">
      {LINKS.map(([href, label, icon]) => {
        const active = href === "/admin" ? path === "/admin" : path.startsWith(href);
        return (
          <Link key={href} href={href} className={active ? "active" : ""}>
            <Icon name={icon} />
            {label}
            {badges[href] ? <span className="tag">{badges[href]}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
