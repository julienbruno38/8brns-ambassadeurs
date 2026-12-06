"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireInfluencer } from "@/lib/auth";
import { getSettings } from "@/lib/points";
import { createPointsOrder, getVariants } from "@/lib/shopify";

export async function placeOrder(form: FormData) {
  const { inf, db } = await requireInfluencer();
  let lines: { variantId: string; quantity: number }[] = [];
  try {
    lines = (JSON.parse(String(form.get("lines") ?? "[]")) as any[])
      .map((l) => ({ variantId: String(l.variantId), quantity: Math.max(1, Math.min(5, Number(l.quantity) || 1)) }))
      .slice(0, 20);
  } catch {
    redirect("/app/boutique?erreur=panier");
  }
  if (!lines.length) redirect("/app/boutique?erreur=panier");
  if (!inf.address1 || !inf.zip || !inf.city || !inf.relay_point) redirect("/app/profil?manque=adresse");

  const s = await getSettings(db);
  const variants = await getVariants(lines.map((l) => l.variantId));
  if (variants.length !== lines.length || variants.some((v) => !v.available)) redirect("/app/boutique?erreur=stock");
  const total = lines.reduce((sum, l) => sum + variants.find((v) => v.id === l.variantId)!.price * l.quantity, 0);
  const points = Math.round(total * s.points_per_euro);

  const { data: bal } = await db.from("influencer_balances").select("available").eq("influencer_id", inf.id).single();
  if ((bal?.available ?? 0) < points) redirect("/app/boutique?erreur=solde");

  // On réserve les points avant de créer la commande, et on les rend si Shopify refuse.
  const { data: hold } = await db
    .from("points_ledger")
    .insert({ influencer_id: inf.id, delta: -points, kind: "redeem", label: "Commande en points" })
    .select("id")
    .single();
  try {
    const [firstName, ...rest] = inf.full_name.split(" ");
    const order = await createPointsOrder({
      email: inf.email,
      firstName,
      lastName: rest.join(" ") || firstName,
      address1: inf.address1,
      zip: inf.zip,
      city: inf.city,
      phone: inf.phone,
      relayPoint: inf.relay_point,
      lines,
      note: `Commande ambassadeur ${inf.full_name} (${inf.code}) payée avec ${points} points`,
    });
    await db.from("points_ledger").update({ label: `Commande ${order.name} en points` }).eq("id", hold!.id);
    await db.from("redemptions").insert({
      influencer_id: inf.id,
      points,
      amount: total,
      shopify_order_name: order.name,
      items: lines.map((l) => ({ ...l, title: variants.find((v) => v.id === l.variantId)!.title })),
    });
  } catch (e) {
    await db.from("points_ledger").delete().eq("id", hold!.id);
    console.error(e);
    redirect("/app/boutique?erreur=shopify");
  }
  revalidatePath("/app", "layout");
  redirect("/app/boutique?ok=1");
}
