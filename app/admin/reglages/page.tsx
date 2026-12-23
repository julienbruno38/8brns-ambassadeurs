import { WELCOME_LATER_POINTS } from "@/lib/welcome";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/points";
import { date, fmt } from "@/lib/format";
import { adjustPoints, saveSettings, setStatus } from "./actions";

const LABELS: [string, string][] = [
  ["rate_bronze", "Taux Bronze (%)"],
  ["rate_argent", "Taux Argent (%)"],
  ["rate_or", "Taux Or (%)"],
  ["threshold_argent", "Seuil Argent (€ de ventes cumulées)"],
  ["threshold_or", "Seuil Or (€ de ventes cumulées)"],
  ["points_per_euro", "Points pour 1 € d'achat"],
  ["welcome_points", `Bon de bienvenue, total (points, dont ${WELCOME_LATER_POINTS} à la 1re vente)`],
  ["customer_discount", "Remise clients avec un code (%)"],
  ["pending_days", "Points en attente (jours)"],
  ["referral_points", "Bonus parrainage (points)"],
  ["referral_sales", "Ventes du filleul pour le bonus"],
];

export default async function Reglages() {
  const { db } = await requireAdmin();
  const s = await getSettings(db);
  const [{ data: infs }, { data: recent }] = await Promise.all([
    db.from("influencers").select("id, full_name, code, status").in("status", ["active", "paused"]).order("full_name"),
    db.from("points_ledger").select("*, influencers(full_name)").eq("kind", "manual").order("created_at", { ascending: false }).limit(10),
  ]);

  return (
    <>
      <h1>Points et réglages</h1>
      <form action={saveSettings} className="card stack" style={{ maxWidth: 760 }}>
        <div className="grid2">
          {LABELS.map(([k, l]) => (
            <label key={k} className="field">{l}<input name={k} inputMode="decimal" defaultValue={String((s as any)[k])} /></label>
          ))}
        </div>
        <p className="tiny muted">La nouvelle remise client s'applique aux codes créés ensuite. Les taux s'appliquent aux prochaines ventes.</p>
        <button className="btn">Enregistrer les réglages</button>
      </form>

      <form action={adjustPoints} className="card stack" style={{ maxWidth: 760 }}>
        <h3>Ajustement manuel</h3>
        <p className="small muted">Ajouter ou retirer des points (nombre négatif) avec un motif : cadeau, correction, présence à un événement.</p>
        <div className="row" style={{ alignItems: "flex-end" }}>
          <label className="field">Ambassadeur
            <select name="influencer_id" required>{(infs ?? []).map((i) => <option key={i.id} value={i.id}>{i.full_name} ({i.code ?? "code à choisir"})</option>)}</select>
          </label>
          <label className="field">Points<input name="delta" inputMode="numeric" required style={{ width: 110 }} /></label>
          <label className="field" style={{ flex: 1 }}>Motif<input name="label" placeholder="Ex. Présence HYROX Paris" /></label>
          <button className="btn">Créditer</button>
        </div>
        {(recent ?? []).length > 0 && (
          <div className="list small">
            {(recent ?? []).map((r: any) => (
              <div key={r.id} className="row between"><span>{r.influencers?.full_name} · {r.label} · {date(r.created_at)}</span><b>{r.delta > 0 ? "+" : ""}{fmt(r.delta)} pts</b></div>
            ))}
          </div>
        )}
      </form>

      <div className="card stack" style={{ maxWidth: 760 }}>
        <h3>Mettre en pause un ambassadeur</h3>
        <div className="list">
          {(infs ?? []).map((i) => (
            <form key={i.id} action={setStatus} className="row between">
              <span>{i.full_name} ({i.code ?? "code à choisir"}) · {i.status === "active" ? "actif" : "en pause"}</span>
              <input type="hidden" name="id" value={i.id} />
              <input type="hidden" name="status" value={i.status === "active" ? "paused" : "active"} />
              <button className="btn ghost small">{i.status === "active" ? "Mettre en pause" : "Réactiver"}</button>
            </form>
          ))}
        </div>
      </div>
    </>
  );
}
