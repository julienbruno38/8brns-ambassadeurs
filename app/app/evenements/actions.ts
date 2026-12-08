"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireInfluencer } from "@/lib/auth";

export async function applyToEvent(form: FormData) {
  const { inf, db } = await requireInfluencer();
  await db.from("event_applications").upsert(
    {
      event_id: String(form.get("event_id")),
      influencer_id: inf.id,
      ask: String(form.get("ask") ?? "").trim() || null,
      already_going: form.get("already_going") === "on",
    },
    { onConflict: "event_id,influencer_id", ignoreDuplicates: true }
  );
  revalidatePath("/app/evenements");
}

export async function proposeEvent(form: FormData) {
  const { inf, db } = await requireInfluencer();
  const v = (k: string) => String(form.get(k) ?? "").trim() || null;
  if (!v("title") || !v("starts_on")) redirect("/app/evenements?proposer=1&erreur=1");
  await db.from("event_proposals").insert({
    influencer_id: inf.id,
    title: v("title"),
    starts_on: v("starts_on"),
    place: v("place"),
    link: v("link"),
    ask: v("ask"),
    why: v("why"),
    cost_estimate: Number(String(form.get("cost_estimate") ?? "").replace(",", ".")) || null,
  });
  revalidatePath("/app/evenements");
  redirect("/app/evenements?propose=1");
}

/* ───────────── Agenda de la team ───────────── */

const val = (f: FormData, k: string) => String(f.get(k) ?? "").trim() || null;
const firstName = (n: string) => n.split(" ")[0];
const dayFr = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });

/** L'ambassadeur ajoute une compétition à laquelle il participe. */
export async function addCompetition(form: FormData) {
  const { inf, db } = await requireInfluencer();
  const title = val(form, "title");
  const starts_on = val(form, "starts_on");
  if (!title || !starts_on) redirect("/app/evenements?ajouter=1&erreur=1");
  let link = val(form, "link");
  if (link && !/^https?:\/\//i.test(link)) link = `https://${link}`;

  // Même compétition déjà dans l'agenda (même nom, même date) : on rejoint simplement.
  const { data: existing } = await db
    .from("competitions")
    .select("id")
    .eq("starts_on", starts_on!)
    .ilike("title", title!)
    .maybeSingle();
  let id = existing?.id as string | undefined;
  if (!id) {
    const { data: created } = await db
      .from("competitions")
      .insert({ created_by: inf.id, title, kind: val(form, "kind"), starts_on, place: val(form, "place"), link })
      .select("id")
      .single();
    id = created!.id;
  }
  await db
    .from("competition_entries")
    .upsert({ competition_id: id, influencer_id: inf.id, category: val(form, "category") }, { onConflict: "competition_id,influencer_id" });

  const { notifyTeam } = await import("@/lib/push");
  await notifyTeam(
    db,
    { title: "La team en compét 💪", body: `${firstName(inf.full_name)} participe à ${title} le ${dayFr(starts_on!)}. Va l'encourager !`, url: "/app/evenements" },
    inf.id
  );
  revalidatePath("/app/evenements");
  redirect("/app/evenements?ajoute=1");
}

export async function joinCompetition(form: FormData) {
  const { inf, db } = await requireInfluencer();
  await db
    .from("competition_entries")
    .upsert({ competition_id: String(form.get("id")), influencer_id: inf.id, category: val(form, "category") }, { onConflict: "competition_id,influencer_id" });
  revalidatePath("/app/evenements");
}

export async function leaveCompetition(form: FormData) {
  const { inf, db } = await requireInfluencer();
  const id = String(form.get("id"));
  await db.from("competition_entries").delete().eq("competition_id", id).eq("influencer_id", inf.id);
  // Plus personne et pas soutenue par la marque : on la retire de l'agenda.
  const { count } = await db.from("competition_entries").select("influencer_id", { count: "exact", head: true }).eq("competition_id", id);
  if (!count) await db.from("competitions").delete().eq("id", id).is("event_id", null);
  revalidatePath("/app/evenements");
}

/** 💪 Encourager (ou retirer son encouragement). */
export async function cheerCompetition(form: FormData) {
  const { inf, db } = await requireInfluencer();
  const id = String(form.get("id"));
  const { data: mine } = await db.from("competition_cheers").select("competition_id").eq("competition_id", id).eq("influencer_id", inf.id).maybeSingle();
  if (mine) {
    await db.from("competition_cheers").delete().eq("competition_id", id).eq("influencer_id", inf.id);
  } else {
    await db.from("competition_cheers").insert({ competition_id: id, influencer_id: inf.id });
    const [{ data: comp }, { data: runners }] = await Promise.all([
      db.from("competitions").select("title").eq("id", id).single(),
      db.from("competition_entries").select("influencer_id").eq("competition_id", id),
    ]);
    const { notify } = await import("@/lib/push");
    await Promise.all(
      (runners ?? [])
        .filter((r) => r.influencer_id !== inf.id)
        .map((r) => notify(db, r.influencer_id, { title: "💪 Allez !", body: `${firstName(inf.full_name)} t'encourage pour ${comp?.title ?? "ta compét"}`, url: "/app/evenements" }))
    );
  }
  revalidatePath("/app/evenements");
}

export async function saveResult(form: FormData) {
  const { inf, db } = await requireInfluencer();
  const id = String(form.get("id"));
  const result = val(form, "result");
  await db.from("competition_entries").update({ result }).eq("competition_id", id).eq("influencer_id", inf.id);
  if (result) {
    const { data: comp } = await db.from("competitions").select("title").eq("id", id).single();
    const { notifyTeam } = await import("@/lib/push");
    await notifyTeam(db, { title: "Résultat 🏆", body: `${firstName(inf.full_name)} à ${comp?.title ?? "sa compét"} : ${result}`, url: "/app/evenements" }, inf.id);
  }
  revalidatePath("/app/evenements");
}

/** Le créateur d'une compétition peut la modifier (et chacun peut changer sa propre catégorie). */
export async function updateCompetition(form: FormData) {
  const { inf, db } = await requireInfluencer();
  const id = String(form.get("id"));
  const { data: c } = await db.from("competitions").select("id, created_by").eq("id", id).maybeSingle();
  if (!c || c.created_by !== inf.id) redirect("/app/evenements");
  const title = val(form, "title");
  const starts_on = val(form, "starts_on");
  if (!title || !starts_on) redirect(`/app/evenements?modifier=${id}&erreur=1#agenda`);
  let link = val(form, "link");
  if (link && !/^https?:\/\//i.test(link)) link = `https://${link}`;
  await db.from("competitions").update({ title, starts_on, kind: val(form, "kind"), place: val(form, "place"), link }).eq("id", id);
  await db
    .from("competition_entries")
    .upsert({ competition_id: id, influencer_id: inf.id, category: val(form, "category") }, { onConflict: "competition_id,influencer_id" });
  revalidatePath("/app/evenements");
  redirect("/app/evenements?modifie=1");
}

/** Le créateur retire la compétition de l'agenda (annulée, erreur…). */
export async function deleteCompetition(form: FormData) {
  const { inf, db } = await requireInfluencer();
  const id = String(form.get("id"));
  await db.from("competitions").delete().eq("id", id).eq("created_by", inf.id).is("event_id", null);
  revalidatePath("/app/evenements");
  redirect("/app/evenements");
}
