"use server";
import { revalidatePath } from "next/cache";
import { requireInfluencer } from "@/lib/auth";
import { evaluateChallenges, periodKey, type Challenge } from "@/lib/points";

/** L'ambassadeur envoie la preuve d'un défi à valider par la marque. */
export async function submitProof(form: FormData) {
  const { inf, db } = await requireInfluencer();
  const id = String(form.get("challenge_id"));
  const proof = String(form.get("proof_url") ?? "").trim();
  const { data: c } = await db.from("challenges").select("*").eq("id", id).eq("metric", "manual").maybeSingle();
  if (!c || !proof) return;
  await db.from("challenge_completions").upsert(
    { challenge_id: id, influencer_id: inf.id, period_key: periodKey((c as Challenge).period), status: "submitted", proof_url: proof },
    { onConflict: "challenge_id,influencer_id,period_key", ignoreDuplicates: true }
  );
  revalidatePath("/app");
}

export async function updateProfile(form: FormData) {
  const { inf, db } = await requireInfluencer();
  const v = (k: string) => (String(form.get(k) ?? "").trim() || null);
  await db
    .from("influencers")
    .update({
      full_name: v("full_name") ?? inf.full_name,
      phone: v("phone"),
      instagram: v("instagram"),
      tiktok: v("tiktok"),
      size_top: v("size_top"),
      size_bottom: v("size_bottom"),
      size_shoes: v("size_shoes"),
      address1: v("address1"),
      zip: v("zip"),
      city: v("city"),
      relay_point: v("relay_point"),
    })
    .eq("id", inf.id);
  await evaluateChallenges(db, inf.id);
  revalidatePath("/app", "layout");
}
