import { requireInfluencer } from "@/lib/auth";
import { getSettings } from "@/lib/points";

export default async function Parrainage() {
  const { inf, db } = await requireInfluencer();
  const s = await getSettings(db);
  const { data: filleuls } = await db.from("influencers").select("id, full_name, instagram, status, referral_rewarded").eq("referred_by", inf.id);
  const counts = await Promise.all(
    (filleuls ?? []).map(async (f) => {
      const { count } = await db.from("orders").select("id", { count: "exact", head: true }).eq("influencer_id", f.id).neq("status", "cancelled");
      return count ?? 0;
    })
  );
  const link = `${process.env.NEXT_PUBLIC_SITE_URL}/devenir-ambassadeur?parrain=${inf.code}`;

  return (
    <div className="stack">
      <h2>Parrainage</h2>
      <p className="muted">Invite des créateurs. Quand un filleul atteint {s.referral_sales} ventes, tu gagnes {s.referral_points} points.</p>
      <div className="card dark stack" style={{ gap: 8 }}>
        <div className="tiny muted">Ton lien d'invitation</div>
        <div className="display" style={{ color: "var(--accent)", wordBreak: "break-all" }}>{link}</div>
      </div>
      <h3>Tes filleuls</h3>
      {(filleuls ?? []).length === 0 && <div className="card small muted">Personne pour l'instant. Partage ton lien !</div>}
      {(filleuls ?? []).map((f, i) => (
        <div key={f.id} className="card row between">
          <span>{f.instagram || f.full_name}</span>
          <span className={f.referral_rewarded ? "ok" : "muted"} style={{ fontWeight: 600 }}>
            {f.status !== "active" ? "En attente de validation" : f.referral_rewarded ? `+${s.referral_points} pts gagnés` : `${counts[i]} / ${s.referral_sales} ventes`}
          </span>
        </div>
      ))}
    </div>
  );
}
