import { welcomeParts } from "@/lib/welcome";
import { requireAdmin } from "@/lib/auth";
import { getSettings, levelFor, LEVEL_LABEL, normalizeCode } from "@/lib/points";
import { listShopCodes, shopifyConfigured, type ShopCode } from "@/lib/shopify";
import { eur } from "@/lib/format";
import { backfillMonth, importCodes } from "./actions";

export const dynamic = "force-dynamic";

/** Codes qui ne ressemblent pas à des codes d'influenceurs (cartes cadeaux, newsletter…), masqués par défaut. */
const looksGeneric = (c: ShopCode) => /^[0-9A-F]{10,}$/i.test(c.code) || /BIENVENUE|WELCOME|NEWSLETTER|NOEL|BLACK|SOLDES/i.test(c.code);

export default async function ImportShopify({ searchParams }: { searchParams: Promise<{ importes?: string; erreurs?: string; tout?: string; rattrapage?: string }> }) {
  const { importes, erreurs, tout, rattrapage } = await searchParams;
  const { db } = await requireAdmin();

  let codes: ShopCode[] = [];
  let loadError: string | null = null;
  const loadCodes = async () => {
    if (!shopifyConfigured()) loadError = "La boutique Shopify n'est pas reliée.";
    else {
      try { codes = await listShopCodes(); } catch (e) { loadError = (e as Error).message.slice(0, 300); }
    }
  };
  const [s, { data: existing }] = await Promise.all([getSettings(db), db.from("influencers").select("code"), loadCodes()]);
  const taken = new Set((existing ?? []).map((i: any) => i.code).filter(Boolean));
  const salesKnown = codes.some((c) => c.sales !== null);

  const rows = codes
    .filter((c) => !taken.has(c.code.toUpperCase()) && !taken.has(normalizeCode(c.code)))
    .filter((c) => tout || (!looksGeneric(c) && c.status !== "EXPIRED"))
    .sort((a, b) => (b.sales ?? 0) - (a.sales ?? 0) || b.uses - a.uses);

  return (
    <>
      <h1>Importer des codes Shopify</h1>
      <p className="muted">
        Pour vos influenceurs qui ont déjà un code promo sur la boutique. Cochez ceux à ajouter, indiquez leur nom et leur e-mail :
        ils deviennent ambassadeurs actifs avec leur code actuel (rien ne change pour leurs abonnés), et leur niveau est calculé
        d'après le chiffre d'affaires déjà généré (Argent dès {eur(s.threshold_argent)}, Or dès {eur(s.threshold_or)}).
      </p>
      <form action={backfillMonth} className="card stack" style={{ gap: 8 }}>
        <b>Classement « Ce mois » : rattraper les ventes déjà passées ce mois-ci</b>
        <div className="small muted">
          Compte les commandes du mois faites avec le code de chaque ambassadeur avant leur arrivée dans l'app.
          Elles comptent seulement dans le classement du mois : pas de points, pas de défis, aucun effet sur le niveau.
          Vous pouvez relancer sans risque (rien n'est compté deux fois).
        </div>
        <button className="btn" style={{ alignSelf: "flex-start" }}>Rattraper les ventes du mois</button>
      </form>
      {rattrapage && <div className="notice">{rattrapage} vente(s) du mois rattrapée(s) dans le classement.</div>}
      {importes && <div className="notice">{importes} ambassadeur(s) importé(s).</div>}
      {erreurs && <div className="error">Non importés : {erreurs}</div>}
      {loadError && <div className="error">Impossible de lire les codes de la boutique : {loadError}</div>}
      {!salesKnown && codes.length > 0 && (
        <div className="card small">
          Shopify ne donne pas le chiffre d'affaires total par code avec cette version : la colonne CA est à remplir ou corriger
          à la main (vous le trouvez dans Shopify, Analyses, Ventes par code de réduction).
        </div>
      )}

      <form action={importCodes} className="stack">
        <div className="card" style={{ overflowX: "auto", padding: 0 }}>
          <table>
            <thead>
              <tr><th></th><th>Code</th><th>Utilisations</th><th>CA généré (€)</th><th>Niveau</th><th>Prénom et nom</th><th>E-mail</th></tr>
            </thead>
            <tbody>
              {rows.map((c, i) => (
                <tr key={c.id}>
                  <td>
                    <input type="hidden" name="row" value={i} />
                    <input type="hidden" name={`code_${i}`} value={c.code} />
                    <input type="hidden" name={`id_${i}`} value={c.id} />
                    <input type="hidden" name={`uses_${i}`} value={c.uses} />
                    <input type="checkbox" name={`sel_${i}`} aria-label={`Importer ${c.code}`} />
                  </td>
                  <td>
                    <b className="display">{c.code}</b>
                    <div className="tiny muted">{c.title}{c.percent !== null ? ` · -${c.percent} %` : ""}{c.status !== "ACTIVE" ? ` · ${c.status.toLowerCase()}` : ""}</div>
                  </td>
                  <td>{c.uses}</td>
                  <td><input name={`sales_${i}`} inputMode="decimal" defaultValue={c.sales !== null ? Math.round(c.sales) : ""} placeholder="0" style={{ width: 100 }} /></td>
                  <td>{c.sales !== null ? LEVEL_LABEL[levelFor(c.sales, s)] : "selon CA"}</td>
                  <td><input name={`name_${i}`} placeholder="Prénom Nom" style={{ width: 160 }} /></td>
                  <td><input name={`email_${i}`} type="email" placeholder="e-mail" style={{ width: 200 }} /></td>
                </tr>
              ))}
              {rows.length === 0 && !loadError && (
                <tr><td colSpan={7} className="muted">Aucun code à importer.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="tiny muted">
          {tout ? <a href="/admin/import">Masquer les codes expirés et les codes génériques</a> : <a href="/admin/import?tout=1">Afficher aussi les codes expirés et les codes génériques (cartes cadeaux, newsletter…)</a>}
        </p>
        <div className="card stack" style={{ gap: 8 }}>
          <label className="row small"><input type="checkbox" name="welcome" /> Leur offrir aussi le bon de bienvenue ({welcomeParts(s).nowEur} €)</label>
          <label className="row small"><input type="checkbox" name="past_points" /> Leur donner des points pour leurs ventes passées (CA × taux de leur niveau)</label>
          <label className="row small"><input type="checkbox" name="send_email" /> Leur envoyer tout de suite l'e-mail de bienvenue pour se connecter</label>
        </div>
        <button className="btn">Importer la sélection</button>
      </form>
    </>
  );
}
