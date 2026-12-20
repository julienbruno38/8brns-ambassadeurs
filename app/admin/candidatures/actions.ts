"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { evaluateChallenges, getSettings, normalizeCode, REFERRAL_ACCEPT_POINTS } from "@/lib/points";
import { notify } from "@/lib/push";
import { invitationEmail, mailConfigured, refusalEmail, sendMail, welcomeEmail } from "@/lib/mail";
import { codeExistsInShop, createInfluencerCode, shopifyConfigured } from "@/lib/shopify";

export async function createInvite(form: FormData) {
  const { db } = await requireAdmin();
  const v = (k: string) => String(form.get(k) ?? "").trim();
  const name = v("name") || null;
  const instagram = v("instagram") || null;
  const email = v("email").toLowerCase() || null;
  const welcome = form.get("welcome") === "on";
  const tshirt = form.get("tshirt") === "on";
  const back = (q: Record<string, string>) => redirect(`/admin/candidatures?${new URLSearchParams(q)}`);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) back({ erreur_invit: "adresse e-mail invalide" });

  if (email) {
    const { data: already } = await db.from("influencers").select("full_name,status").eq("email", email).maybeSingle();
    if (already) back({ erreur_invit: `cette adresse est déjà dans l'app (${already.full_name}, ${already.status === "pending" ? "candidature en attente" : already.status === "active" ? "ambassadeur" : "candidature refusée"})` });
  }

  // Les cadeaux promis sont inscrits dans le jeton lui-même (ex. « 3f9a…-bt ») : pas de colonne en plus,
  // et impossible de les modifier depuis le lien sans casser le jeton.
  const gifts = `${welcome ? "b" : ""}${tshirt ? "t" : ""}`;
  const token = `${randomBytes(8).toString("hex")}${gifts ? `-${gifts}` : ""}`;
  const { error } = await db.from("invites").insert({ token, name, instagram });
  if (error) back({ erreur_invit: "lien impossible à créer" });

  if (email) {
    const s = await getSettings(db);
    const link = `${process.env.NEXT_PUBLIC_SITE_URL}/invitation/${encodeURIComponent(token)}?email=${encodeURIComponent(email)}`;
    const mail = invitationEmail({ name, link, welcome, tshirt, s });
    const sent = mailConfigured() && (await sendMail({ email, name: name ?? undefined }, mail.subject, mail.html));
    revalidatePath("/admin/candidatures");
    back({ lien: token, ...(sent ? { envoye: email } : { erreur_invit: `l'e-mail n'a pas pu partir à ${email}, envoyez le lien ci-dessous à la main` }) });
  }
  back({ lien: token });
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
  if (form.get("tshirt") === "on") await db.from("influencers").update({ tshirt_gift: true }).eq("id", id); // migration 0007
  if (form.get("welcome") === "on") {
    await db.from("points_ledger").insert({
      influencer_id: id,
      delta: s.welcome_points,
      kind: "welcome",
      label: `Bon de bienvenue (${s.welcome_points / s.points_per_euro} €)`,
    });
  }

  // Parrainage : 100 points pour le parrain dès que son filleul est accepté (une seule fois).
  if (inf.referred_by && inf.status !== "active") {
    const { data: already } = await db
      .from("points_ledger")
      .select("id")
      .eq("influencer_id", inf.referred_by)
      .eq("kind", "referral")
      .eq("label", `Parrainage : ${inf.full_name} accepté·e`)
      .maybeSingle();
    if (!already) {
      await db.from("points_ledger").insert({
        influencer_id: inf.referred_by,
        delta: REFERRAL_ACCEPT_POINTS,
        kind: "referral",
        label: `Parrainage : ${inf.full_name} accepté·e`,
      });
      await notify(db, inf.referred_by, {
        title: `Parrainage : +${REFERRAL_ACCEPT_POINTS} pts`,
        body: `${inf.full_name.split(" ")[0]} rejoint la team 8BRNS grâce à toi !`,
        url: "/app/parrainage",
      });
    }
  }

  // E-mail de bienvenue complet (Brevo). Sans clé Brevo : invitation Supabase classique.
  const redirectTo = `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback`;
  let sent = false;
  if (mailConfigured()) {
    const { error: ce } = await db.auth.admin.createUser({ email: inf.email, email_confirm: true, user_metadata: { full_name: inf.full_name } });
    if (ce && !/already|registered|exists/i.test(ce.message)) console.error("createUser", ce.message);
    const mail = welcomeEmail({ fullName: inf.full_name, email: inf.email, code, welcome: form.get("welcome") === "on", tshirt: form.get("tshirt") === "on", s });
    sent = await sendMail({ email: inf.email, name: inf.full_name }, mail.subject, mail.html);
  }
  if (!sent) {
    const { error } = await db.auth.admin.inviteUserByEmail(inf.email, { redirectTo, data: { full_name: inf.full_name } });
    if (error) {
      // Compte déjà existant : on envoie simplement un lien de connexion
      await db.auth.signInWithOtp({ email: inf.email, options: { emailRedirectTo: redirectTo } });
    }
  }
  await evaluateChallenges(db, id);
  revalidatePath("/admin", "layout");
}

export async function refuseCandidate(form: FormData) {
  const { db } = await requireAdmin();
  const id = String(form.get("id"));
  const { data: inf } = await db.from("influencers").select("full_name,email,status").eq("id", id).single();
  if (!inf || inf.status !== "pending") return;
  await db.from("influencers").update({ status: "refused" }).eq("id", id).eq("status", "pending");
  if (form.get("mail") === "on" && inf.email) {
    const mail = refusalEmail({ fullName: inf.full_name, note: String(form.get("note") ?? "") });
    await sendMail({ email: inf.email, name: inf.full_name }, mail.subject, mail.html);
  }
  revalidatePath("/admin", "layout");
}
