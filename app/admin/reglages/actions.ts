"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { evaluateChallenges } from "@/lib/points";

const FIELDS = ["rate_bronze", "rate_argent", "rate_or", "threshold_argent", "threshold_or", "points_per_euro", "welcome_points", "customer_discount", "pending_days", "referral_points", "referral_sales"] as const;

export async function saveSettings(form: FormData) {
  const { db } = await requireAdmin();
  const update: Record<string, number | string> = { updated_at: new Date().toISOString() };
  for (const f of FIELDS) {
    const n = Number(String(form.get(f) ?? "").replace(",", "."));
    if (Number.isFinite(n) && n >= 0) update[f] = n;
  }
  await db.from("settings").update(update).eq("id", 1);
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
