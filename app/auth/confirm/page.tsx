import { confirmLink } from "./actions";

/**
 * Lien des e-mails (connexion, invitation) : /auth/confirm?token_hash=...&type=...
 * La connexion ne se fait qu'au clic sur le bouton : les antivirus et messageries
 * qui « ouvrent » les liens à l'avance ne peuvent donc plus consommer le lien.
 */
export default async function Confirm({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string; type?: string }>;
}) {
  const { token_hash, type } = await searchParams;
  return (
    <div className="phone">
      <main className="stack" style={{ justifyContent: "center", paddingTop: 60 }}>
        <div className="brand">8BRNS</div>
        <h1>Connexion</h1>
        {token_hash ? (
          <form action={confirmLink} className="stack">
            <input type="hidden" name="token_hash" value={token_hash} />
            <input type="hidden" name="type" value={type ?? "email"} />
            <button className="btn block">Me connecter</button>
          </form>
        ) : (
          <div className="error">Ce lien est incomplet. Demande un nouveau lien de connexion.</div>
        )}
        <p className="small muted">
          <a href="/connexion">Demander un nouveau lien</a>
        </p>
      </main>
    </div>
  );
}
