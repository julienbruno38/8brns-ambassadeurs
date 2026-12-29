import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { LEVEL_LABEL, type Level } from "@/lib/points";
import { eur } from "@/lib/format";
import { photoUrls } from "@/lib/photos";

const STATUS: Record<string, string> = { active: "Actif", paused: "En pause", pending: "Candidature", refused: "Refusé" };

export default async function Ambassadeurs({ searchParams }: { searchParams: Promise<{ q?: string; tous?: string; supprime?: string; code?: string }> }) {
  const { q, tous, supprime, code } = await searchParams;
  const { db } = await requireAdmin();
  let query = db.from("influencers").select("*").order("full_name");
  if (!tous) query = query.in("status", ["active", "paused"]);
  const { data } = await query;
  const term = (q ?? "").trim().toLowerCase();
  const rows = (data ?? []).filter((i: any) => !term || [i.full_name, i.email, i.code, i.instagram].some((x) => String(x ?? "").toLowerCase().includes(term)));
  const photos = await photoUrls(db, rows.map((i: any) => i.id));
  const toSend = rows.filter((i: any) => i.tshirt_gift && !i.tshirt_sent_at);

  return (
    <>
      <div className="row between">
        <h1>Ambassadeurs</h1>
        <a className="btn small" href="/admin/ambassadeurs/pdf">Télécharger le PDF</a>
      </div>
      {supprime && <div className="notice" style={{ marginBottom: 12 }}>{supprime} a été supprimé·e.{code === "off" ? " Son code promo est désactivé sur la boutique." : code === "erreur" ? " ⚠️ Son code promo n'a pas pu être désactivé : fais-le dans Shopify." : ""}</div>}
      <form className="row" style={{ marginBottom: 12 }}>
        <input name="q" defaultValue={q ?? ""} placeholder="Rechercher un nom, un code, un e-mail…" style={{ flex: 1, minWidth: 220 }} />
        <label className="row small" style={{ gap: 6 }}><input type="checkbox" name="tous" defaultChecked={!!tous} /> Inclure candidatures et refusés</label>
        <button className="btn small">Filtrer</button>
      </form>
      {toSend.length > 0 && (
        <div className="notice" style={{ marginBottom: 12 }}>
          👕 T-shirt floqué à envoyer : {toSend.map((i: any) => `${i.full_name} (${i.size_tshirt ?? "taille ?"})`).join(", ")}
        </div>
      )}
      <div className="card scroll" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr><th>Ambassadeur</th><th>Code</th><th>Niveau</th><th>CA total</th><th>T-shirt oversize</th><th>Statut</th><th></th></tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={7} className="muted">Aucun ambassadeur.</td></tr>}
            {rows.map((i: any) => (
              <tr key={i.id}>
                <td>
                  <div className="row" style={{ gap: 10, flexWrap: "nowrap" }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {photos[i.id] ? <img src={photos[i.id]} alt="" style={{ width: 36, height: 36, borderRadius: 18, objectFit: "cover", flex: "none" }} /> : <span style={{ width: 36, height: 36, borderRadius: 18, background: "var(--card-hi)", flex: "none" }} />}
                    <div><Link href={`/admin/ambassadeurs/${i.id}`} style={{ color: "inherit" }}><b>{i.full_name}</b></Link><div className="tiny muted">{i.email}</div></div>
                  </div>
                </td>
                <td>{i.code ?? <span className="muted">—</span>}</td>
                <td>{LEVEL_LABEL[i.level as Level]}</td>
                <td>{eur(Number(i.total_sales ?? 0))}</td>
                <td>
                  {i.size_tshirt ? <b>{i.size_tshirt}</b> : <span className="muted">non renseignée</span>}
                  {i.tshirt_gift && <div className="tiny">{i.tshirt_sent_at ? "👕 floqué envoyé" : "👕 floqué à envoyer"}</div>}
                </td>
                <td><span className="tag">{STATUS[i.status] ?? i.status}</span></td>
                <td><Link className="btn small ghost" href={`/admin/ambassadeurs/${i.id}`}>Voir la fiche</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
