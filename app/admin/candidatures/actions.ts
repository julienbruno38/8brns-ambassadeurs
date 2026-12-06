"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { evaluateChallenges, getSettings, normalizeCode } from "@/lib/points";
import { codeExistsInShop, createInfluencerCode, shopifyConfigured } from "@/lib/shopify";

export async function createInvite(form: FormData) {
  const { db } = await requireAdmin();
  const { data } = await db
    .from("invites")
    .insert({ name: String(form.get("name") ?? "").trim() || null, instagram: String(form.get("instagram") ?? "").trim() || null })
    .select("token")
    .single();
  redirect(`/admin/candidatures?lien=${encodeURIComponent(data!.token)}`);
}

export async function acceptCandidate(form: FormData) {
  const { db } = await requireAdmin();
  const id = String(form.get("id"));
  const { data: inf } = await db.from("influencers").select("*").eq("id", id).single();
  if (!inf || inf.status !== "pending") return;
  const s = await getSettings(db);

  // Code promo choisi par la marque au moment d'accepter
  const code = normalizeCode(String(form.get("code") ?? ""));
  const fail = (m: string) => redirect(`/admin/candidatures?erreur=${encodeURIComponent(m)}`);
  if (code.length < 4) fail(`code trop court pour ${inf.full_name} (4 caractères minimum)`);
  const { data: taken } = await db.from("influencers").select("id").eq("code", code).maybeSingle();
  if (taken) fail(`le code ${code} est déjà utilisé par un autre ambassadeur`);
  let discountId: string | null = null;
  if (shopifyConfigured()) {
    let message: string | null = null;
    try {
      if (await codeExistsInShop(code)) message = `le code ${code} existe déjà dans la boutique`;
      else discountId = await createInfluencerCode(code, Number(s.customer_discount), inf.full_name);
    } catch (e) {
      message = (e as Error).message.slice(0, 180);
    }
    if (message) fail(message);
  }

  await db
    .from("influencers")
    .update({ status: "active", accepted_at: new Date().toISOString(), code, shopify_discount_id: discountId })
    .eq("id", id);
  await db.from("points_ledger").insert({
    influencer_id: id,
    delta: s.welcome_points,
    kind: "welcome",
    label: `Bon de bienvenue (${s.welcome_points / s.points_per_euro} €)`,
  });

  // E-mail de bienvenue avec le lien de connexion
  const redirectTo = `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback`;
  const { error } = await db.auth.admin.inviteUserByEmail(inf.email, { redirectTo, data: { full_name: inf.full_name } });
  if (error) {
    // Compte déjà existant : on envoie simplement un lien de connexion
    await db.auth.signInWithOtp({ email: inf.email, options: { emailRedirectTo: redirectTo } });
  }
  await evaluateChallenges(db, id);
  revalidatePath("/admin", "layout");
}

export async function refuseCandidate(form: FormData) {
  const { db } = await requireAdmin();
  await db.from("influencers").update({ status: "refused" }).eq("id", String(form.get("id"))).eq("status", "pending");
  revalidatePath("/admin", "layout");
}
