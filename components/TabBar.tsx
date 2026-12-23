"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon from "./Icon";

const TABS = [
  ["/app", "Accueil", "home"],
  ["/app/classement", "Classement", "trophy"],
  ["/app/boutique", "Boutique", "bag"],
  ["/app/evenements", "Événements", "calendar"],
  ["/app/parrainage", "Parrainage", "users"],
] as const;

export default function TabBar() {
  const path = usePathname();
  return (
    <nav className="tabbar" aria-label="Navigation">
      {TABS.map(([href, label, icon]) => {
        const active = href === "/app" ? path === "/app" : path.startsWith(href);
        return (
          <Link key={href} href={href} className={active ? "active" : ""} aria-current={active ? "page" : undefined}>
            <Icon name={icon} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
