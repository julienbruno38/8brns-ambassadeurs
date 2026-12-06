import { requireAdmin } from "@/lib/auth";
import { getSettings, LEVEL_LABEL, rateFor, type Level } from "@/lib/points";
import { eur, fmt } from "@/lib/format";

export default async function Dashboard() {
  const { db } = await requireAdmin();
  const s = await getSettings(db);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const [{ data: infs }, { data: orders }, { data: ledger }, { data: eventCosts }, { data: balances }] = await Promise.all([
    db.from("influencers").select("*").in("status", ["active", "paused"]).order("total_sales", { ascending: false }),
    db.from("orders").select("influencer_id, amount, refunded, status, created_at"),
    db.from("points_ledger").select("influencer_id, delta, kind, status").neq("status", "cancelled"),
    db.from("event_applications").select("influencer_id, support_cost").in("status", ["accepted", "attended"]),
    db.from("influencer_balances").select("*"),
  ]);
  const valid = (orders ?? []).filter((o) => o.status !== "cancelled");
  const month = valid.filter((o) => o.created_at >= monthStart);
  const caMonth = month.reduce((t, o) => t + Number(o.amount) - Number(o.refunded), 0);
  const inCirculation = (balances ?? []).reduce((t, b: any) => t + b.available + b.pending, 0);

  const rows = (infs ?? []).map((i) => {
    const mine = valid.filter((o) => o.influencer_id === i.id);
    const ca = mine.reduce((t, o) => t + Number(o.amount) - Number(o.refunded), 0);
    const pts = (ledger ?? []).filter((l) => l.influencer_id === i.id);
    const earned = pts.filter((l) => ["sale", "refund", "challenge", "referral", "manual", "event"].includes(l.kind)).reduce((t, l) => t + l.delta, 0);
    const welcome = pts.filter((l) => l.kind === "welcome").reduce((t, l) => t + l.delta, 0);
    const events = (eventCosts ?? []).filter((e) => e.influencer_id === i.id).reduce((t, e) => t + Number(e.support_cost), 0);
    const cost = earned / s.points_per_euro + welcome / s.points_per_euro + events;
    return { i, sales: mine.length, ca, earnedEur: earned / s.points_per_euro, welcomeEur: welcome / s.points_per_euro, events, cost, roi: cost > 0 ? ca / cost : 0 };
  });

  return (
    <>
      <h1>Tableau de bord</h1>
      <div className="kpis">
        <div className="card"><div className="muted">CA généré ce mois</div><div className="stat" style={{ fontSize: 28 }}>{eur(caMonth)}</div></div>
        <div className="card"><div className="muted">Commandes avec code ce mois</div><div className="stat" style={{ fontSize: 28 }}>{month.length}</div></div>
        <div className="card"><div className="muted">Ambassadeurs actifs ce mois</div><div className="stat" style={{ fontSize: 28 }}>{new Set(month.map((o) => o.influencer_id)).size} / {(infs ?? []).length}</div></div>
        <div className="card"><div className="muted">Points en circulation</div><div className="stat" style={{ fontSize: 28 }}>{fmt(inCirculation)}</div><div className="tiny muted">soit {eur(inCirculation / s.points_per_euro)} en prix de vente</div></div>
      </div>
      <div className="card scroll" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr><th>Ambassadeur</th><th>Code</th><th>Niveau</th><th>Ventes</th><th>CA généré</th><th>Points donnés</th><th>Bon de bienvenue</th><th>Événements payés</th><th>Coût total</th><th>Rentabilité (CA / coût)</th></tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={10} className="muted">Aucun ambassadeur actif pour l'instant.</td></tr>}
            {rows.map(({ i, sales, ca, earnedEur, welcomeEur, events, cost, roi }) => (
              <tr key={i.id}>
                <td><b>{i.full_name}</b><div className="tiny muted">{i.instagram}</div></td>
                <td>{i.code ?? <span className="muted">à choisir</span>}</td>
                <td style={{ minWidth: 170 }}>
                  {(() => {
                    const total = Number(i.total_sales ?? 0);
                    const next = total < Number(s.threshold_argent) ? { name: "Argent", at: Number(s.threshold_argent) } : total < Number(s.threshold_or) ? { name: "Or", at: Number(s.threshold_or) } : null;
                    return (
                      <>
                        <b>{LEVEL_LABEL[i.level as Level]}</b> · {rateFor(i.level as Level, s)} %
                        <div className="tiny muted">{next ? `${eur(total)} / ${eur(next.at)} · encore ${eur(next.at - total)} pour ${next.name}` : `${eur(total)} · niveau max`}</div>
                        <div className="bar" style={{ height: 6, marginTop: 4 }}><div style={{ width: `${next ? Math.min(100, (total / next.at) * 100) : 100}%`, background: "var(--accent)" }} /></div>
                      </>
                    );
                  })()}
                </td>
                <td>{sales}</td>
                <td>{eur(ca)}</td>
                <td>{eur(earnedEur)}</td>
                <td>{eur(welcomeEur)}</td>
                <td>{eur(events)}</td>
                <td>{eur(cost)}</td>
                <td style={{ fontWeight: 700 }}>{sales === 0 ? "inactif" : `× ${roi.toFixed(1).replace(".", ",")}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="tiny muted">Points donnés = ventes × taux du niveau + défis + bonus, en valeur de vente. Le coût réel est plus bas (prix de revient des vêtements).</p>
    </>
  );
}
