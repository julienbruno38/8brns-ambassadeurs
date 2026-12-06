"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { evaluateChallenges, getSettings, levelFor, normalizeCode } from "@/lib/points";
import { createInfluencerCode, shopCodeId, shopifyConfigured } from "@/lib/shopify";

/** Ajoute directement un ambassadeur actif (sans candidature) : code créé ou rattaché sur Shopify, bon, e-mail. */
export async function addAmbassador(form: FormData) {
  const { db } = await requireAdmin();
  const s = await getSettings(db);
  const v = (k: string) => String(form.get(k) ?? "").trim();
  const fail = (m: string): never => redirect(`/admin/ajouter?erreur=${encodeURIComponent(m)}`);

  const fullName = `${v("first_name")} ${v("last_name")}`.trim();
  const email = v("email").toLowerCase();
  const raw = v("code").toUpperCase();
  const code = normalizeCode(raw);
  const sales = Math.max(0, Number(v("sales").replace(",", ".")) || 0);
  if (!v("first_name") || !email.includes("@")) fail("prénom et e-mail obligatoires");
  if (code.length < 4) fail("code trop court (4 caractères minimum)");

  const { data: dupe } = await db.from("influencers").select("full_name").or(`email.ilike.${email},code.eq.${code},code.eq.${raw}`).maybeSingle();
  if (dupe) fail(`déjà dans l'app (${dupe.full_name})`);

  // Code existant sur Shopify : on le rattache. Sinon on le crée.
  let discountId: string | null = null;
  let existing = false;
  if (shopifyConfigured()) {
    try {
      discountId = await shopCodeId(raw);
      existing = Boolean(discountId);
      if (!discountId) discountId = await createInfluencerCode(code, Number(s.customer_discount), fullName);
    } catch (e) {
      fail(`Shopify : ${(e as Error).message.slice(0, 160)}`);
    }
  }

  const level = levelFor(sales, s);
  const { data: inf, error } = await db
    .from("influencers")
    .insert({
      email,
      full_name: fullName,
      code: existing ? raw : code,
      shopify_discount_id: discountId,
      status: "active",
      accepted_at: new Date().toISOString(),
      source: existing ? "ajout direct (code existant)" : "ajout direct",
      imported_sales: sales,
      total_sales: sales,
      level,
    })
    .select("id")
    .single();
  if (error || !inf) fail("enregistrement impossible");

  if (form.get("welcome") === "on") {
    await db.from("points_ledger").insert({
      influencer_id: inf!.id,
      delta: s.welcome_points,
      kind: "welcome",
      label: `Bon de bienvenue (${s.welcome_points / s.points_per_euro} €)`,
    });
  }
  const redirectTo = `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback`;
  const { error: e } = await db.auth.admin.inviteUserByEmail(email, { redirectTo, data: { full_name: fullName } });
  if (e) await db.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
  await evaluateChallenges(db, inf!.id);

  revalidatePath("/admin", "layout");
  redirect(`/admin/ajouter?ok=${encodeURIComponent(`${fullName} est ambassadeur avec le code ${existing ? raw : code}${existing ? " (code existant rattaché)" : " (code créé sur Shopify)"}. E-mail de bienvenue envoyé.`)}`);
}
