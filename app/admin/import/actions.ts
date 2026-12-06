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

/**
 * Rattrape les ventes du mois en cours passées AVANT l'arrivée dans l'app,
 * pour que le classement « Ce mois » démarre avec les vrais chiffres.
 * Aucun point, aucun défi, aucun effet sur le niveau : seulement un compteur.
 */
export async function backfillMonth() {
  const { db } = await requireAdmin();
  const { ordersWithCodesSince } = await import("@/lib/shopify");
  const { normalizeCode } = await import("@/lib/points");
  const now = new Date();
  const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const since = `${key}-01T00:00:00Z`;

  const [{ data: infs }, { data: known }, orders] = await Promise.all([
    db.from("influencers").select("id, code").eq("status", "active").not("code", "is", null),
    db.from("orders").select("id").gte("created_at", since),
    ordersWithCodesSince(since),
  ]);
  const inApp = new Set((known ?? []).map((o: any) => String(o.id)));
  const byCode = new Map<string, string>();
  for (const i of infs ?? []) {
    byCode.set(String(i.code).toUpperCase(), i.id);
    byCode.set(normalizeCode(String(i.code)), i.id);
  }
  const counts = new Map<string, number>();
  for (const o of orders) {
    if (inApp.has(o.id)) continue; // déjà comptée par l'app (webhook)
    const id = o.codes.map((c) => byCode.get(c.toUpperCase()) ?? byCode.get(normalizeCode(c))).find(Boolean);
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  for (const i of infs ?? []) {
    await db.from("influencers").update({ month_backfill_orders: counts.get(i.id) ?? 0, month_backfill_key: key }).eq("id", i.id);
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  revalidatePath("/", "layout");
  redirect(`/admin/import?rattrapage=${total}`);
}
