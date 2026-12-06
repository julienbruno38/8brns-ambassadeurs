import { NextResponse, type NextRequest } from "next/server";
import { adminDb } from "@/lib/supabase/admin";
import { verifyWebhook } from "@/lib/shopify";
import { cancelOrder, normalizeCode, recordRefund, recordSale } from "@/lib/points";

export const runtime = "nodejs";

/**
 * Webhooks Shopify à créer (Paramètres > Notifications > Webhooks, format JSON) vers
 * https://VOTRE-APP/api/webhooks/shopify :
 *  - Paiement de commande (orders/paid)
 *  - Création de remboursement (refunds/create)
 *  - Annulation de commande (orders/cancelled)
 */
export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (!verifyWebhook(raw, request.headers.get("x-shopify-hmac-sha256"))) {
    return NextResponse.json({ error: "signature invalide" }, { status: 401 });
  }
  const topic = request.headers.get("x-shopify-topic");
  const payload = JSON.parse(raw);
  const db = adminDb();

  try {
    if (topic === "orders/paid" || topic === "orders/create") {
      const tags = String(payload.tags ?? "");
      if (tags.includes("paye-en-points")) return NextResponse.json({ ok: true, ignored: "commande en points" });
      // Code tel quel (codes importés, ex. LOU__COACHING) et version simplifiée (codes créés par l'app)
      const raw: string[] = (payload.discount_codes ?? []).map((d: any) => String(d.code).trim().toUpperCase());
      const codes = [...new Set([...raw, ...raw.map((c) => normalizeCode(c))])];
      if (!codes.length) return NextResponse.json({ ok: true, ignored: "sans code" });
      const { data: match } = await db.from("influencers").select("code").in("code", codes).limit(1).maybeSingle();
      if (!match) return NextResponse.json({ ok: true, ignored: "code non ambassadeur" });
      const amount = Number(payload.current_subtotal_price ?? payload.subtotal_price ?? 0);
      const result = await recordSale(db, {
        id: Number(payload.id),
        name: String(payload.name ?? payload.order_number ?? payload.id),
        code: match.code,
        amount,
        email: payload.email ?? payload.customer?.email ?? null,
        createdAt: payload.created_at ?? new Date().toISOString(),
      });
      return NextResponse.json({ ok: true, ...result });
    }

    if (topic === "refunds/create") {
      const lines = (payload.refund_line_items ?? []).reduce((t: number, l: any) => t + Number(l.subtotal ?? 0), 0);
      const tx = (payload.transactions ?? [])
        .filter((t: any) => t.kind === "refund" && t.status === "success")
        .reduce((t: number, x: any) => t + Number(x.amount), 0);
      const amount = lines > 0 ? lines : tx;
      if (amount > 0) await recordRefund(db, Number(payload.order_id), amount);
      return NextResponse.json({ ok: true });
    }

    if (topic === "orders/cancelled") {
      await cancelOrder(db, Number(payload.id));
      return NextResponse.json({ ok: true });
    }
  } catch (e) {
    console.error("Webhook Shopify", topic, e);
    return NextResponse.json({ error: "erreur interne" }, { status: 500 });
  }
  return NextResponse.json({ ok: true, ignored: topic });
}
