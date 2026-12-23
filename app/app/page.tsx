import Link from "next/link";
import { requireInfluencer } from "@/lib/auth";
import { challengeProgress, getSettings, proofAllowance, LEVEL_LABEL, rateFor, type ChallengeProgress, type Level } from "@/lib/points";
import { PROOF_CAP_WITH_SALE } from "@/lib/challengeRules";
import { welcomeLaterWaiting, welcomeParts } from "@/lib/welcome";
import { PHOTO_CHALLENGE, photoRewarded } from "@/lib/photos";
import { NOTIF_CHALLENGE, bonusRewarded, rewardBonus } from "@/lib/bonus";
import { fmt, eur, date } from "@/lib/format";
import Progress from "@/components/Progress";
import MobileSetup from "@/components/MobileSetup";
import { currentMonthKey, salesBoard } from "@/lib/leaderboard";
import ProofForm from "@/components/ProofForm";

const BAR_COLORS = ["#111", "#C6A581", "#D9822B", "#3A6FB0"];

export default async function Accueil() {
  const { inf, db } = await requireInfluencer();
  const s = await getSettings(db);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const [{ data: bal }, { data: ledger }, { count: monthSales }, { data: board }, challenges, allowance, bonusWaiting] = await Promise.all([
    db.from("influencer_balances").select("*").eq("influencer_id", inf.id).single(),
    db.from("points_ledger").select("*").eq("influencer_id", inf.id).neq("status", "cancelled").order("created_at", { ascending: false }).limit(8),
    db.from("orders").select("id", { count: "exact", head: true }).eq("influencer_id", inf.id).neq("status", "cancelled").gte("created_at", monthStart),
    salesBoard(db, inf.id, "month").then((data) => ({ data })),
    challengeProgress(db, inf.id),
    proofAllowance(db, inf.id),
    welcomeLaterWaiting(db, inf),
  ]);
  const [photoDone, notifRewarded, { count: subs }] = await Promise.all([
    photoRewarded(db, inf.id),
    bonusRewarded(db, inf.id, NOTIF_CHALLENGE.title),
    db.from("push_subscriptions").select("id", { count: "exact", head: true }).eq("influencer_id", inf.id),
  ]);
  // Notifications déjà activées avant ce défi : on crédite les points maintenant.
  if (!notifRewarded && (subs ?? 0) > 0) await rewardBonus(db, inf.id, NOTIF_CHALLENGE.title, NOTIF_CHALLENGE.points);
  const notifDone = notifRewarded || (subs ?? 0) > 0;
  const notifChallenge: ChallengeProgress = {
    id: "notif", title: NOTIF_CHALLENGE.title, description: "Pour ne rater aucun défi ni aucune vente", size: "petit", metric: "notif", target: 1, period: "once",
    reward_points: NOTIF_CHALLENGE.points, reward_text: null, active: true, sort: -2, value: notifDone ? 1 : 0, done: notifDone, submitted: false, refused: false, periodKey: "toujours",
  };
  const photoChallenge: ChallengeProgress = {
    id: "photo", title: PHOTO_CHALLENGE.title, description: "Dans ton profil", size: "petit", metric: "photo", target: 1, period: "once",
    reward_points: PHOTO_CHALLENGE.points, reward_text: null, active: true, sort: -1, value: photoDone ? 1 : 0, done: photoDone, submitted: false, refused: false, periodKey: "toujours",
  };
  const level = inf.level as Level;
  const rank = (board ?? []).find((r) => r.me)?.rank;
  const big = challenges.filter((c) => c.size === "grand");
  const small = [notifChallenge, photoChallenge, ...challenges.filter((c) => c.size === "petit")];
  const shareUrl = `${process.env.NEXT_PUBLIC_SHOP_URL}/discount/${inf.code}`;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="row between">
        <div>
          <div className="small muted">Salut {inf.full_name.split(" ")[0]}</div>
          <h2>Niveau {LEVEL_LABEL[level]} · {rateFor(level, s)} %</h2>
        </div>
        <Link href="/app/profil" className="pill" aria-label="Mon profil">{inf.code}</Link>
      </div>

      {!(inf.size_top && inf.address1 && inf.zip && inf.city && inf.relay_point) && (
        <Link href="/app/profil" className="card row between" style={{ textDecoration: "none", color: "inherit", border: "2px solid var(--accent)" }}>
          <div>
            <b>👕 Complète ton profil</b>
            <div className="small muted">Tailles, adresse et point relais : indispensables pour dépenser tes points.{challenges.find((c) => c.metric === "profile_complete" && !c.done) ? ` +${challenges.find((c) => c.metric === "profile_complete")!.reward_points} pts offerts !` : ""}</div>
          </div>
          <span className="pill">Go</span>
        </Link>
      )}

      <MobileSetup />

      <div className="card dark stack">
        <div className="small muted">Points disponibles</div>
        <div className="big">{fmt(bal?.available ?? 0)}</div>
        <div className="small">soit {eur((bal?.available ?? 0) / s.points_per_euro)} d'achats · {fmt(bal?.pending ?? 0)} points en attente</div>
        <Link href="/app/boutique" className="btn accent">Dépenser mes points</Link>
      </div>

      {bonusWaiting && <div className="notice">🎁 {fmt(welcomeParts(s).later)} points de bienvenue t'attendent : ils se débloquent dès la première commande d'un client avec ton code.</div>}

      <div className="card stack" style={{ gap: 8 }}>
        <div className="small muted">Ton lien à partager (le code s'applique tout seul)</div>
        <div style={{ fontWeight: 600, wordBreak: "break-all" }}>{shareUrl}</div>
      </div>

      <div className="grid3">
        <div className="card"><div className="stat">{(monthSales ?? 0) + ((inf as any).month_backfill_key === currentMonthKey() ? Number((inf as any).month_backfill_orders ?? 0) : 0)}</div><div className="tiny muted">ventes ce mois</div></div>
        <div className="card"><div className="stat">{eur(Number(inf.total_sales))}</div><div className="tiny muted">générés au total</div></div>
        <Link href="/app/classement" className="card dark" style={{ textDecoration: "none" }}>
          <div className="stat" style={{ color: "var(--accent)" }}>#{rank ?? "–"}</div><div className="tiny muted">classement</div>
        </Link>
      </div>

      <div className="row between"><h3>Grands défis</h3><span className="tiny ok" style={{ fontWeight: 600 }}>● En direct</span></div>
      {big.map((c, i) => {
        const isRank = c.metric === "rank_top";
        const label = isRank ? (c.value ? `tu es #${c.value}` : "pas encore classé") : `${fmt(c.value)} / ${fmt(c.target)}${c.metric === "sales_amount" ? " €" : ""}`;
        return (
          <div key={c.id} className="card stack" style={{ gap: 8 }}>
            <div className="row between small"><b>{c.title}</b><span className="muted">{label}</span></div>
            <Progress value={isRank ? (c.done ? 1 : c.value ? c.target / c.value : 0) : c.value} max={isRank ? 1 : c.target} color={BAR_COLORS[i % 4]} />
            <div className="row between tiny muted">
              <span>Récompense : {c.reward_text ?? `${c.reward_points} pts`}</span>
              <b style={{ color: "#111" }}>{c.done ? "Débloqué" : isRank ? `top ${c.target} visé` : `encore ${fmt(c.target - c.value)}`}</b>
            </div>
          </div>
        );
      })}

      <div className="row between"><h3>Petits défis</h3><span className="small muted">{small.filter((c) => c.done).length} / {small.length} réussis</span></div>
      <div className="small muted">
        Défis avec capture : {fmt(allowance.used)} / {fmt(allowance.cap)} pts ce mois.{!allowance.hasRecentSale && ` Une vente avec ton code et tu passes à ${fmt(PROOF_CAP_WITH_SALE)} pts.`} Une publication compte pour un seul défi.
      </div>
      <div className="card list" style={{ paddingTop: 4, paddingBottom: 4 }}>
        {small.map((c) => (
          <div key={c.id} className="stack" style={{ gap: 8 }}>
            <div className="row" style={{ flexWrap: "nowrap" }}>
              <span aria-hidden="true" style={{ width: 24, height: 24, flex: "none", borderRadius: 12, display: "grid", placeItems: "center", background: c.done ? "var(--accent)" : "#fff", border: `2px solid ${c.done ? "var(--accent)" : "#CFCAC0"}`, fontSize: 13 }}>{c.done ? "✓" : ""}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 14, color: c.done ? "#555" : "#111" }}>{c.title}</div>
                <div className="tiny muted">
                  {c.done ? "Réussi" : c.submitted ? "⏳ Bien reçu ! Tu peux encore ajouter des captures, 8BRNS valide sous 48 h" : c.refused ? "Preuve refusée : renvoie-en une autre" : c.metric === "manual" ? c.description ?? "Envoie une capture d'écran" : `${fmt(Math.min(c.value, c.target))} / ${fmt(c.target)}`}
                  {c.period === "week" ? " · cette semaine" : c.period === "month" ? " · ce mois" : ""}
                </div>
              </div>
              <b className="small">+{c.reward_points}</b>
            </div>
            {c.metric === "notif" && !c.done && <Link href="/app/profil" className="btn small" style={{ alignSelf: "flex-start" }}>🔔 Activer les notifications</Link>}
            {c.metric === "photo" && !c.done && <Link href="/app/profil" className="btn small" style={{ alignSelf: "flex-start" }}>📸 Ajouter ma photo</Link>}
            {c.metric === "manual" && !c.done && <ProofForm challengeId={c.id} refused={c.refused} adding={c.submitted} />}
          </div>
        ))}
      </div>

      <h3>Derniers points</h3>
      <div className="card list" style={{ paddingTop: 4, paddingBottom: 4 }}>
        {(ledger ?? []).length === 0 && <div className="muted small">Tes premières ventes apparaîtront ici en direct.</div>}
        {(ledger ?? []).map((l: any) => (
          <div key={l.id} className="row between" style={{ flexWrap: "nowrap" }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 14 }}>{l.label}</div>
              <div className="tiny muted">{date(l.created_at)}</div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontWeight: 700 }}>{l.delta > 0 ? "+" : ""}{fmt(l.delta)} pts</div>
              <div className={`tiny ${l.status === "pending" ? "warn" : "ok"}`}>
                {l.status === "pending" ? `Dispo le ${date(l.available_at)}` : "Disponible"}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
