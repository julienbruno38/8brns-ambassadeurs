"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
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
