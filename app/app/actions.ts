"use server";
import { revalidatePath } from "next/cache";
import { requireInfluencer } from "@/lib/auth";
import { evaluateChallenges, periodKey, type Challenge } from "@/lib/points";
import { ensureBucket, fileLine, PROOF_BUCKET } from "@/lib/proofs";
import { rewardPhoto, savePhoto } from "@/lib/photos";

/**
 * L'ambassadeur envoie la preuve d'un défi : un lien et/ou des captures d'écran (déjà réduites sur le téléphone).
 * Tant que ce n'est pas validé, il peut ajouter d'autres captures ; après un refus, il renvoie une nouvelle preuve.
 */
export async function submitProof(form: FormData): Promise<{ ok: boolean; message?: string }> {
  const { inf, db } = await requireInfluencer();
  const id = String(form.get("challenge_id"));
  const { data: c } = await db.from("challenges").select("*").eq("id", id).eq("metric", "manual").maybeSingle();
  if (!c) return { ok: false, message: "Défi introuvable." };

  let link = String(form.get("link") ?? "").trim();
  if (link && !/^https?:\/\//i.test(link)) link = `https://${link}`;
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 5);
  if (!link && files.length === 0) return { ok: false, message: "Ajoute une capture d'écran ou un lien." };

  const lines: string[] = [];
  if (link) lines.push(link);
  if (files.length) {
    await ensureBucket(db);
    for (const [n, f] of files.entries()) {
      const path = `${inf.id}/${id}/${Date.now()}-${n}.jpg`;
      const { error } = await db.storage.from(PROOF_BUCKET).upload(path, f, { contentType: f.type || "image/jpeg", upsert: true });
      if (error) return { ok: false, message: "L'envoi de la capture a échoué, réessaie." };
      lines.push(fileLine(path));
    }
  }

  const key = periodKey((c as Challenge).period);
  const { data: existing } = await db
    .from("challenge_completions")
    .select("id, status, proof_url")
    .eq("challenge_id", id)
    .eq("influencer_id", inf.id)
    .eq("period_key", key)
    .maybeSingle();
  if (existing?.status === "done") return { ok: true };
  if ((c as Challenge).period === "once") {
    const { data: doneBefore } = await db.from("challenge_completions").select("id").eq("challenge_id", id).eq("influencer_id", inf.id).eq("status", "done").limit(1);
    if ((doneBefore ?? []).length) return { ok: true };
  }
  if (existing?.status === "submitted") {
    // Pas encore validé : on ajoute les nouvelles captures à celles déjà envoyées (ex. 3 stories envoyées en plusieurs fois)
    const all = [existing.proof_url, ...lines].filter(Boolean).join("\n");
    await db.from("challenge_completions").update({ proof_url: all }).eq("id", existing.id);
  } else if (existing) {
    await db.from("challenge_completions").update({ status: "submitted", proof_url: lines.join("\n") }).eq("id", existing.id);
  } else {
    await db.from("challenge_completions").insert({ challenge_id: id, influencer_id: inf.id, period_key: key, status: "submitted", proof_url: lines.join("\n") });
  }
  revalidatePath("/app");
  return { ok: true };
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
  // Taille de T-shirt oversize (colonne ajoutée par la migration 0007 ; ignorée si absente)
  if (await savePhoto(db, inf.id, form.get("photo"))) await rewardPhoto(db, inf.id);
  if (form.has("size_tshirt")) await db.from("influencers").update({ size_tshirt: v("size_tshirt") }).eq("id", inf.id);
  await evaluateChallenges(db, inf.id);
  revalidatePath("/app", "layout");
}
