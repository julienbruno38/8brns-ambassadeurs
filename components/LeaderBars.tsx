"use client";
import { useEffect, useState } from "react";

export type Row = { id: string; rank: number; name: string; initial: string; level: "bronze" | "argent" | "or"; pct: number; label: string; hint?: string; photo?: string; me: boolean };

const MEDAL: Record<number, string> = { 1: "🥇", 2: "🥈", 3: "🥉" };
const LEVEL: Record<Row["level"], { label: string; color: string; text: string }> = {
  bronze: { label: "Bronze", color: "#C98B5A", text: "#A8642F" },
  argent: { label: "Argent", color: "#B8BEC6", text: "#6F7882" },
  or: { label: "Or", color: "#E8C15A", text: "#B8901A" },
};

/** Lignes du classement qui se remplissent l'une après l'autre, du premier au dernier. */
export default function LeaderBars({ rows, levels = false, dark = false }: { rows: Row[]; levels?: boolean; dark?: boolean }) {
  const [go, setGo] = useState(false);
  useEffect(() => {
    setGo(false);
    const t = setTimeout(() => setGo(true), 80);
    return () => clearTimeout(t);
  }, [rows]);

  if (rows.length === 0) return <div className="small muted">Personne au classement pour l'instant.</div>;

  return (
    <div className="lb">
      {rows.map((r, i) => (
        <div key={r.id} className={`lb-row${r.me ? " me" : ""}${dark ? " dark" : ""}`} style={{ animationDelay: `${i * 70}ms` }}>
          <div className="lb-rank">{MEDAL[r.rank] ?? r.rank}</div>
          {r.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="lb-avatar" src={r.photo} alt="" style={{ objectFit: "cover", border: `2px solid ${LEVEL[r.level].color}` }} />
          ) : (
            <div className="lb-avatar" style={{ background: LEVEL[r.level].color }}>{r.initial}</div>
          )}
          <div className="lb-main">
            <div className="lb-top">
              <span className="lb-name">{r.name}{r.me ? " (toi)" : ""}{r.rank === 1 ? " 👑" : ""}</span>
              <span className="lb-label" style={levels ? { fontSize: 12, fontWeight: 600, opacity: 0.8 } : undefined}>{r.label}</span>
            </div>
            <div className="lb-track">
              {levels && <><i style={{ left: "33.3%" }} /><i style={{ left: "66.6%" }} /></>}
              <div
                className={`lb-fill${r.rank === 1 ? " first" : ""}`}
                style={{ width: go ? `${r.pct}%` : "0%", transitionDelay: `${150 + i * 90}ms` }}
              />
            </div>
            <div className="lb-level" style={{ color: dark ? LEVEL[r.level].color : LEVEL[r.level].text }}>{LEVEL[r.level].label}</div>
          </div>
        </div>
      ))}
      {levels && <div className="tiny muted lb-legend">Bronze → Argent → Or : la barre avance avec toutes tes ventes depuis le début (nombre de ventes estimé d'après ton panier moyen).</div>}
    </div>
  );
}
