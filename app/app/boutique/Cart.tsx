"use client";
import { useMemo, useState } from "react";
import type { ShopProduct } from "@/lib/shopify";
import { placeOrder } from "./actions";

export default function Cart({ products, available, ppe }: { products: ShopProduct[]; available: number; ppe: number }) {
  const [cart, setCart] = useState<Record<string, number>>({});
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const variants = useMemo(() => new Map(products.flatMap((p) => p.variants.map((v) => [v.id, { ...v, product: p.title }]))), [products]);
  const total = Object.entries(cart).reduce((s, [id, q]) => s + Math.round((variants.get(id)?.price ?? 0) * ppe) * q, 0);
  const count = Object.values(cart).reduce((a, b) => a + b, 0);

  const add = (p: ShopProduct) => {
    const id = chosen[p.id] ?? p.variants.find((v) => v.available)?.id;
    if (!id) return;
    setCart((c) => ({ ...c, [id]: (c[id] ?? 0) + 1 }));
  };
  const remove = (id: string) => setCart((c) => { const n = { ...c }; delete n[id]; return n; });

  return (
    <>
      <div className="grid2">
        {products.map((p) => {
          const options = p.variants.filter((v) => v.available);
          const current = variants.get(chosen[p.id] ?? options[0]?.id ?? "");
          return (
            <div key={p.id} className="card" style={{ padding: 0, overflow: "hidden", display: "flex", flexDirection: "column" }}>
              {p.image ? <img src={p.image} alt={p.title} style={{ width: "100%", aspectRatio: "1", objectFit: "cover" }} /> : <div style={{ aspectRatio: "1", background: "#E3DED3" }} />}
              <div className="stack" style={{ padding: 10, gap: 6, flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{p.title}</div>
                <div className="small muted">{current ? `${Math.round(current.price * ppe).toLocaleString("fr-FR")} pts` : "Épuisé"}</div>
                {options.length > 1 && (
                  <select aria-label={`Taille de ${p.title}`} value={chosen[p.id] ?? options[0].id} onChange={(e) => setChosen((c) => ({ ...c, [p.id]: e.target.value }))} style={{ padding: "8px 10px" }}>
                    {options.map((v) => <option key={v.id} value={v.id}>{v.title}</option>)}
                  </select>
                )}
                <button type="button" className="btn ghost small" disabled={!options.length} onClick={() => add(p)} style={{ marginTop: "auto" }}>Ajouter</button>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ height: 120 }} />
      <form action={placeOrder} className="card dark stack" style={{ position: "fixed", left: 12, right: 12, bottom: 84, maxWidth: 456, margin: "0 auto", gap: 8, zIndex: 9 }}>
        <input type="hidden" name="lines" value={JSON.stringify(Object.entries(cart).map(([variantId, quantity]) => ({ variantId, quantity })))} />
        {count > 0 && (
          <div className="tiny" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {Object.entries(cart).map(([id, q]) => (
              <button type="button" key={id} onClick={() => remove(id)} className="tag" style={{ border: 0, cursor: "pointer" }} aria-label={`Retirer ${variants.get(id)?.product}`}>
                {q} × {variants.get(id)?.product} {variants.get(id)?.title !== "Default Title" ? variants.get(id)?.title : ""} ✕
              </button>
            ))}
          </div>
        )}
        <div className="row between" style={{ flexWrap: "nowrap" }}>
          <div>
            <div className="tiny muted">Panier · livraison offerte en point relais</div>
            <b>{count ? `${count} article(s) · ${total.toLocaleString("fr-FR")} pts` : "Vide"}</b>
            {total > available && <div className="tiny" style={{ color: "#FFB4AB" }}>Il te manque {(total - available).toLocaleString("fr-FR")} pts</div>}
          </div>
          <button className="btn accent" disabled={!count || total > available}>Commander</button>
        </div>
      </form>
    </>
  );
}
