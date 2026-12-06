"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { evaluateChallenges } from "@/lib/points";
import { notify, notifyTeam } from "@/lib/push";

const v = (f: FormData, k: string) => String(f.get(k) ?? "").trim() || null;
const num = (f: FormData, k: string) => Number(String(f.get(k) ?? "").replace(",", ".")) || 0;

export async function createEvent(form: FormData) {
  const { db } = await requireAdmin();
  if (!v(form, "title") || !v(form, "starts_on")) return;
  await db.from("events").insert({
    title: v(form, "title"),
    kind: v(form, "kind"),
    starts_on: v(form, "starts_on"),
    place: v(form, "place"),
    link: v(form, "link"),
    spots: num(form, "spots") || null,
    offer: v(form, "offer"),
    instructions: v(form, "instructions"),
  });
  if (form.get("notify") === "on") {
    const d = new Date(v(form, "starts_on")!).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
    await notifyTeam(db, { title: "Nouvel événement 8BRNS 🎟️", body: `${v(form, "title")} le ${d}. Postule dans l'app !`, url: "/app/evenements" });
  }
  revalidatePath("/admin/evenements");
}

export async function closeEvent(form: FormData) {
  const { db } = await requireAdmin();
  await db.from("events").update({ status: "closed" }).eq("id", String(form.get("id")));
  revalidatePath("/admin/evenements");
}

export async function decideApplication(form: FormData) {
  const { db } = await requireAdmin();
  const id = String(form.get("id"));
  const decision = String(form.get("decision"));
  const { data: app } = await db.from("event_applications").select("influencer_id, events(title)").eq("id", id).single();
  const title = (app as any)?.events?.title ?? "l'événement";
  if (decision === "refuse") {
    await db.from("event_applications").update({ status: "refused" }).eq("id", id);
  } else {
    await db
      .from("event_applications")
      .update({ status: "accepted", support: v(form, "support"), support_cost: num(form, "support_cost"), points: Math.round(num(form, "points")) })
      .eq("id", id);
    if (app) await notify(db, app.influencer_id, { title: "Tu es sélectionné·e !", body: `${title} : ${v(form, "support") ?? ""}`, url: "/app/evenements" });
  }
  revalidatePath("/admin", "layout");
}

/** Présence validée : on crédite les points promis. */
export async function markAttended(form: FormData) {
  const { db } = await requireAdmin();
  const { data: app } = await db.from("event_applications").select("*, events(title)").eq("id", String(form.get("id"))).single();
  if (!app || app.status !== "accepted") return;
  await db.from("event_applications").update({ status: "attended" }).eq("id", app.id);
  if (app.points > 0) {
    await db.from("points_ledger").insert({
      influencer_id: app.influencer_id,
      delta: app.points,
      kind: "event",
      label: `Événement : ${(app as any).events?.title ?? ""}`.trim(),
    });
  }
  await evaluateChallenges(db, app.influencer_id);
  revalidatePath("/admin/evenements");
}

export async function decideProposal(form: FormData) {
  const { db } = await requireAdmin();
  const id = String(form.get("id"));
  const { data: p } = await db.from("event_proposals").select("*").eq("id", id).single();
  if (!p || p.status !== "pending") return;
  if (String(form.get("decision")) === "refuse") {
    await db.from("event_proposals").update({ status: "refused" }).eq("id", id);
  } else {
    const { data: ev } = await db
      .from("events")
      .insert({ title: p.title, starts_on: p.starts_on, place: p.place, link: p.link, proposed_by: p.influencer_id, offer: v(form, "support") })
      .select("id")
      .single();
    await db.from("event_applications").insert({
      event_id: ev!.id,
      influencer_id: p.influencer_id,
      ask: p.ask,
      status: "accepted",
      support: v(form, "support"),
      support_cost: num(form, "support_cost"),
      points: Math.round(num(form, "points")),
    });
    await db.from("event_proposals").update({ status: "accepted", event_id: ev!.id }).eq("id", id);
    await notify(db, p.influencer_id, { title: "Proposition acceptée !", body: `${p.title} : ${v(form, "support") ?? ""}`, url: "/app/evenements" });
  }
  revalidatePath("/admin", "layout");
}

/** Transforme une compétition de l'agenda de la team en événement soutenu par 8BRNS. */
export async function supportCompetition(form: FormData) {
  const { db } = await requireAdmin();
  const { data: c } = await db.from("competitions").select("*, competition_entries(influencer_id)").eq("id", String(form.get("id"))).single();
  if (!c || c.event_id) return;
  const offer = v(form, "offer");
  const { data: ev } = await db
    .from("events")
    .insert({ title: c.title, kind: c.kind, starts_on: c.starts_on, place: c.place, link: c.link, offer, proposed_by: c.created_by })
    .select("id")
    .single();
  await db.from("competitions").update({ event_id: ev!.id }).eq("id", c.id);
  // Ceux qui y vont déjà sont inscrits d'office (« j'y vais de toute façon »), à valider ensuite.
  const entries = (c as any).competition_entries as { influencer_id: string }[];
  if (entries.length) {
    await db.from("event_applications").upsert(
      entries.map((e) => ({ event_id: ev!.id, influencer_id: e.influencer_id, already_going: true })),
      { onConflict: "event_id,influencer_id", ignoreDuplicates: true }
    );
  }
  await notifyTeam(db, { title: "8BRNS soutient une compét !", body: `${c.title}${offer ? ` : ${offer}` : ""}. Postule dans l'app.`, url: "/app/evenements" });
  revalidatePath("/admin/evenements");
}
