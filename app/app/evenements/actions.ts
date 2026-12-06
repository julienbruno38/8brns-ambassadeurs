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
