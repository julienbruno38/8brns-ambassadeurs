import type { Settings } from "@/lib/points";
import { welcomeParts } from "@/lib/welcome";
import { createInvite } from "@/app/admin/candidatures/actions";

/** Invitation par e-mail : Julien saisit l'adresse, la personne remplit elle-même sa fiche. */
export default function InviteForm(props: { s: Settings; mailOk: boolean; from?: "ajouter"; envoye?: string; erreur?: string; lien?: string }) {
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  return (
    <>
      <h3>Inviter un futur ambassadeur</h3>
      <p className="tiny muted" style={{ margin: 0 }}>
        {props.mailOk
          ? "Entrez seulement son e-mail. La personne reçoit tout de suite une invitation signée Julien (programme, appli, cadeaux cochés) et remplit elle-même sa fiche : prénom, nom, réseaux… Sa fiche arrive dans Candidatures, avec un code promo déjà proposé (prénom + 10) : vous n'avez plus qu'à accepter."
          : "L'envoi d'e-mails n'est pas encore activé : vous obtenez le lien à envoyer vous-même."}
      </p>
      <form action={createInvite} className="stack" style={{ gap: 10 }}>
        {props.from && <input type="hidden" name="from" value={props.from} />}
        <div className="row" style={{ alignItems: "flex-end" }}>
          <label className="field" style={{ color: "var(--muted)" }}>E-mail<input name="email" type="email" required placeholder="prenom@mail.com" autoComplete="off" /></label>
        </div>
        <div className="row" style={{ alignItems: "center" }}>
          <label className="row small" style={{ gap: 6, color: "var(--muted)" }}><input type="checkbox" name="welcome" /> 🎁 Bon de bienvenue ({welcomeParts(props.s).nowEur} €)</label>
          <label className="row small" style={{ gap: 6, color: "var(--muted)" }}><input type="checkbox" name="tshirt" /> 👕 T-shirt floqué à son nom</label>
          <button className="btn accent">Envoyer l'invitation</button>
        </div>
      </form>
      {props.envoye && <div className="notice">✓ Invitation envoyée à {props.envoye}. Sa fiche arrivera dans Candidatures, avec les cadeaux déjà cochés.</div>}
      {props.erreur && <div className="error">{props.erreur}</div>}
      {props.lien && (
        <div className="stack" style={{ gap: 4, background: "var(--well)", borderRadius: 10, padding: 12 }}>
          <div className="display" style={{ color: "var(--accent)", wordBreak: "break-all" }}>{site}/invitation/{encodeURIComponent(props.lien)}</div>
          <div className="tiny muted">Valable 30 jours, utilisable une fois. Vous pouvez aussi le copier et l'envoyer par message Instagram ou SMS.</div>
        </div>
      )}
    </>
  );
}
