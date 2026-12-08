import { requireAdmin } from "@/lib/auth";
import { mailConfigured } from "@/lib/mail";
import { sendTeamEmail } from "./actions";

const DEFAULT = {
  subject: "🔔 Nouveau petit défi : +10 pts offerts",
  title: "Active les notifications, +10 pts 🔔",
  body: "Nouveau petit défi dans l'app : active les notifications et gagne 10 points tout de suite.\n\nC'est simple : ouvre l'app ambassadeur (idéalement installée sur l'écran d'accueil de ton téléphone), va dans « Mon profil » puis touche « Activer les notifications ».\n\nTu seras prévenu à chaque vente avec ton code et à chaque nouveau défi, pour ne rien rater 💪",
};

export default async function Message({ searchParams }: { searchParams: Promise<{ envoye?: string; sur?: string; erreur?: string }> }) {
  const { envoye, sur, erreur } = await searchParams;
  const { db } = await requireAdmin();
  const [{ count: actives }, { data: subs }, { data: infs }] = await Promise.all([
    db.from("influencers").select("id", { count: "exact", head: true }).eq("status", "active"),
    db.from("push_subscriptions").select("influencer_id"),
    db.from("influencers").select("id").eq("status", "active"),
  ]);
  const withPush = new Set((subs ?? []).map((s: any) => s.influencer_id));
  const noNotif = (infs ?? []).filter((i: any) => !withPush.has(i.id)).length;

  return (
    <>
      <h1>E-mail à la team</h1>
      {envoye && <div className="notice">E-mail envoyé à {envoye} ambassadeur{Number(envoye) > 1 ? "s" : ""} sur {sur}.</div>}
      {erreur === "cle" && <div className="error">L'envoi d'e-mails n'est pas activé (clé Brevo manquante).</div>}
      {erreur === "champs" && <div className="error">Il manque l'objet ou le message.</div>}
      {!mailConfigured() && <div className="error">L'envoi d'e-mails n'est pas activé (clé Brevo manquante).</div>}
      <p className="muted small">{actives ?? 0} ambassadeurs actifs, dont {noNotif} sans notifications activées. L'e-mail part de « 8BRNS Ambassadeurs », commence par « Salut [prénom] », se termine par ta signature et un bouton « Ouvrir l'app ».</p>
      <form action={sendTeamEmail} className="card stack" style={{ maxWidth: 680 }}>
        <label className="field">Objet<input name="subject" required defaultValue={DEFAULT.subject} /></label>
        <label className="field">Titre dans l'e-mail<input name="title" defaultValue={DEFAULT.title} /></label>
        <label className="field">Message<textarea name="body" required rows={8} defaultValue={DEFAULT.body} /></label>
        <label className="row small" style={{ gap: 6 }}><input type="checkbox" name="only_no_notif" defaultChecked /> Seulement ceux qui n'ont pas encore activé les notifications ({noNotif})</label>
        <button className="btn">Envoyer l'e-mail</button>
      </form>
    </>
  );
}
