"use server";
import { revalidatePath } from "next/cache";
import { adminEmails, requireAdmin } from "@/lib/auth";
import { redirect } from "next/navigation";
import { notify } from "@/lib/push";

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
  const { data: c } = await db.from("challenge_completions").select("*, challenges(title, reward_points)").eq("id", String(form.get("id"))).single();
  if (!c || c.status !== "submitted") return;
  const ok = form.get("decision") === "accept";
  await db.from("challenge_completions").update({ status: ok ? "done" : "refused" }).eq("id", c.id);
  const ch = (c as any).challenges;
  if (ok && ch?.reward_points > 0) {
    await db.from("points_ledger").insert({ influencer_id: c.influencer_id, delta: ch.reward_points, kind: "challenge", label: `Défi réussi : ${ch.title}` });
    await notify(db, c.influencer_id, { title: `Défi validé : +${ch.reward_points} pts`, body: ch.title });
  } else if (!ok) {
    await notify(db, c.influencer_id, { title: "Preuve à renvoyer", body: `${ch?.title ?? "Défi"} : ta preuve n'a pas été validée, tu peux en envoyer une autre.` });
  }
  revalidatePath("/admin", "layout");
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
    const total = rows.reduce((t, c) => t + c.reward_points, 0);
    await notifyTeam(db, { title: `🔥 ${rows.length} nouveaux défis cette semaine`, body: `Fais voir le 8 sur les réseaux : jusqu'à ${total} pts à gagner, une capture suffit.`, url: "/app" });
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
    await db.from("challenge_completions").update({ status: "refused" }).eq("id", c.id);
    if (ch?.reward_points > 0) {
      await db.from("points_ledger").insert({ influencer_id: c.influencer_id, delta: -ch.reward_points, kind: "manual", label: `Correction : défi « ${ch.title} » compté deux fois` });
    }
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
