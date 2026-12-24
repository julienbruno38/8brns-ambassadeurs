"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { adminEmails } from "@/lib/admins";
import { redirect } from "next/navigation";
import { notify } from "@/lib/push";
import { proofAllowance } from "@/lib/points";
import { cappedReward, correctionLabel, paidAmounts, paidForLast, proofLabel, savings } from "@/lib/challengeRules";

export async function createChallenge(form: FormData) {
  const { db } = await requireAdmin();
  const v = (k: string) => String(form.get(k) ?? "").trim() || null;
  if (!v("title") || !v("metric")) return;
  await db.from("challenges").insert({
    title: v("title"),
    description: v("description"),
    size: v("size") ?? "petit",
    metric: v("metric"),
    target: Number(v("target") ?? 1) || 1,
    period: v("period") ?? "once",
    reward_points: Math.round(Number(v("reward_points") ?? 0)) || 0,
    reward_text: v("reward_text"),
    sort: 100,
  });
  if (form.get("notify") === "on") {
    const { notifyTeam } = await import("@/lib/push");
    const pts = Math.round(Number(v("reward_points") ?? 0)) || 0;
    const reward = pts > 0 ? ` · +${pts} pts` : v("reward_text") ? ` · ${v("reward_text")}` : "";
    await notifyTeam(db, { title: `🔥 Nouveau défi : ${v("title")}${reward}`, body: v("description") ?? "Va voir dans l'app et lance-toi !", url: "/app" });
  }
  revalidatePath("/admin/defis");
}

export async function toggleChallenge(form: FormData) {
  const { db } = await requireAdmin();
  await db.from("challenges").update({ active: form.get("active") === "true" }).eq("id", String(form.get("id")));
  revalidatePath("/admin/defis");
}

export async function reviewProof(form: FormData) {
  const { db } = await requireAdmin();
  const { data: c } = await db.from("challenge_completions").select("*, challenges(title, reward_points, period)").eq("id", String(form.get("id"))).single();
  if (!c || c.status !== "submitted") return;
  const ok = form.get("decision") === "accept";
  const ch = (c as any).challenges;
  if (ok && ch?.period === "once") {
    // Défi à faire une seule fois déjà validé sur une autre période : on ne le paie pas une 2e fois.
    const { data: before, error } = await db.from("challenge_completions").select("id")
      .eq("challenge_id", c.challenge_id).eq("influencer_id", c.influencer_id).eq("status", "done").neq("id", c.id).limit(1);
    if (error) throw error;
    if ((before ?? []).length) {
      await db.from("challenge_completions").update({ status: "refused" }).eq("id", c.id).eq("status", "submitted");
      revalidatePath("/admin", "layout");
      redirect("/admin/defis?deja=1");
    }
  }
  // Seul le clic qui fait passer la preuve de « envoyée » à « validée » crédite les points (double clic, deux onglets).
  const { data: changed } = await db.from("challenge_completions").update({ status: ok ? "done" : "refused" }).eq("id", c.id).eq("status", "submitted").select("id");
  if (!changed?.length) return;
  if (ok && ch?.reward_points > 0) {
    const { used, hasRecentSale } = await proofAllowance(db, c.influencer_id);
    const points = cappedReward(ch.reward_points, used, hasRecentSale);
    const partial = points < ch.reward_points;
    await db.from("points_ledger").insert({ influencer_id: c.influencer_id, delta: points, kind: "challenge", label: proofLabel(ch.title, partial) });
    await notify(db, c.influencer_id, {
      title: points > 0 ? `Défi validé : +${points} pts` : "Défi validé 👏",
      body: !partial ? ch.title : hasRecentSale ? `${ch.title}. Tu as atteint le maximum de points défis du mois.` : `${ch.title}. Tu as atteint le maximum de points défis du mois : une vente avec ton code et il augmente.`,
    });
  } else if (!ok) {
    await notify(db, c.influencer_id, { title: "Preuve à renvoyer", body: `${ch?.title ?? "Défi"} : ta preuve n'a pas été validée, tu peux en envoyer une autre.` });
  }
  revalidatePath("/admin", "layout");
}

/** Applique le barème conseillé et désactive les défis jumeaux (recalculé ici, le formulaire n'envoie rien). Les points déjà gagnés ne bougent pas. */
export async function applySavings() {
  const { db } = await requireAdmin();
  const { data: challenges, error } = await db.from("challenges").select("*").order("sort");
  if (error) throw error;
  const list = savings(challenges ?? []);
  for (const x of list) {
    const { error: e } = await db.from("challenges").update(x.twinOf ? { active: false } : { reward_points: x.after }).eq("id", x.id);
    if (e) throw e;
  }
  revalidatePath("/admin", "layout");
  revalidatePath("/app");
  redirect(`/admin/defis?allege=${list.length}`);
}

