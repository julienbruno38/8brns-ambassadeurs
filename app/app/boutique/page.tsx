import { requireInfluencer } from "@/lib/auth";
import { getSettings } from "@/lib/points";
import { listProducts, shopifyConfigured, type ShopProduct } from "@/lib/shopify";
import { fmt, date } from "@/lib/format";
import Cart from "./Cart";

const ERRORS: Record<string, string> = {
  panier: "Ton panier est vide.",
  stock: "Un article n'est plus disponible, retire-le du panier.",
  solde: "Tu n'as pas assez de points pour ce panier.",
  shopify: "La commande n'a pas pu être créée. Tes points n'ont pas été débités, réessaie plus tard.",
};

export default async function Boutique({ searchParams }: { searchParams: Promise<{ erreur?: string; ok?: string }> }) {
  const { erreur, ok } = await searchParams;
  const { inf, db } = await requireInfluencer();
  const s = await getSettings(db);
  const { data: bal } = await db.from("influencer_balances").select("available").eq("influencer_id", inf.id).single();
  const { data: past } = await db.from("redemptions").select("*").eq("influencer_id", inf.id).order("created_at", { ascending: false }).limit(5);
  let products: ShopProduct[] = [];
  let loadError = !shopifyConfigured();
  if (!loadError) {
    try { products = await listProducts(); } catch { loadError = true; }
  }

  return (
    <div className="stack">
      <div className="row between"><h2>Boutique</h2><b>{fmt(bal?.available ?? 0)} pts</b></div>
      <p className="small muted">{s.points_per_euro} points = 1 €. Tu choisis ce que tu portes, livraison offerte en point relais.</p>
      {ok && <div className="notice">Commande passée ! Tu la reçois comme une commande normale du site.</div>}
      {erreur && ERRORS[erreur] && <div className="error">{ERRORS[erreur]}</div>}
      {loadError ? <div className="error">Le catalogue est momentanément indisponible.</div> : <Cart products={products} available={bal?.available ?? 0} ppe={s.points_per_euro} />}
      {(past ?? []).length > 0 && (
        <>
          <h3>Mes commandes en points</h3>
          <div className="card list" style={{ paddingTop: 4, paddingBottom: 4 }}>
            {(past ?? []).map((r: any) => (
              <div key={r.id} className="row between"><span>{r.shopify_order_name} · {date(r.created_at)}</span><b>{fmt(r.points)} pts</b></div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
