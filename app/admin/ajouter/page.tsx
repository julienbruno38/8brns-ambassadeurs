import { welcomeParts } from "@/lib/welcome";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/points";
import { addAmbassador } from "./actions";

export default async function Ajouter({ searchParams }: { searchParams: Promise<{ ok?: string; erreur?: string }> }) {
  const { ok, erreur } = await searchParams;
  const { db } = await requireAdmin();
  const s = await getSettings(db);
  return (
    <>
      <h1>Ajouter un ambassadeur</h1>
      <p className="muted">
        Pour ajouter quelqu'un directement, sans candidature. Si le code existe déjà sur la boutique, il est rattaché ; sinon il est créé
        (remise client {s.customer_discount} %). La personne reçoit l'e-mail de bienvenue tout de suite.
      </p>
      {ok && <div className="notice">✓ {ok}</div>}
      {erreur && <div className="error">Pas ajouté : {erreur}</div>}
      <form action={addAmbassador} className="card stack" style={{ maxWidth: 520 }}>
        <div className="grid2">
          <label className="field">Prénom<input name="first_name" required autoComplete="off" /></label>
          <label className="field">Nom<input name="last_name" autoComplete="off" /></label>
        </div>
        <label className="field">E-mail<input name="email" type="email" required autoComplete="off" /></label>
        <label className="field">Code promo<input name="code" required placeholder="Ex. JB10" style={{ textTransform: "uppercase" }} autoComplete="off" /></label>
        <label className="field">CA déjà généré avec ce code (facultatif, en €)<input name="sales" inputMode="decimal" placeholder="0" /></label>
        <label className="row small"><input type="checkbox" name="welcome" defaultChecked /> Bon de bienvenue ({welcomeParts(s).nowEur} €)</label>
        <button className="btn">Ajouter l'ambassadeur</button>
      </form>
    </>
  );
}
