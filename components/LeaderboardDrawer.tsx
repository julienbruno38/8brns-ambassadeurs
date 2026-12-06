"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import LeaderBars, { type Row } from "./LeaderBars";

const KEY = "8brns-lb-day";

/** Languette « Classement » sur le côté de l'écran : ouvre le classement animé par-dessus l'app. */
export default function LeaderboardDrawer({ month, levels, myRank }: { month: Row[]; levels: Row[]; myRank?: number }) {
  const [open, setOpen] = useState(false);
  // Tant que personne n'a vendu ce mois-ci, on ouvre sur les niveaux (plus parlant).
  const monthEmpty = month.every((r) => r.pct === 0);
  const [tab, setTab] = useState<"month" | "levels">(monthEmpty ? "levels" : "month");

  // Ouverture automatique à la première visite de la journée.
  useEffect(() => {
    const today = new Date().toDateString();
    if (localStorage.getItem(KEY) !== today) {
      localStorage.setItem(KEY, today);
      const t = setTimeout(() => setOpen(true), 600);
      return () => clearTimeout(t);
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <button className="lb-tab" onClick={() => setOpen(true)} aria-label="Voir le classement">
        <span>🏆</span>
        <span className="lb-tab-text">Classement</span>
        {myRank ? <span className="lb-tab-rank">#{myRank}</span> : null}
      </button>

      {open && <div className="lb-backdrop" onClick={() => setOpen(false)} />}
      <aside className={`lb-drawer${open ? " open" : ""}`} aria-hidden={!open} role="dialog" aria-label="Classement">
        <div className="row between">
          <h2 style={{ margin: 0, color: "#fff" }}>🏆 Classement</h2>
          <button className="lb-close" onClick={() => setOpen(false)} aria-label="Fermer">✕</button>
        </div>
        <div className="lb-switch">
          <button className={tab === "month" ? "on" : ""} onClick={() => setTab("month")}>Ventes du mois</button>
          <button className={tab === "levels" ? "on" : ""} onClick={() => setTab("levels")}>Niveaux</button>
        </div>
        {open && <LeaderBars key={tab} rows={tab === "month" ? month : levels} levels={tab === "levels"} dark />}
        <Link href="/app/classement" className="btn accent" onClick={() => setOpen(false)}>Voir le classement complet</Link>
      </aside>
    </>
  );
}
