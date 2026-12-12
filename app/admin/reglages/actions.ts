"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { evaluateChallenges, releasePendingPoints } from "@/lib/points";

const FIELDS = ["rate_bronze", "rate_argent", "rate_or", "threshold_argent", "threshold_or", "points_per_euro", "welcome_points", "customer_discount", "pending_days", "referral_points", "referral_sales"] as const;

export async function saveSettings(form: FormData) {
  const { db } = await requireAdmin();
  const update: Record<string, number | string> = { updated_at: new Date().toISOString() };
  for (const f of FIELDS) {
    const n = Number(String(form.get(f) ?? "").replace(",", "."));
    if (Number.isFinite(n) && n >= 0) update[f] = n;
  }
  const { data: before } = await db.from("settings").select("pending_days").eq("id", 1).single();
  await db.from("settings").update(update).eq("id", 1);
  // Délai d'attente changé : on recalcule la date de déblocage des ventes encore en attente (date de commande + nouveau délai).
  if (typeof update.pending_days === "number" && before && Number(before.pending_days) !== update.pending_days) {
    const days = update.pending_days;
    const { data: pending } = await db.from("orders").select("id, created_at").eq("status", "pending");
    for (const o of pending ?? []) {
      const at = new Date(new Date(o.created_at).getTime() + days * 86400_000).toISOString();
      await db.from("orders").update({ available_at: at }).eq("id", o.id);
      await db.from("points_ledger").update({ available_at: at }).eq("order_id", o.id).eq("status", "pending");
    }
    await releasePendingPoints(db);
  }
  revalidatePath("/", "layout");
}

export async function adjustPoints(form: FormData) {
  const { db } = await requireAdmin();
  const id = String(form.get("influencer_id"));
  const delta = Math.round(Number(form.get("delta")));
  const label = String(form.get("label") ?? "").trim() || "Ajustement de la marque";
  if (!id || !delta) return;
  await db.from("points_ledger").insert({ influencer_id: id, delta, kind: "manual", label });
  await evaluateChallenges(db, id);
  revalidatePath("/admin", "layout");
}

export async function setStatus(form: FormData) {
  const { db } = await requireAdmin();
  await db.from("influencers").update({ status: String(form.get("status")) }).eq("id", String(form.get("id")));
  revalidatePath("/admin", "layout");
}
