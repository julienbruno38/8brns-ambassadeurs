import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addCompetition, cheerCompetition, deleteCompetition, joinCompetition, leaveCompetition, saveResult, updateCompetition } from "./actions";

const KINDS = ["CrossFit", "HYROX", "ATHX", "Course / trail", "Haltéro / force", "Autre"];
const first = (n?: string) => (n ?? "").split(" ")[0];
const day = (d: string) => new Date(d).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });

/** Agenda de la team : qui participe à quelle compétition, encouragements, résultats. */
export default async function Agenda({ db, me, adding, added, editing, edited }: { db: SupabaseClient; me: string; adding: boolean; added: boolean; editing?: string; edited?: boolean }) {
  const today = new Date().toISOString().slice(0, 10);
  const since = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
  const { data: comps } = await db
    .from("competitions")
    .select("*, competition_entries(influencer_id, category, result, influencers(full_name)), competition_cheers(influencer_id)")
    .gte("starts_on", since)
    .order("starts_on");
  const all = (comps ?? []) as any[];
  const upcoming = all.filter((c) => c.starts_on >= today);
  const past = all.filter((c) => c.starts_on < today).reverse();
  const myPastWithoutResult = past.filter((c) => c.competition_entries.some((e: any) => e.influencer_id === me && !e.result));
  const results = past.flatMap((c) => c.competition_entries.filter((e: any) => e.result).map((e: any) => ({ c, e })));

  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="row between">
        <h3>🏋️ La team en compét</h3>
        {!adding && <Link href="/app/evenements?ajouter=1#agenda" className="btn small">+ J'y participe</Link>}
      </div>
      {added && <div className="notice">C'est dans l'agenda ! La team est prévenue 💪</div>}
      {edited && <div className="notice">Compétition mise à jour ✅</div>}

      {adding && (
        <form action={addCompetition} className="card stack" id="agenda">
          <b>Ajoute ta compétition</b>
          <label className="field">Compétition<input name="title" required placeholder="Ex. HYROX Lyon, Throwdown de Montélimar…" /></label>
          <div className="grid2">
            <label className="field">Date<input name="starts_on" type="date" required min={today} /></label>
            <label className="field">Type
              <select name="kind" defaultValue="CrossFit">{KINDS.map((k) => <option key={k}>{k}</option>)}</select>
            </label>
          </div>
          <div className="grid2">
            <label className="field">Lieu<input name="place" placeholder="Ville" /></label>
            <label className="field">Ta catégorie<input name="category" placeholder="RX, Scaled, Duo, Pro…" /></label>
          </div>
          <label className="field">Lien (facultatif)<input name="link" placeholder="Site ou page Instagram de la compét" /></label>
          <div className="row">
            <Link href="/app/evenements" className="btn ghost">Annuler</Link>
            <button className="btn" style={{ flex: 1 }}>Ajouter à l'agenda</button>
          </div>
        </form>
      )}

      {myPastWithoutResult.map((c) => (
        <form key={c.id} action={saveResult} className="card stack" style={{ gap: 8, border: "2px solid var(--accent)" }}>
          <input type="hidden" name="id" value={c.id} />
          <b>Alors, {c.title} ? 🏆</b>
          <div className="row">
            <input name="result" placeholder="Ton résultat : 3e en RX, 1h12…" style={{ flex: 1 }} />
            <button className="btn small">Partager</button>
          </div>
        </form>
      ))}

      {upcoming.length === 0 && !adding && (
        <div className="card small muted">Personne n'a encore ajouté de compétition. Tu en fais une bientôt ? Ajoute-la pour que la team te suive !</div>
      )}

      {upcoming.map((c) => {
        const entries = c.competition_entries as any[];
        const imIn = entries.some((e) => e.influencer_id === me);
        const cheered = (c.competition_cheers as any[]).some((x) => x.influencer_id === me);
        const cheers = (c.competition_cheers as any[]).length;
        const mine = c.created_by === me;
        if (mine && editing === c.id) {
          const myEntry = entries.find((e) => e.influencer_id === me);
          return (
            <form key={c.id} action={updateCompetition} className="card stack" id="agenda">
              <input type="hidden" name="id" value={c.id} />
              <b>Modifier ta compétition</b>
              <label className="field">Compétition<input name="title" required defaultValue={c.title} /></label>
              <div className="grid2">
                <label className="field">Date<input name="starts_on" type="date" required defaultValue={c.starts_on} /></label>
                <label className="field">Type
                  <select name="kind" defaultValue={c.kind ?? "Autre"}>{(KINDS.includes(c.kind) || !c.kind ? KINDS : [c.kind, ...KINDS]).map((k: string) => <option key={k}>{k}</option>)}</select>
                </label>
              </div>
              <div className="grid2">
                <label className="field">Lieu<input name="place" defaultValue={c.place ?? ""} /></label>
                <label className="field">Ta catégorie<input name="category" defaultValue={myEntry?.category ?? ""} /></label>
              </div>
              <label className="field">Lien (facultatif)<input name="link" defaultValue={c.link ?? ""} /></label>
              <div className="row">
                <Link href="/app/evenements" className="btn ghost">Annuler</Link>
                <button className="btn" style={{ flex: 1 }}>Enregistrer</button>
              </div>
              {!c.event_id && (
                <button formAction={deleteCompetition} className="btn ghost small" style={{ alignSelf: "flex-start", color: "var(--bad)", borderColor: "var(--bad)" }}>
                  Supprimer de l'agenda (compét annulée)
                </button>
              )}
            </form>
          );
        }
        return (
          <div key={c.id} className="card stack" style={{ gap: 8 }}>
            <div className="tiny muted" style={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: 1 }}>
              {day(c.starts_on)}{c.place ? ` · ${c.place}` : ""}{c.kind ? ` · ${c.kind}` : ""}
            </div>
            <div className="row between">
              <h3 style={{ margin: 0 }}>{c.title}</h3>
              <span className="row" style={{ gap: 6 }}>
                {c.event_id && <span className="tag ok">Soutenu par 8BRNS</span>}
                {mine && <Link href={`/app/evenements?modifier=${c.id}#agenda`} className="btn ghost small">✏️ Modifier</Link>}
              </span>
            </div>
            <div className="small">
              {entries.map((e, i) => (
                <span key={e.influencer_id}>
                  {i > 0 ? ", " : ""}<b>{first(e.influencers?.full_name)}</b>{e.category ? ` (${e.category})` : ""}
                </span>
              ))}
            </div>
            {c.link && <a className="small" href={c.link} target="_blank" rel="noreferrer">Voir la compétition ↗</a>}
            <div className="row">
              <form action={cheerCompetition}>
                <input type="hidden" name="id" value={c.id} />
                <button className={`btn small ${cheered ? "accent" : "ghost"}`}>💪 {cheers > 0 ? cheers : ""} {cheered ? "Encouragé" : "Allez !"}</button>
              </form>
              {imIn ? (
                <form action={leaveCompetition}><input type="hidden" name="id" value={c.id} /><button className="btn ghost small">Je n'y vais plus</button></form>
              ) : (
                <form action={joinCompetition}><input type="hidden" name="id" value={c.id} /><button className="btn small">J'y vais aussi</button></form>
              )}
            </div>
          </div>
        );
      })}

      {results.length > 0 && (
        <div className="card stack" style={{ gap: 6 }}>
          <b>Derniers résultats 🏆</b>
          {results.slice(0, 8).map(({ c, e }) => (
            <div key={c.id + e.influencer_id} className="small">
              <b>{first(e.influencers?.full_name)}</b> · {c.title} : {e.result}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
