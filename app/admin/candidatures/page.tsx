import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/points";
import { date, fmt } from "@/lib/format";
import { acceptCandidate, createInvite, refuseCandidate } from "./actions";

export default async function Candidatures({ searchParams }: { searchParams: Promise<{ lien?: string; erreur?: string }> }) {
  const { lien, erreur } = await searchParams;
  const { db } = await requireAdmin();
  const s = await getSettings(db);
  const [{ data: pending }, { data: invites }] = await Promise.all([
    db.from("influencers").select("*").eq("status", "pending").order("created_at"),
    db.from("invites").select("*").is("used_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(10),
  ]);
  const site = process.env.NEXT_PUBLIC_SITE_URL;

  return (
    <>
      <h1>Candidatures</h1>
      <div className="card dark stack">
        <h3>Inviter un influenceur</h3>
        <form action={createInvite} className="row" style={{ alignItems: "flex-end" }}>
          <label className="field" style={{ color: "#ddd" }}>Nom<input name="name" /></label>
          <label className="field" style={{ color: "#ddd" }}>Compte Instagram<input name="instagram" placeholder="@" /></label>
          <button className="btn accent">Créer le lien d'invitation</button>
        </form>
        {lien && (
          <div className="stack" style={{ gap: 4, background: "#222", borderRadius: 10, padding: 12 }}>
            <div className="display" style={{ color: "var(--accent)", wordBreak: "break-all" }}>{site}/invitation/{encodeURIComponent(lien)}</div>
            <div className="tiny muted">Valable 30 jours, utilisable une fois. Copiez-le et envoyez-le par message Instagram, SMS ou e-mail.</div>
          </div>
        )}
        <div className="tiny muted">Page publique (à mettre sur votre site Shopify) : {site}/devenir-ambassadeur</div>
      </div>
      {erreur && <div className="error">Le code n'a pas pu être créé sur Shopify : {erreur}</div>}
      <p className="muted">
        En acceptant, le code promo est créé sur la boutique (-{s.customer_discount} % pour les clients), le bon de {s.welcome_points / s.points_per_euro} € est crédité
        et l'ambassadeur reçoit un e-mail pour se connecter.
      </p>
      {(pending ?? []).length === 0 && <div className="card muted">Aucune candidature en attente.</div>}
      {(pending ?? []).map((c: any) => (
        <div key={c.id} className="card row between" style={{ gap: 14 }}>
          <div style={{ minWidth: 240 }}>
            <div style={{ fontWeight: 700, fontSize: 16 }}>{c.full_name}</div>
            <div className="muted small">
              {[c.instagram, c.tiktok, c.followers ? `${fmt(c.followers)} abonnés` : null, c.size_top ? `taille ${c.size_top}` : null].filter(Boolean).join(" · ")}
            </div>
            <div className="tiny muted">{c.email} · {c.source} · {date(c.created_at)}</div>
          </div>
          <span className="tag display" style={{ fontSize: 15 }}>{c.code}</span>
          <div className="row">
            <form action={refuseCandidate}><input type="hidden" name="id" value={c.id} /><button className="btn ghost">Refuser</button></form>
            <form action={acceptCandidate}><input type="hidden" name="id" value={c.id} /><button className="btn">Accepter (Bronze {s.rate_bronze} % + bon {s.welcome_points / s.points_per_euro} €)</button></form>
          </div>
        </div>
      ))}
      {(invites ?? []).length > 0 && (
        <>
          <h3>Invitations envoyées, pas encore remplies</h3>
          <div className="card list" style={{ paddingTop: 4, paddingBottom: 4 }}>
            {(invites ?? []).map((i: any) => (
              <div key={i.id} className="row between small">
                <span>{i.name || "Sans nom"} {i.instagram}</span>
                <span className="muted" style={{ wordBreak: "break-all" }}>{site}/invitation/{encodeURIComponent(i.token)} · expire le {date(i.expires_at)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
