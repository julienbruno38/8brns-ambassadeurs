import { requireAdmin } from "@/lib/auth";
import { parseProof, signedProofUrls } from "@/lib/proofs";
import { addChallengePack, applySavings, cancelDuplicate, createChallenge, setChallengePeriod, updateChallenge, reviewProof, testChallengeNotification, toggleChallenge } from "./actions";
import { CHALLENGE_PACKS } from "@/lib/challengePacks";
import { paidAmounts, paidForLast, PROOF_CAP_NO_SALE, PROOF_CAP_WITH_SALE, SALE_WINDOW_DAYS, savings } from "@/lib/challengeRules";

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
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
/** « S-2026-12-08 » → « semaine du 08/12 », « 2026-12 » → « décembre 2026 ». */
function periodLabel(key: string) {
  if (key.startsWith("S-")) return `semaine du ${key.slice(10, 12)}/${key.slice(7, 9)}`;
  const m = key.match(/^(\d{4})-(\d{2})$/);
  if (m) return `${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
  return "une seule fois";
}

export default async function Defis({ searchParams }: { searchParams: Promise<{ test?: string; serie?: string; doublons?: string; allege?: string; deja?: string }> }) {
  const { test, serie, doublons, allege, deja } = await searchParams;
  const { db } = await requireAdmin();
  const [{ data: challenges }, { data: completions }, { data: proofs }] = await Promise.all([
    db.from("challenges").select("*").order("size", { ascending: false }).order("sort"),
    db.from("challenge_completions").select("challenge_id, status"),
    db.from("challenge_completions").select("*, challenges(title, reward_points, period), influencers(full_name, instagram)").eq("status", "submitted").order("created_at"),
  ]);
  // Validations passées du même défi par la même personne (défis « chaque semaine / chaque mois ») : pour comparer avec ce qui a déjà été payé.
  const pending = proofs ?? [];
  // Doublons : un même défi avec preuve validé plusieurs fois pour la même personne (semaines ou mois différents).
  const manualIds = (challenges ?? []).filter((c: any) => c.metric === "manual").map((c: any) => c.id);
  const [{ data: past }, { data: doneManual }] = await Promise.all([
    pending.length
      ? db.from("challenge_completions").select("challenge_id, influencer_id, period_key, proof_url, created_at").eq("status", "done")
          .in("challenge_id", [...new Set(pending.map((p: any) => p.challenge_id))]).in("influencer_id", [...new Set(pending.map((p: any) => p.influencer_id))])
          .order("created_at", { ascending: false })
      : { data: [] as any[] },
    manualIds.length
      ? db.from("challenge_completions").select("id, challenge_id, influencer_id, period_key, created_at, influencers(full_name)").eq("status", "done").in("challenge_id", manualIds).order("created_at")
      : { data: [] as any[] },
  ]);
  const groups = new Map<string, any[]>();
  for (const d of doneManual ?? []) groups.set(`${d.challenge_id}|${d.influencer_id}`, [...(groups.get(`${d.challenge_id}|${d.influencer_id}`) ?? []), d]);
  const dupGroups = [...groups.values()].filter((g) => g.length > 1);
  const { data: dupLedger } = dupGroups.length
    ? await db.from("points_ledger").select("influencer_id, label, delta").in("influencer_id", [...new Set(dupGroups.map((g) => g[0].influencer_id))]).in("kind", ["challenge", "manual"]).neq("status", "cancelled").order("created_at")
    : { data: [] as any[] };
  const dups = dupGroups.map((g) => {
    const ch = (challenges ?? []).find((c: any) => c.id === g[0].challenge_id);
    const paid = paidAmounts((dupLedger ?? []).filter((l: any) => l.influencer_id === g[0].influencer_id), ch?.title ?? "");
    return { name: g[0].influencers?.full_name ?? "?", ch, first: g[0], extra: g.slice(1), points: paidForLast(paid, g.length - 1, ch?.reward_points ?? 0) };
  });
  const toSave = savings(challenges ?? []);
  const dupIds = dups.flatMap((d) => d.extra.map((e: any) => e.id));
  const dupPoints = dups.reduce((t, d) => t + d.points, 0);

  // Captures envoyées : liens temporaires pour les afficher ici.
  const shown = await Promise.all(
    (proofs ?? []).map(async (p: any) => {
      const { links, files } = parseProof(p.proof_url);
      const before = (past ?? []).filter((x: any) => x.challenge_id === p.challenge_id && x.influencer_id === p.influencer_id && x.period_key !== p.period_key);
      const last = before[0];
      const lastImages = last ? await signedProofUrls(db, parseProof(last.proof_url).files) : [];
      return { ...p, links, images: await signedProofUrls(db, files), before, lastImages };
    })
  );

  return (
    <>
      <h1>Défis</h1>
      {test === "ok" && <div className="notice">📱 Notification de test envoyée sur ton téléphone.</div>}
      {test === "pasabonne" && <div className="error">Ton compte de test n'a pas encore activé les notifications : ouvre l'app ambassadeur sur ton téléphone (installée sur l'écran d'accueil), connecte-toi avec ton compte JULIEN10 et accepte les notifications, puis réessaie.</div>}
      {serie !== undefined && <div className="notice">{Number(serie) > 0 ? `✅ ${serie} défis ajoutés, ils sont visibles dans l'app.` : "Ces défis étaient déjà dans l'app."}</div>}
      {allege !== undefined && <div className="notice">✅ {allege} défi{Number(allege) > 1 ? "s" : ""} mis à jour. Les points déjà gagnés n'ont pas bougé.</div>}
      {deja && <div className="error">Ce défi à faire une seule fois était déjà validé pour cette personne : la preuve est refusée, aucun point versé.</div>}
      {toSave.length > 0 && (
        <div className="card stack" style={{ border: "2px solid var(--accent)" }}>
          <h3>💸 Alléger {toSave.length} défi{toSave.length > 1 ? "s" : ""} avec preuve</h3>
          <p className="small muted">Points au-dessus du barème conseillé, ou défi qui fait doublon avec un autre. Rien ne change tant que tu ne cliques pas, et les points déjà gagnés restent acquis.</p>
          <div className="list small">
            {toSave.map((x) => (
              <div key={x.id} className="row between">
                <span><b>{x.title}</b>{x.twinOf && <span className="muted"> · doublon de « {x.twinOf} »</span>}</span>
                <span className="tag">{x.twinOf ? "désactivé" : `${x.before} → ${x.after} pts`}</span>
              </div>
            ))}
          </div>
          <form action={applySavings}><button className="btn accent">Appliquer</button></form>
        </div>
      )}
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
      {doublons && <div className="notice">✅ {doublons} doublon{Number(doublons) > 1 ? "s" : ""} annulé{Number(doublons) > 1 ? "s" : ""}, les points en trop ont été retirés.</div>}
      {dups.length > 0 && (
        <div className="card stack" style={{ border: "2px solid var(--warn)" }}>
          <h3>⚠️ Défis validés plusieurs fois ({dupIds.length}, soit {dupPoints} pts)</h3>
          <p className="small muted">Ces défis avec preuve étaient réglés sur « Chaque semaine » ou « Chaque mois » : ils revenaient à faire à chaque nouvelle période, et tu les as validés une 2e fois. Si c'était voulu (ex. 3 stories chaque semaine), ne touche à rien. Sinon, « Annuler le doublon » retire les points en trop et garde la 1re validation.</p>
          <div className="list small">
            {dups.map((d) => (
              <div key={d.first.id} className="row between">
                <span><b>{d.name}</b> · {d.ch?.title} <span className="muted">({PERIODS[d.ch?.period]?.toLowerCase()}) · validé {d.extra.length + 1} fois : {[d.first, ...d.extra].map((x: any) => periodLabel(x.period_key)).join(", ")}</span></span>
                <form action={cancelDuplicate}><input type="hidden" name="ids" value={d.extra.map((e: any) => e.id).join(",")} /><button className="btn ghost small">Annuler le doublon (−{d.points} pts)</button></form>
              </div>
            ))}
          </div>
          {dups.length > 1 && (
            <form action={cancelDuplicate}><input type="hidden" name="ids" value={dupIds.join(",")} /><button className="btn small">Annuler tous les doublons (−{dupPoints} pts)</button></form>
          )}
          <p className="tiny muted">Pour que ça ne se reproduise plus, passe ces défis sur « Une fois » dans la colonne Période du tableau plus bas.</p>
        </div>
      )}
      {test === "aucun" && <div className="error">Aucun compte ambassadeur de test trouvé (JULIEN10).</div>}
      <p className="muted">Beaucoup de petits défis faciles, plus quelques grands. Les défis de ventes se valident tout seuls ; ceux avec preuve attendent votre validation.</p>
      <p className="small muted">Plafond des défis avec preuve, par personne et par mois : {PROOF_CAP_NO_SALE} pts sans vente sur les {SALE_WINDOW_DAYS} derniers jours, {PROOF_CAP_WITH_SALE} pts avec au moins une vente. Au-delà, le défi est validé sans points en plus.</p>

      {(proofs ?? []).length > 0 && (
        <div className="card stack">
          <h3>{proofs!.length} preuve(s) à valider</h3>
          {shown.map((p: any) => (
            <div key={p.id} className="row between" style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}>
              <div>
                <b>{p.influencers?.full_name}</b> {p.influencers?.instagram} · {p.challenges?.title} (+{p.challenges?.reward_points} pts)
                <div className="tiny muted">Envoyé le {new Date(p.created_at).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })} · {p.challenges?.period === "once" ? "défi à faire une seule fois" : `défi ${PERIODS[p.challenges?.period]?.toLowerCase()}, pour la ${periodLabel(p.period_key)}`}</div>
                {p.before.length > 0 && (
                  <div className="tiny" style={{ color: "var(--warn)", fontWeight: 600, marginTop: 4 }}>
                    ⚠️ Déjà validé {p.before.length} fois avant ({p.before.map((b: any) => periodLabel(b.period_key)).join(", ")}). Vérifie que ce ne sont pas les mêmes captures.
                  </div>
                )}
                {p.links.map((l: string) => <div key={l}><a className="small" href={l} target="_blank" rel="noreferrer">{l}</a></div>)}
                {p.images.length > 0 && (
                  <div className="row" style={{ gap: 8, marginTop: 6 }}>
                    {p.images.map((src: string, i: number) => (
                      <a key={i} href={src} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt={`Capture ${i + 1}`} style={{ width: 90, height: 120, objectFit: "cover", borderRadius: 8, border: "1px solid var(--line)" }} />
                      </a>
                    ))}
                  </div>
                )}
                {p.lastImages.length > 0 && (
                  <div className="row" style={{ gap: 6, marginTop: 6, opacity: 0.75 }}>
                    <span className="tiny muted">Captures déjà validées ({periodLabel(p.before[0].period_key)}) :</span>
                    {p.lastImages.map((src: string, i: number) => (
                      <a key={i} href={src} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt={`Ancienne capture ${i + 1}`} style={{ width: 54, height: 72, objectFit: "cover", borderRadius: 6, border: "1px solid var(--line)" }} />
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
                <td style={{ whiteSpace: "normal", minWidth: 260 }}>
                  <b>{c.title}</b>{c.description && <div className="tiny muted">{c.description}</div>}
                  <details>
                    <summary className="tiny" style={{ cursor: "pointer" }}>✏️ Modifier</summary>
                    <form action={updateChallenge} className="stack" style={{ gap: 6, marginTop: 6 }}>
                      <input type="hidden" name="id" value={c.id} />
                      <input name="title" defaultValue={c.title} required />
                      <textarea name="description" defaultValue={c.description ?? ""} placeholder="Description (consignes, lien du post à repartager…)" style={{ minHeight: 60 }} />
                      <div className="row" style={{ gap: 6 }}>
                        <input name="reward_points" defaultValue={c.reward_points} inputMode="numeric" style={{ width: 90 }} /> <span className="tiny muted">pts</span>
                        <button className="btn small">Enregistrer</button>
                      </div>
                      <span className="tiny muted">Les points déjà gagnés ne changent pas.</span>
                    </form>
                  </details>
                </td>
                <td>{c.size === "grand" ? "Grand" : "Petit"}</td>
                <td>{METRICS[c.metric]}</td>
                <td>{c.target}</td>
                <td>
                  {c.metric === "manual" ? (
                    <form action={setChallengePeriod} className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
                      <input type="hidden" name="id" value={c.id} />
                      <select name="period" defaultValue={c.period} style={{ padding: "6px 8px" }}>{Object.entries(PERIODS).filter(([k]) => k !== "cumul").map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                      <button className="btn ghost small">OK</button>
                    </form>
                  ) : PERIODS[c.period]}
                </td>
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
            <label className="field">Période (« Une fois » pour un défi avec preuve, sinon il revient chaque semaine ou chaque mois)<select name="period">{Object.entries(PERIODS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="field">Points gagnés<input name="reward_points" inputMode="numeric" defaultValue="20" /></label>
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
