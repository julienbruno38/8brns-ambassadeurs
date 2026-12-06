"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  ["/app", "Accueil"],
  ["/app/classement", "Classement"],
  ["/app/boutique", "Boutique"],
  ["/app/evenements", "Événements"],
  ["/app/parrainage", "Parrainage"],
] as const;

export default function TabBar() {
  const path = usePathname();
  return (
    <nav className="tabbar" aria-label="Navigation">
      {TABS.map(([href, label]) => {
        const active = href === "/app" ? path === "/app" : path.startsWith(href);
        return (
          <Link key={href} href={href} className={active ? "active" : ""} aria-current={active ? "page" : undefined}>
            <span className="dot" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
