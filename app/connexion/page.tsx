import { sendMagicLink } from "./actions";

const ERRORS: Record<string, string> = {
  inconnu: "Aucun compte ambassadeur pour cet e-mail. Utilise le lien d'invitation reçu de la marque.",
  attente: "Ta candidature est en cours de validation. Tu recevras un e-mail dès qu'elle est acceptée.",
  inactif: "Ton compte ambassadeur n'est pas actif. Contacte la marque.",
  lien: "Le lien de connexion a expiré. Demande-en un nouveau.",
  patience: "Un lien vient déjà d'être envoyé. Attends une minute avant d'en demander un autre, et regarde aussi tes spams.",
  envoi: "L'e-mail n'a pas pu être envoyé. Réessaie dans quelques minutes.",
};

export default async function Connexion({ searchParams }: { searchParams: Promise<{ erreur?: string; envoye?: string }> }) {
  const { erreur, envoye } = await searchParams;
  return (
    <div className="phone">
      <main className="stack" style={{ justifyContent: "center", paddingTop: 60 }}>
        <div className="brand">8BRNS</div>
        <h1>Espace ambassadeur</h1>
        {erreur && ERRORS[erreur] && <div className="error">{ERRORS[erreur]}</div>}
        {envoye ? (
          <div className="notice">Lien envoyé. Ouvre l'e-mail sur ce téléphone pour te connecter.</div>
        ) : (
          <form action={sendMagicLink} className="stack">
            <label className="field">
              Ton e-mail
              <input name="email" type="email" required autoComplete="email" />
            </label>
            <button className="btn block">Recevoir mon lien de connexion</button>
          </form>
        )}
        <p className="small muted">Pas encore ambassadeur ? <a href="/devenir-ambassadeur">Candidater</a></p>
      </main>
    </div>
  );
}
