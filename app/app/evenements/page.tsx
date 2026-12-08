import Link from "next/link";
import { requireInfluencer } from "@/lib/auth";
import { date } from "@/lib/format";
import { applyToEvent, proposeEvent } from "./actions";
import Agenda from "./Agenda";

const STATUS: Record<string, string> = { pending: "Candidature envoyée", accepted: "Accepté·e", refused: "Pas retenu·e cette fois", attended: "Présence validée" };

export default async function Evenements({ searchParams }: { searchParams: Promise<{ proposer?: string; propose?: string; ajouter?: string; ajoute?: string; modifier?: string; modifie?: string }> }) {
  const { proposer, propose, ajouter, ajoute, modifier, modifie } = await searchParams;
  const { inf, db } = await requireInfluencer();
  const today = new Date().toISOString().slice(0, 10);
  const [{ data: events }, { data: apps }, { data: props }] = await Promise.all([
    db.from("events").select("*").eq("status", "open").gte("starts_on", today).order("starts_on"),
    db.from("event_applications").select("*").eq("influencer_id", inf.id),
    db.from("event_proposals").select("*").eq("influencer_id", inf.id).order("created_at", { ascending: false }).limit(5),
  ]);

  return (
    <div className="stack">
      <h2>Événements</h2>
      <Agenda db={db} me={inf.id} adding={!!ajouter} added={!!ajoute} editing={modifier} edited={!!modifie} />

      <h3 style={{ marginTop: 8 }}>🎟️ Événements 8BRNS</h3>
      <p className="small muted">Postule pour représenter 8BRNS, ou demande à la marque de te soutenir sur une compétition (inscription, hôtel, points…).</p>
      {propose && <div className="notice">Proposition envoyée. La marque te répond dans l'app.</div>}

      {proposer ? (
        <form action={proposeEvent} className="card stack">
          <h3>Proposer un événement</h3>
          <label className="field">Événement<input name="title" required placeholder="Ex. Throwdown CrossFit de Grenoble" /></label>
          <div className="grid2">
            <label className="field">Date<input name="starts_on" type="date" required /></label>
            <label className="field">Lieu<input name="place" /></label>
          </div>
          <label className="field">Lien<input name="link" type="url" placeholder="https://" /></label>
          <label className="field">Ce que tu demandes<input name="ask" placeholder="Inscription, hôtel, points…" /></label>
          <label className="field">Coût estimé (€)<input name="cost_estimate" inputMode="decimal" /></label>
          <label className="field">Pourquoi c'est intéressant pour la marque<textarea name="why" placeholder="Nombre de participants, ton résultat, ton audience…" /></label>
          <div className="row">
            <Link href="/app/evenements" className="btn ghost">Annuler</Link>
            <button className="btn" style={{ flex: 1 }}>Envoyer à la marque</button>
          </div>
        </form>
      ) : (
        <Link href="/app/evenements?proposer=1" className="btn ghost" style={{ borderStyle: "dashed", borderWidth: 2 }}>+ Demander un soutien à la marque</Link>
      )}

      {(events ?? []).length === 0 && <div className="card muted small">Aucun événement publié pour le moment.</div>}
      {(events ?? []).map((e: any) => {
        const app = (apps ?? []).find((a: any) => a.event_id === e.id);
        return (
          <div key={e.id} className="card stack" style={{ gap: 8 }}>
            <div className="tiny muted" style={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: 1 }}>{date(e.starts_on)}{e.place ? ` · ${e.place}` : ""}{e.kind ? ` · ${e.kind}` : ""}</div>
            <h3>{e.title}</h3>
            {e.offer && <div className="small">Prise en charge possible : {e.offer}</div>}
            {e.instructions && <div className="small muted">{e.instructions}</div>}
            {e.spots && <div className="small muted">{e.spots} places</div>}
            {app ? (
              <div className="stack" style={{ gap: 4 }}>
                <span className={`tag ${app.status === "refused" ? "bad" : app.status === "pending" ? "" : "ok"}`}>{STATUS[app.status]}</span>
                {app.support && <div className="small">Prise en charge : {app.support}{app.points ? ` + ${app.points} pts` : ""}</div>}
              </div>
            ) : (
              <form action={applyToEvent} className="stack" style={{ gap: 8 }}>
                <input type="hidden" name="event_id" value={e.id} />
                <input name="ask" placeholder="Ce dont tu as besoin (inscription, hôtel…)" />
                <label className="row small"><input type="checkbox" name="already_going" /> J'y vais de toute façon</label>
                <button className="btn">Je veux y aller</button>
              </form>
            )}
          </div>
        );
      })}

      {(props ?? []).length > 0 && (
        <>
          <h3>Mes propositions</h3>
          <div className="card list" style={{ paddingTop: 4, paddingBottom: 4 }}>
            {(props ?? []).map((p: any) => (
              <div key={p.id} className="row between">
                <span>{p.title} · {date(p.starts_on)}</span>
                <span className={`tag ${p.status === "accepted" ? "ok" : p.status === "refused" ? "bad" : ""}`}>
                  {p.status === "accepted" ? "Acceptée" : p.status === "refused" ? "Refusée" : "En attente"}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
