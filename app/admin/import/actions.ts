"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { evaluateChallenges, getSettings, levelFor, pointsForSale } from "@/lib/points";

/** Crée des ambassadeurs actifs à partir de codes promo Shopify déjà existants. */
export async function importCodes(form: FormData) {
  const { db } = await requireAdmin();
  const s = await getSettings(db);
  const giveWelcome = form.get("welcome") === "on";
  const givePast = form.get("past_points") === "on";
  const sendEmail = form.get("send_email") === "on";
  const rows = form.getAll("row").map(String);
  let done = 0;
  const errors: string[] = [];

  for (const i of rows) {
    if (form.get(`sel_${i}`) !== "on") continue;
    const shopCode = String(form.get(`code_${i}`) ?? "");
    const code = shopCode.trim().toUpperCase();
    const name = String(form.get(`name_${i}`) ?? "").trim();
    const email = String(form.get(`email_${i}`) ?? "").trim().toLowerCase();
    const sales = Math.max(0, Number(String(form.get(`sales_${i}`) ?? "0").replace(",", ".")) || 0);
    const uses = Math.max(0, Number(form.get(`uses_${i}`) ?? 0) || 0);
    if (!name || !email.includes("@")) { errors.push(`${shopCode} : nom et e-mail obligatoires`); continue; }

    const level = levelFor(sales, s);
    const { data: inf, error } = await db
      .from("influencers")
      .insert({
        email,
        full_name: name,
        code,
        shopify_discount_id: String(form.get(`id_${i}`) ?? "") || null,
        status: "active",
        accepted_at: new Date().toISOString(),
        source: "import shopify",
        imported_sales: sales,
        imported_orders: uses,
        total_sales: sales,
        level,
      })
      .select("id")
      .single();
    if (error || !inf) {
      errors.push(`${shopCode} : ${error?.code === "23505" ? "e-mail ou code déjà dans l'app" : "erreur d'enregistrement"}`);
      continue;
    }

    const ledger: any[] = [];
    if (giveWelcome) {
      ledger.push({ influencer_id: inf.id, delta: s.welcome_points, kind: "welcome", label: `Bon de bienvenue (${s.welcome_points / s.points_per_euro} €)` });
    }
    if (givePast && sales > 0) {
      ledger.push({ influencer_id: inf.id, delta: pointsForSale(sales, level, s), kind: "manual", label: "Ventes réalisées avant l'app" });
    }
    if (ledger.length) await db.from("points_ledger").insert(ledger);

    if (sendEmail) {
      const redirectTo = `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback`;
      const { error: e } = await db.auth.admin.inviteUserByEmail(email, { redirectTo, data: { full_name: name } });
      if (e) await db.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
    }
    await evaluateChallenges(db, inf.id);
    done++;
  }

  revalidatePath("/admin", "layout");
  const q = new URLSearchParams({ importes: String(done) });
  if (errors.length) q.set("erreurs", errors.join(" | ").slice(0, 900));
  redirect(`/admin/import?${q}`);
}
