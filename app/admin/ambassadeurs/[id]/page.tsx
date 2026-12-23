import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getSettings, LEVEL_LABEL, rateFor, type Level } from "@/lib/points";
import { date, eur, fmt } from "@/lib/format";
import { SOCIALS, ageFrom, socialUrl } from "@/lib/socials";
import { TSHIRT_SIZES } from "@/lib/sizes";
import { deleteAmbassador, saveAmbassadorAdmin } from "../actions";
import { photoUrl } from "@/lib/photos";

const STATUS: Record<string, string> = { active: "Actif", paused: "En pause", pending: "Candidature en attente", refused: "Refusé" };

export default async function Fiche({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; erreur?: string; suppr?: string }> }) {
  const { id } = await params;
  const { ok, erreur, suppr } = await searchParams;
  const { db } = await requireAdmin();
  const s = await getSettings(db);
  const { data: i } = await db.from("influencers").select("*").eq("id", id).maybeSingle();
  if (!i) notFound();
  const [{ data: bal }, { data: orders }, { data: ledger }, { data: referrer }] = await Promise.all([
    db.from("influencer_balances").select("*").eq("influencer_id", id).maybeSingle(),
    db.from("orders").select("*").eq("influencer_id", id).order("created_at", { ascending: false }).limit(10),
    db.from("points_ledger").select("*").eq("influencer_id", id).order("created_at", { ascending: false }).limit(10),
    i.referred_by ? db.from("influencers").select("id, full_name").eq("id", i.referred_by).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const [photo, photoDl] = await Promise.all([photoUrl(db, i.id), photoUrl(db, i.id, true)]);
  const age = ageFrom(i.birth_date);
  const socials: [string, string][] = [];
  const all = { instagram: i.instagram, tiktok: i.tiktok, ...(i.socials ?? {}) } as Record<string, string | null>;
  for (const n of SOCIALS) if (all[n.key]) socials.push([n.label, String(all[n.key])]);
  const hasTshirtCols = "size_tshirt" in i;

  const Line = ({ label, value }: { label: string; value: React.ReactNode }) => (
    <div className="row between small"><span className="muted">{label}</span><span style={{ textAlign: "right" }}>{value || <span className="muted">—</span>}</span></div>
  );

  return (
    <>
      <p className="small"><Link href="/admin/ambassadeurs">← Tous les ambassadeurs</Link></p>
      <div className="row between">
        <div className="row" style={{ gap: 14 }}>
          {photo ? (
            <a href={photo} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo} alt={i.full_name} style={{ width: 84, height: 84, borderRadius: 42, objectFit: "cover" }} />
            </a>
          ) : (
            <div style={{ width: 84, height: 84, borderRadius: 42, background: "var(--card-hi)", display: "grid", placeItems: "center", fontSize: 12 }} className="muted">pas de photo</div>
          )}
          <div>
            <h1 style={{ margin: 0 }}>{i.full_name}</h1>
            {photoDl && <a className="small" href={photoDl}>Télécharger la photo</a>}
          </div>
        </div>
        <span className="tag">{STATUS[i.status] ?? i.status}</span>
      </div>
      {ok && <div className="notice">Fiche enregistrée.</div>}
      {erreur && <div className="error">Enregistrement impossible : la mise à jour de la base (fiche ambassadeur) n'a pas encore été faite.</div>}

      <div className="kpis" style={{ margin: "14px 0" }}>
        <div className="card"><div className="muted">Code promo</div><div className="stat" style={{ fontSize: 24 }}>{i.code ?? "—"}</div></div>
        <div className="card"><div className="muted">Niveau</div><div className="stat" style={{ fontSize: 24 }}>{LEVEL_LABEL[i.level as Level]} · {rateFor(i.level as Level, s)} %</div></div>
        <div className="card"><div className="muted">CA total généré</div><div className="stat" style={{ fontSize: 24 }}>{eur(Number(i.total_sales ?? 0))}</div></div>
        <div className="card"><div className="muted">Points</div><div className="stat" style={{ fontSize: 24 }}>{fmt(bal?.available ?? 0)}</div><div className="tiny muted">+ {fmt(bal?.pending ?? 0)} en attente</div></div>
      </div>

      <div className="grid2" style={{ alignItems: "start" }}>
        <div className="card stack" style={{ gap: 8 }}>
          <h3 style={{ margin: 0 }}>Infos</h3>
          <Line label="E-mail" value={<a href={`mailto:${i.email}`}>{i.email}</a>} />
          <Line label="Téléphone" value={i.phone && <a href={`tel:${i.phone}`}>{i.phone}</a>} />
          <Line label="Date de naissance" value={i.birth_date && `${date(i.birth_date)}${age !== null ? ` (${age} ans)` : ""}`} />
          {socials.map(([label, v]) => {
            const url = socialUrl(label.toLowerCase(), v) ?? (/^https?:/.test(v) ? v : null);
            return <Line key={label} label={label} value={url ? <a href={url} target="_blank" rel="noreferrer">{v}</a> : v} />;
          })}
          <Line label="Adresse" value={[i.address1, [i.zip, i.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")} />
          <Line label="Point relais" value={i.relay_point} />
          <Line label="Taille haut" value={i.size_top} />
          <Line label="Taille bas" value={i.size_bottom} />
          <Line label="Pointure" value={i.size_shoes} />
          <Line label="Ambassadeur depuis" value={i.accepted_at && date(i.accepted_at)} />
          <Line label="Parrainé par" value={referrer && <Link href={`/admin/ambassadeurs/${referrer.id}`}>{referrer.full_name}</Link>} />
        </div>

        <form action={saveAmbassadorAdmin} className="card stack">
          <h3 style={{ margin: 0 }}>👕 T-shirt et suivi</h3>
          <input type="hidden" name="id" value={i.id} />
          {!hasTshirtCols && <div className="error small">À activer : la mise à jour de la base pour la fiche ambassadeur n'a pas encore été faite.</div>}
          <label className="field">
            Taille de T-shirt (coupe oversize)
            <select name="size_tshirt" defaultValue={i.size_tshirt ?? ""}>
              <option value="">Non renseignée</option>
              {TSHIRT_SIZES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className="row small" style={{ gap: 6 }}><input type="checkbox" name="tshirt_gift" defaultChecked={!!i.tshirt_gift} /> T-shirt floqué à son nom offert</label>
          <label className="row small" style={{ gap: 6 }}><input type="checkbox" name="tshirt_sent" defaultChecked={!!i.tshirt_sent_at} /> T-shirt floqué envoyé{i.tshirt_sent_at ? ` (le ${date(i.tshirt_sent_at)})` : ""}</label>
          <label className="field">Note interne (visible seulement par toi)<textarea name="admin_note" rows={4} defaultValue={i.admin_note ?? ""} /></label>
          <button className="btn">Enregistrer</button>
        </form>
      </div>

      {[["Présentation", i.presentation], ["Palmarès sportif", i.palmares], ["Proposition de projet", i.project]].some(([, v]) => v) && (
        <div className="card stack" style={{ marginTop: 14, gap: 10 }}>
          <h3 style={{ margin: 0 }}>Sa candidature</h3>
          {[["Présentation", i.presentation], ["Palmarès sportif", i.palmares], ["Proposition de projet", i.project]]
            .filter(([, v]) => v)
            .map(([label, v]) => (
              <div key={label as string}>
                <div className="tiny muted" style={{ textTransform: "uppercase", letterSpacing: 1 }}>{label}</div>
                <div style={{ whiteSpace: "pre-wrap" }}>{v}</div>
              </div>
            ))}
        </div>
      )}

      <div className="grid2" style={{ alignItems: "start", marginTop: 14 }}>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Dernières ventes</h3>
          <div className="list small">
            {(orders ?? []).length === 0 && <div className="muted">Aucune vente enregistrée dans l'app.</div>}
            {(orders ?? []).map((o: any) => (
              <div key={o.id} className="row between"><span>{o.order_name ?? `#${o.id}`} · {date(o.created_at)}</span><b>{eur(Number(o.amount) - Number(o.refunded))}</b></div>
            ))}
          </div>
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Derniers mouvements de points</h3>
          <div className="list small">
            {(ledger ?? []).length === 0 && <div className="muted">Aucun mouvement.</div>}
            {(ledger ?? []).map((l: any) => (
              <div key={l.id} className="row between"><span>{l.label ?? l.kind} · {date(l.created_at)}</span><b>{l.delta > 0 ? "+" : ""}{fmt(l.delta)}</b></div>
            ))}
          </div>
        </div>
      </div>
      <details className="card" id="supprimer" style={{ marginTop: 20, border: "1px solid var(--bad)" }} open={!!suppr}>
        <summary style={{ fontWeight: 700, cursor: "pointer", color: "var(--bad)" }}>🗑️ Supprimer cet ambassadeur</summary>
        <form action={deleteAmbassador} className="stack" style={{ marginTop: 12, maxWidth: 520 }}>
          <input type="hidden" name="id" value={i.id} />
          <p className="small">
            Suppression <b>définitive</b> : sa fiche, ses ventes enregistrées dans l'app, ses points, ses défis, ses compét de l'agenda et sa photo sont effacés, et il ne peut plus se connecter à l'app.
            Si tu veux seulement le mettre de côté, garde-le plutôt et note-le dans la note interne.
          </p>
          {i.code && (
            <label className="row small" style={{ gap: 6 }}>
              <input type="checkbox" name="deactivate_code" /> Désactiver aussi son code promo {i.code} sur la boutique (réactivable dans Shopify)
            </label>
          )}
          <label className="field">
            Pour confirmer, tape son prénom : <b>{i.full_name.split(" ")[0]}</b>
            <input name="confirm" required autoComplete="off" />
          </label>
          {suppr === "confirm" && <div className="error small">Le prénom tapé ne correspond pas, rien n'a été supprimé.</div>}
          {suppr === "erreur" && <div className="error small">La suppression a échoué, rien n'a été supprimé.</div>}
          <button className="btn" style={{ background: "var(--bad)" }}>Supprimer définitivement</button>
        </form>
      </details>
    </>
  );
}
