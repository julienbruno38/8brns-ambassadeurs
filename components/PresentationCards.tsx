"use client";
import { useEffect, useState } from "react";

type Amb = { id: string; first: string; last: string; handle: string; thumb: string };
const BASE = "/admin/presentation/visuel";

function useDebounced<T>(value: T, ms = 600) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

function Card({ a }: { a: Amb }) {
  const [first, setFirst] = useState(a.first);
  const [last, setLast] = useState(a.last);
  const [tagline, setTagline] = useState("");
  const [title, setTitle] = useState("Bienvenue dans la team");
  const [handle, setHandle] = useState(Boolean(a.handle));
  const params = useDebounced(new URLSearchParams({ id: a.id, first, last, tagline, title, handle: handle ? "1" : "0" }).toString());
  const caption = `Bienvenue dans la team 8BRNS, ${first} ${last} 🖤${a.handle && handle ? ` ${a.handle}` : ""}\n\n${tagline ? tagline + ".\n\n" : ""}Fiers de t'avoir avec nous. On a hâte de te voir porter le 8 sur les compètes et à l'entraînement 💪\n\n#8BRNS #team8brns`;
  return (
    <div className="card stack">
      <div className="row" style={{ gap: 12 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={a.thumb} alt="" width={56} height={56} style={{ borderRadius: 999, objectFit: "cover" }} />
        <h3>{a.first} {a.last}</h3>
      </div>
      <div className="grid2">
        <label className="field">Prénom<input value={first} onChange={(e) => setFirst(e.target.value)} /></label>
        <label className="field">Nom<input value={last} onChange={(e) => setLast(e.target.value)} /></label>
      </div>
      <label className="field">Titre<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={30} /></label>
      <label className="field">Une phrase sur lui ou elle (facultatif)<input value={tagline} onChange={(e) => setTagline(e.target.value)} maxLength={60} placeholder="ex. Athlète HYROX · Coach CrossFit" /></label>
      {a.handle ? <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={handle} onChange={(e) => setHandle(e.target.checked)} /> Afficher son compte {a.handle}</label> : <p className="tiny muted">Pas de compte Instagram renseigné.</p>}
      <div className="row" style={{ alignItems: "flex-start", gap: 12 }}>
        {(["post", "story"] as const).map((f) => (
          <div key={f} className="stack" style={{ gap: 6, width: f === "post" ? 200 : 140 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${BASE}?format=${f}&${params}`} alt={f} style={{ width: "100%", borderRadius: 8, background: "#111" }} loading="lazy" />
            <a className="btn small" href={`${BASE}?format=${f}&${params}&dl=1`}>⬇️ {f === "post" ? "Post" : "Story"}</a>
          </div>
        ))}
      </div>
      <details>
        <summary className="small" style={{ cursor: "pointer" }}>Texte du post proposé</summary>
        <textarea readOnly value={caption} style={{ width: "100%", minHeight: 150, marginTop: 8 }} onFocus={(e) => e.currentTarget.select()} />
        <button type="button" className="btn small ghost" onClick={() => navigator.clipboard?.writeText(caption)}>📋 Copier le texte</button>
      </details>
    </div>
  );
}

export function TeamCard({ people }: { people: Amb[] }) {
  const [picked, setPicked] = useState<string[]>(people.slice(0, 12).map((p) => p.id));
  const [title, setTitle] = useState("La team 8BRNS");
  const params = useDebounced(new URLSearchParams({ ids: picked.join(","), title }).toString());
  const toggle = (id: string) => setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : l.length >= 12 ? l : [...l, id]));
  return (
    <div className="card stack">
      <h3>Post « La team » (jusqu'à 12 personnes)</h3>
      <label className="field">Titre<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={24} /></label>
      <div className="row small">
        {people.map((p) => (
          <label key={p.id} className="row" style={{ gap: 4 }}><input type="checkbox" checked={picked.includes(p.id)} onChange={() => toggle(p.id)} /> {p.first} {p.last}</label>
        ))}
      </div>
      {picked.length > 0 && (
        <div className="stack" style={{ gap: 6, width: 260 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${BASE}?format=team&${params}`} alt="La team" style={{ width: "100%", borderRadius: 8, background: "#111" }} />
          <a className="btn small" href={`${BASE}?format=team&${params}&dl=1`}>⬇️ Télécharger</a>
        </div>
      )}
    </div>
  );
}

export default function PresentationCards({ people }: { people: Amb[] }) {
  return <div className="grid2" style={{ alignItems: "start" }}>{people.map((a) => <Card key={a.id} a={a} />)}</div>;
}
