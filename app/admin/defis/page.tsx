import { requireAdmin } from "@/lib/auth";
import { parseProof, signedProofUrls } from "@/lib/proofs";
import { addChallengePack, createChallenge, reviewProof, testChallengeNotification, toggleChallenge } from "./actions";
import { CHALLENGE_PACKS } from "@/lib/challengePacks";

const METRICS: Record<string, string> = {
  profile_complete: "Profil complet",
  first_sale: "Première vente",
  sales_count: "Nombre de ventes",
  weekend_sale: "Vente le week-end",
  basket_over: "Panier client au-dessus de (€)",
  distinct_customers: "Clients différents",
  referrals: "Filleuls acceptés",
  sales_amount: "CA cumulé (€)",
  rank_top: "Classement du mois (top N)",
  events: "Participations à des événements",
  manual: "Preuve validée par la marque",
};
const PERIODS: Record<string, string> = { once: "Une fois", week: "Chaque semaine", month: "Chaque mois", cumul: "Cumul" };

export default async function Defis({ searchParams }: { searchParams: Promise<{ test?: string; serie?: string }> }) {
  const { test, serie } = await searchParams;
  const { db } = await requireAdmin();
  const [{ data: challenges }, { data: completions }, { data: proofs }] = await Promise.all([
    db.from("challenges").select("*").order("size", { ascending: false }).order("sort"),
    db.from("challenge_completions").select("challenge_id, status"),
    db.from("challenge_completions").select("*, challenges(title, reward_points), influencers(full_name, instagram)").eq("status", "submitted").order("created_at"),
  ]);

  // Captures envoyées : liens temporaires pour les afficher ici.
  const shown = await Promise.all(
    (proofs ?? []).map(async (p: any) => {
      const { links, files } = parseProof(p.proof_url);
      return { ...p, links, images: await signedProofUrls(db, files) };
    })
  );

  return (
    <>
      <h1>Défis</h1>
      {test === "ok" && <div className="notice">📱 Notification de test envoyée sur ton téléphone.</div>}
      {test === "pasabonne" && <div className="error">Ton compte de test n'a pas encore activé les notifications : ouvre l'app ambassadeur sur ton téléphone (installée sur l'écran d'accueil), connecte-toi avec ton compte JULIEN10 et accepte les notifications, puis réessaie.</div>}
      {serie !== undefined && <div className="notice">{Number(serie) > 0 ? `✅ ${serie} défis ajoutés, ils sont visibles dans l'app.` : "Ces défis étaient déjà dans l'app."}</div>}
      {CHALLENGE_PACKS.map((p) => {
        const have = new Set((challenges ?? []).map((c: any) => c.title.toLowerCase()));
        const missing = p.challenges.filter((c) => !have.has(c.title.toLowerCase()));
        if (missing.length === 0) return null;
        return (
          <div key={p.key} className="card stack" style={{ border: "2px solid var(--accent)" }}>
            <h3>✨ Série prête : {p.title}</h3>
            <p className="small muted">{p.intro}</p>
            <div className="list small">
              {missing.map((c) => (
                <div key={c.title} className="row between"><span><strong>{c.title}</strong> <span className="muted">· {c.description}</span></span><span className="tag">+{c.reward_points} pts</span></div>
              ))}
            </div>
            <form action={addChallengePack} className="row">
              <input type="hidden" name="pack" value={p.key} />
              <label className="row small" style={{ gap: 6 }}><input type="checkbox" name="notify" defaultChecked /> 🔔 Prévenir la team (une seule notification)</label>
              <button className="btn accent">Ajouter ces {missing.length} défis</button>
            </form>
          </div>
        );
      })}
      {test === "aucun" && <div className="error">Aucun compte ambassadeur de test trouvé (JULIEN10).</div>}
      <p className="muted">Beaucoup de petits défis faciles, plus quelques grands. Les défis de ventes se valident tout seuls ; ceux avec preuve attendent votre validation.</p>

      {(proofs ?? []).length > 0 && (
        <div className="card stack">
          <h3>{proofs!.length} preuve(s) à valider</h3>
          {shown.map((p: any) => (
            <div key={p.id} className="row between" style={{ borderTop: "1px solid #ECE8E0", paddingTop: 10 }}>
              <div>
                <b>{p.influencers?.full_name}</b> {p.influencers?.instagram} · {p.challenges?.title} (+{p.challenges?.reward_points} pts)
                {p.links.map((l: string) => <div key={l}><a className="small" href={l} target="_blank" rel="noreferrer">{l}</a></div>)}
                {p.images.length > 0 && (
                  <div className="row" style={{ gap: 8, marginTop: 6 }}>
                    {p.images.map((src: string, i: number) => (
                      <a key={i} href={src} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt={`Capture ${i + 1}`} style={{ width: 90, height: 120, objectFit: "cover", borderRadius: 8, border: "1px solid #ECE8E0" }} />
                      </a>
                    ))}
                  </div>
                )}
              </div>
              <div className="row">
                <form action={reviewProof}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="decision" value="refuse" /><button className="btn ghost small">Refuser</button></form>
                <form action={reviewProof}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="decision" value="accept" /><button className="btn small accent">Valider</button></form>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="card scroll" style={{ padding: 0 }}>
        <table>
          <thead><tr><th>Défi</th><th>Type</th><th>Mesure</th><th>Objectif</th><th>Période</th><th>Récompense</th><th>Réussi</th><th></th></tr></thead>
          <tbody>
            {(challenges ?? []).map((c: any) => (
              <tr key={c.id} style={{ opacity: c.active ? 1 : 0.5 }}>
                <td><b>{c.title}</b>{c.description && <div className="tiny muted">{c.description}</div>}</td>
                <td>{c.size === "grand" ? "Grand" : "Petit"}</td>
                <td>{METRICS[c.metric]}</td>
                <td>{c.target}</td>
                <td>{PERIODS[c.period]}</td>
                <td>{c.reward_text || `${c.reward_points} pts`}</td>
                <td>{(completions ?? []).filter((x: any) => x.challenge_id === c.id && x.status === "done").length} fois</td>
                <td>
                  <form action={toggleChallenge}>
                    <input type="hidden" name="id" value={c.id} /><input type="hidden" name="active" value={String(!c.active)} />
                    <button className="btn ghost small">{c.active ? "Désactiver" : "Activer"}</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <details className="card">
        <summary style={{ fontWeight: 700, cursor: "pointer" }}>+ Créer un défi</summary>
        <form action={createChallenge} className="stack" style={{ marginTop: 14, maxWidth: 640 }}>
          <label className="field">Titre<input name="title" required placeholder="2 ventes un dimanche" /></label>
          <label className="field">Description (facultatif)<input name="description" /></label>
          <div className="grid2">
            <label className="field">Type<select name="size"><option value="petit">Petit</option><option value="grand">Grand</option></select></label>
            <label className="field">Mesure<select name="metric">{Object.entries(METRICS).filter(([k]) => k !== "referrals").map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="field">Objectif<input name="target" inputMode="decimal" defaultValue="1" /></label>
            <label className="field">Période<select name="period">{Object.entries(PERIODS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="field">Points gagnés<input name="reward_points" inputMode="numeric" defaultValue="50" /></label>
            <label className="field">Ou récompense en texte<input name="reward_text" placeholder="Hoodie exclusif" /></label>
          </div>
          <label className="row small" style={{ gap: 6 }}><input type="checkbox" name="notify" defaultChecked /> 🔔 Prévenir la team (notification sur le téléphone)</label>
          <button className="btn">Créer le défi</button>
        </form>
        <form action={testChallengeNotification} className="row" style={{ marginTop: 12 }}>
          <button className="btn ghost small">📱 M'envoyer une notification de test</button>
          <span className="tiny muted">Envoyée seulement à ton compte ambassadeur de test, pas à la team.</span>
        </form>
      </details>
    </>
  );
}
