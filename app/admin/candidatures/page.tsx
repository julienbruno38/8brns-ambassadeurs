import { welcomeParts } from "@/lib/welcome";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/points";
import { date, fmt } from "@/lib/format";
import { acceptCandidate, createInvite, refuseCandidate } from "./actions";

/** Cadeaux promis dans l'invitation, lus dans le jeton (suffixe « -b », « -t » ou « -bt »). */
const invitedGifts = (token: string) => {
  const m = /-([bt]+)$/.exec(token ?? "");
  return { welcome: m ? m[1].includes("b") : undefined, tshirt: m ? m[1].includes("t") : undefined };
};
import { SOCIALS, ageFrom, socialUrl } from "@/lib/socials";
import { suggestCode } from "@/lib/points";
import InviteForm from "@/components/InviteForm";
import { mailConfigured } from "@/lib/mail";
import { photoUrls } from "@/lib/photos";

export default async function Candidatures({ searchParams }: { searchParams: Promise<{ lien?: string; erreur?: string; envoye?: string; erreur_invit?: string }> }) {
  const { lien, erreur, envoye, erreur_invit } = await searchParams;
  const { db } = await requireAdmin();
  const mailOk = mailConfigured();
  const [s, { data: pending }, { data: invites }] = await Promise.all([
    getSettings(db),
    db.from("influencers").select("*").eq("status", "pending").order("created_at"),
    db.from("invites").select("*").is("used_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(10),
  ]);
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  // Cadeaux promis dans l'invitation : pré-cochés à l'acceptation
  const inviteIds = (pending ?? []).map((c: any) => c.invite_id).filter(Boolean);
  const [photos, { data: promised }] = await Promise.all([
    photoUrls(db, (pending ?? []).map((c: any) => c.id)),
    inviteIds.length ? db.from("invites").select("*").in("id", inviteIds) : { data: [] },
  ]);
  const promise = Object.fromEntries((promised ?? []).map((i: any) => [i.id, invitedGifts(i.token)]));
  // Codes déjà pris, pour proposer un code libre (prénom + 10) à chaque candidature
  const { data: codes } = (pending ?? []).length ? await db.from("influencers").select("code").not("code", "is", null) : { data: [] };
  const taken = new Set<string>((codes ?? []).map((r: any) => String(r.code).toUpperCase()));
  const proposed: Record<string, string> = {};
  for (const c of pending ?? []) {
    proposed[c.id] = suggestCode(c.full_name, taken);
    taken.add(proposed[c.id]);
  }

  return (
    <>
      <h1>Candidatures</h1>
      <div className="card dark stack">
        <InviteForm s={s} mailOk={mailOk} envoye={envoye} erreur={erreur_invit} lien={lien} />
        <div className="tiny muted">Page publique (à mettre sur votre site Shopify) : {site}/devenir-ambassadeur</div>
      </div>
      {erreur && <div className="error">Candidature non acceptée : {erreur}</div>}
      <p className="muted">
        En acceptant, le code promo que vous indiquez est créé sur la boutique (-{s.customer_discount} % pour ses clients), le bon de {welcomeParts(s).nowEur} € est crédité si la case est cochée (et {welcomeParts(s).laterEur} € pour tous à la première commande d'un client)
        et l'ambassadeur reçoit un e-mail pour se connecter.
      </p>
      {(pending ?? []).length === 0 && <div className="card muted">Aucune candidature en attente.</div>}
      {(pending ?? []).map((c: any) => (
        <div key={c.id} className="card stack" style={{ gap: 10 }}>
          <div className="row between" style={{ alignItems: "flex-start" }}>
            <div className="row" style={{ gap: 12, flexWrap: "nowrap", alignItems: "flex-start" }}>
            {photos[c.id] && (
              <a href={photos[c.id]} target="_blank" rel="noreferrer" style={{ flex: "none" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photos[c.id]} alt="" style={{ width: 64, height: 64, borderRadius: 32, objectFit: "cover" }} />
              </a>
            )}
            <div>
              <div style={{ fontWeight: 700, fontSize: 18 }}>
                {c.full_name}
                {ageFrom(c.birth_date) !== null && <span className="muted" style={{ fontWeight: 400 }}> · {ageFrom(c.birth_date)} ans</span>}
                {(ageFrom(c.birth_date) ?? 99) < 18 && <span className="tag" style={{ marginLeft: 8, background: "rgba(120,20,12,.55)", color: "var(--bad)" }}>Mineur·e</span>}
              </div>
              <div className="tiny muted">{[c.email, c.phone, c.source, `reçue le ${date(c.created_at)}`].filter(Boolean).join(" · ")}</div>
            </div>
            </div>
          </div>
          <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
            {SOCIALS.filter((n) => c.socials?.[n.key]).map((n) => {
              const url = socialUrl(n.key, c.socials[n.key]);
              return url ? (
                <a key={n.key} className="tag" href={url} target="_blank" rel="noreferrer">{n.label} ↗</a>
              ) : (
                <span key={n.key} className="tag">{n.label} : {c.socials[n.key]}</span>
              );
            })}
          </div>
          {[["Présentation", c.presentation], ["Palmarès sportif", c.palmares], ["Proposition de projet", c.project]]
            .filter(([, v]) => v)
            .map(([label, v]) => (
              <div key={label as string}>
                <div className="tiny muted" style={{ textTransform: "uppercase", letterSpacing: 1 }}>{label}</div>
                <div style={{ whiteSpace: "pre-wrap" }}>{v}</div>
              </div>
            ))}
          <div className="row" style={{ justifyContent: "flex-end", alignItems: "flex-end", flexWrap: "wrap" }}>
            <details className="small">
              <summary className="btn ghost" style={{ listStyle: "none", cursor: "pointer" }}>Refuser…</summary>
              <form action={refuseCandidate} className="stack" style={{ marginTop: 8, minWidth: 260 }}>
                <input type="hidden" name="id" value={c.id} />
                {mailOk ? (
                  <>
                    <label className="row small" style={{ gap: 6 }}><input type="checkbox" name="mail" defaultChecked /> Envoyer un e-mail de refus sympa</label>
                    <textarea name="note" rows={3} placeholder="Petit mot perso (facultatif)" />
                  </>
                ) : (
                  <span className="tiny muted">Aucun e-mail ne sera envoyé (envoi d'e-mails pas encore activé).</span>
                )}
                <button className="btn ghost">Confirmer le refus</button>
              </form>
            </details>
            <form action={acceptCandidate} className="row" style={{ alignItems: "flex-end" }}>
              <input type="hidden" name="id" value={c.id} />
              <label className="field small">
                Code promo à créer
                <input name="code" required minLength={4} maxLength={15} defaultValue={proposed[c.id]} style={{ fontFamily: "Space Grotesk", fontWeight: 700, letterSpacing: 1, width: 150 }} />
              </label>
              <label className="row small" style={{ gap: 6, minHeight: 46 }}>
                <input type="checkbox" name="welcome" defaultChecked={promise[c.invite_id]?.welcome ?? true} /> 🎁 Bon de bienvenue ({welcomeParts(s).nowEur} €)
              </label>
              <label className="row small" style={{ gap: 6, minHeight: 46 }}>
                <input type="checkbox" name="tshirt" defaultChecked={promise[c.invite_id]?.tshirt ?? false} /> 👕 T-shirt floqué à son nom
              </label>
              <button className="btn">Accepter</button>
            </form>
          </div>
        </div>
      ))}
      {(invites ?? []).length > 0 && (
        <>
          <h3>Invitations envoyées, pas encore remplies</h3>
          <div className="card list" style={{ paddingTop: 4, paddingBottom: 4 }}>
            {(invites ?? []).map((i: any) => (
              <div key={i.id} className="row between small">
                <span>{[i.name, i.instagram].filter(Boolean).join(" · ") || `Envoyée le ${date(i.created_at)}`}</span>
                <span className="muted" style={{ wordBreak: "break-all" }}>{site}/invitation/{encodeURIComponent(i.token)} · expire le {date(i.expires_at)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
