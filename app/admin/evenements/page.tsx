import { requireAdmin } from "@/lib/auth";
import { date, eur, fmt } from "@/lib/format";
import { closeEvent, createEvent, decideApplication, decideProposal, markAttended, supportCompetition } from "./actions";

function SupportFields({ defaultSupport }: { defaultSupport?: string }) {
  return (
    <>
      <select name="support" defaultValue={defaultSupport ?? "Points uniquement"} aria-label="Prise en charge">
        <option>Points uniquement</option>
        <option>Inscription</option>
        <option>Inscription + hôtel</option>
        <option>Hôtel</option>
      </select>
      <input name="support_cost" inputMode="decimal" placeholder="Coût payé (€)" style={{ width: 130 }} aria-label="Coût payé en euros" />
      <input name="points" inputMode="numeric" placeholder="Points offerts" style={{ width: 120 }} aria-label="Points offerts" />
    </>
  );
}

export default async function EvenementsAdmin() {
  const { db } = await requireAdmin();
  const [{ data: events }, { data: apps }, { data: proposals }] = await Promise.all([
    db.from("events").select("*").order("starts_on", { ascending: false }).limit(30),
    db.from("event_applications").select("*, influencers(full_name, instagram, followers, total_sales)").order("created_at"),
    db.from("event_proposals").select("*, influencers(full_name, instagram)").eq("status", "pending").order("created_at"),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const { data: comps } = await db
    .from("competitions")
    .select("*, competition_entries(category, result, influencers(full_name, code)), competition_cheers(influencer_id)")
    .gte("starts_on", new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10))
    .order("starts_on");

  return (
    <>
      <h1>Événements</h1>

      {(proposals ?? []).length > 0 && (
        <div className="card stack">
          <h3>Propositions des influenceurs</h3>
          {(proposals ?? []).map((p: any) => (
            <div key={p.id} className="stack" style={{ gap: 8, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
              <div>
                <b>{p.title} · {date(p.starts_on)}{p.place ? ` · ${p.place}` : ""}</b>
                <div className="small muted">
                  Proposé par {p.influencers?.full_name} {p.influencers?.instagram} · demande : {p.ask || "non précisée"}
                  {p.cost_estimate ? ` · ${eur(Number(p.cost_estimate))}` : ""}
                </div>
                {p.why && <div className="small">{p.why}</div>}
                {p.link && <a className="small" href={p.link} target="_blank" rel="noreferrer">{p.link}</a>}
              </div>
              <div className="row">
                <form action={decideProposal} className="row">
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="decision" value="accept" />
                  <SupportFields />
                  <button className="btn">Accepter</button>
                </form>
                <form action={decideProposal}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="decision" value="refuse" /><button className="btn ghost">Refuser</button></form>
              </div>
            </div>
          ))}
        </div>
      )}


      <div className="card stack">
        <h3>🏋️ Agenda de la team</h3>
        <p className="small muted">Les compétitions où vont tes ambassadeurs. « Soutenir » la transforme en événement 8BRNS : toute la team est prévenue et peut postuler.</p>
        {(comps ?? []).length === 0 ? <div className="small muted">Aucune compétition ajoutée pour le moment.</div> : (
          <div className="scroll">
            <table>
              <thead><tr><th>Date</th><th>Compétition</th><th>Ambassadeurs</th><th>💪</th><th></th></tr></thead>
              <tbody>
                {(comps ?? []).map((c: any) => (
                  <tr key={c.id} style={c.starts_on < today ? { opacity: 0.6 } : undefined}>
                    <td>{date(c.starts_on)}</td>
                    <td><b>{c.title}</b><div className="tiny muted">{[c.kind, c.place].filter(Boolean).join(" · ")}</div>{c.link && <a className="tiny" href={c.link} target="_blank" rel="noreferrer">lien</a>}</td>
                    <td className="small">{c.competition_entries.map((e: any) => `${e.influencers?.full_name ?? ""}${e.category ? ` (${e.category})` : ""}${e.result ? ` : ${e.result}` : ""}`).join(", ")}</td>
                    <td>{c.competition_cheers.length}</td>
                    <td>
                      {c.event_id ? <span className="tag ok">Soutenu</span> : c.starts_on >= today ? (
                        <form action={supportCompetition} className="row">
                          <input type="hidden" name="id" value={c.id} />
                          <input name="offer" placeholder="Ce que tu offres" style={{ width: 150 }} aria-label="Ce que tu offres" />
                          <button className="btn small">Soutenir</button>
                        </form>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <details className="card">
        <summary style={{ fontWeight: 700, cursor: "pointer" }}>+ Créer un événement</summary>
        <form action={createEvent} className="stack" style={{ marginTop: 14, maxWidth: 640 }}>
          <label className="field">Nom<input name="title" required placeholder="HYROX Paris" /></label>
          <div className="grid2">
            <label className="field">Date<input name="starts_on" type="date" required /></label>
            <label className="field">Type<input name="kind" placeholder="CrossFit, HYROX, ATHX, salon…" /></label>
            <label className="field">Lieu<input name="place" /></label>
            <label className="field">Places<input name="spots" inputMode="numeric" /></label>
          </div>
          <label className="field">Lien<input name="link" type="url" /></label>
          <label className="field">Prise en charge possible<input name="offer" placeholder="Inscription + 300 pts" /></label>
          <label className="field">Consignes<textarea name="instructions" placeholder="Porter la marque, publier 3 stories…" /></label>
          <label className="row small"><input type="checkbox" name="notify" defaultChecked /> Prévenir tous les ambassadeurs par notification</label>
          <button className="btn">Publier l'événement</button>
        </form>
      </details>

      {(events ?? []).map((e: any) => {
        const list = (apps ?? []).filter((a: any) => a.event_id === e.id);
        const picked = list.filter((a: any) => ["accepted", "attended"].includes(a.status)).length;
        return (
          <div key={e.id} className="card stack">
            <div className="row between">
              <div>
                <h3>{e.title}</h3>
                <div className="small muted">
                  {date(e.starts_on)}{e.place ? ` · ${e.place}` : ""}{e.kind ? ` · ${e.kind}` : ""} · {picked}{e.spots ? ` / ${e.spots}` : ""} sélectionné(s)
                  {e.status === "closed" ? " · fermé" : ""}
                </div>
              </div>
              {e.status === "open" && <form action={closeEvent}><input type="hidden" name="id" value={e.id} /><button className="btn ghost small">Fermer les candidatures</button></form>}
            </div>
            {list.length === 0 ? <div className="small muted">Aucune candidature.</div> : (
              <div className="scroll">
                <table>
                  <thead><tr><th>Candidat</th><th>Abonnés</th><th>CA généré</th><th>Demande</th><th>Décision</th></tr></thead>
                  <tbody>
                    {list.map((a: any) => (
                      <tr key={a.id}>
                        <td><b>{a.influencers?.full_name}</b><div className="tiny muted">{a.influencers?.instagram}</div></td>
                        <td>{a.influencers?.followers ? fmt(a.influencers.followers) : "–"}</td>
                        <td>{eur(Number(a.influencers?.total_sales ?? 0))}</td>
                        <td>{a.ask || "–"}{a.already_going ? " · y va déjà" : ""}</td>
                        <td>
                          {a.status === "pending" ? (
                            <div className="row">
                              <form action={decideApplication} className="row">
                                <input type="hidden" name="id" value={a.id} /><input type="hidden" name="decision" value="accept" />
                                <SupportFields />
                                <button className="btn small">Sélectionner</button>
                              </form>
                              <form action={decideApplication}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="decision" value="refuse" /><button className="btn ghost small">Refuser</button></form>
                            </div>
                          ) : a.status === "accepted" ? (
                            <div className="row">
                              <span className="small">{a.support} · {eur(Number(a.support_cost))}{a.points ? ` · ${a.points} pts` : ""}</span>
                              <form action={markAttended}><input type="hidden" name="id" value={a.id} /><button className="btn small accent">Présence validée</button></form>
                            </div>
                          ) : (
                            <span className={`tag ${a.status === "attended" ? "ok" : "bad"}`}>{a.status === "attended" ? "Présent·e, points crédités" : "Refusé"}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