/** Envoie un exemple de notification « nouveau défi » seulement au compte ambassadeur de test de la marque (JULIEN10 ou e-mail admin). */
export async function testChallengeNotification() {
  const { db, user } = await requireAdmin();
  const emails = [user.email, ...adminEmails()].filter(Boolean).map((e) => String(e).toLowerCase());
  const { data: infs } = await db.from("influencers").select("id, email, code").eq("status", "active");
  const targets = (infs ?? []).filter((i: any) => i.code === "JULIEN10" || emails.includes(String(i.email).toLowerCase()));
  if (targets.length === 0) redirect("/admin/defis?test=aucun");
  const { count } = await db.from("push_subscriptions").select("id", { count: "exact", head: true }).in("influencer_id", targets.map((t: any) => t.id));
  for (const t of targets) {
    await notify(db, t.id, { title: "🔥 Nouveau défi : 2 ventes ce week-end · +50 pts", body: "Exemple de notification envoyé depuis ton back-office.", url: "/app" });
  }
  redirect(`/admin/defis?test=${count ? "ok" : "pasabonne"}`);
}

/** Ajoute une série de défis prête (lib/challengePacks.ts). Les défis déjà présents (même titre) ne sont pas recréés. Une seule notification pour toute la série. */
export async function addChallengePack(form: FormData) {
  const { db } = await requireAdmin();
  const { CHALLENGE_PACKS } = await import("@/lib/challengePacks");
  const pack = CHALLENGE_PACKS.find((p) => p.key === String(form.get("pack")));
  if (!pack) return;
  const { data: existing } = await db.from("challenges").select("title");
  const have = new Set((existing ?? []).map((c: any) => c.title.toLowerCase()));
  const rows = pack.challenges
    .filter((c) => !have.has(c.title.toLowerCase()))
    .map((c, k) => ({ ...c, size: "petit", metric: "manual", target: 1, period: "once", sort: 50 + k }));
  if (rows.length) await db.from("challenges").insert(rows);
  if (rows.length && form.get("notify") === "on") {
    const { notifyTeam } = await import("@/lib/push");
    await notifyTeam(db, { title: `🔥 ${rows.length} nouveaux défis cette semaine`, body: `Fais voir le 8 sur les réseaux, une capture suffit.`, url: "/app" });
  }
  revalidatePath("/admin", "layout");
  redirect(`/admin/defis?serie=${rows.length}`);
}

/** Change la période d'un défi avec preuve (ex. « Chaque semaine » → « Une fois »). Les validations passées restent. */
export async function setChallengePeriod(form: FormData) {
  const { db } = await requireAdmin();
  const period = String(form.get("period"));
  if (!["once", "week", "month"].includes(period)) return;
  await db.from("challenges").update({ period }).eq("id", String(form.get("id"))).eq("metric", "manual");
  revalidatePath("/admin", "layout");
}

/** Annule un doublon : la validation la plus récente d'un défi déjà validé avant passe en « refusé » et ses points sont retirés (ligne de correction). */
export async function cancelDuplicate(form: FormData) {
  const { db } = await requireAdmin();
  const ids = String(form.get("ids") ?? "").split(",").filter(Boolean);
  for (const id of ids) {
    const { data: c } = await db.from("challenge_completions").select("*, challenges(title, reward_points)").eq("id", id).eq("status", "done").maybeSingle();
    if (!c) continue;
    const ch = (c as any).challenges;
    const { data: changed } = await db.from("challenge_completions").update({ status: "refused" }).eq("id", c.id).eq("status", "done").select("id");
    if (!changed?.length || !ch) continue;
    // On retire ce qui a vraiment été versé, même si les points du défi ont changé depuis.
    const { data: ledger, error } = await db.from("points_ledger").select("label, delta").eq("influencer_id", c.influencer_id).in("kind", ["challenge", "manual"]).neq("status", "cancelled").order("created_at");
    if (error) throw error;
    const amount = paidForLast(paidAmounts(ledger ?? [], ch.title), 1, ch.reward_points);
    // Ligne écrite même à 0 pt : elle marque la validation comme déjà corrigée.
    await db.from("points_ledger").insert({ influencer_id: c.influencer_id, delta: -amount, kind: "manual", label: correctionLabel(ch.title) });
  }
  revalidatePath("/admin", "layout");
  redirect(`/admin/defis?doublons=${ids.length}`);
}

/** Modifie le titre, la description et les points d'un défi (les points déjà gagnés ne bougent pas). */
export async function updateChallenge(form: FormData) {
  const { db } = await requireAdmin();
  const title = String(form.get("title") ?? "").trim();
  if (!title) return;
  await db.from("challenges").update({
    title,
    description: String(form.get("description") ?? "").trim() || null,
    reward_points: Math.max(0, Math.round(Number(form.get("reward_points")) || 0)),
  }).eq("id", String(form.get("id")));
  revalidatePath("/admin", "layout");
  revalidatePath("/app");
}
