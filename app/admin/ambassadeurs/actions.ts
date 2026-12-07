"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";

export async function saveAmbassadorAdmin(form: FormData) {
  const { db } = await requireAdmin();
  const id = String(form.get("id"));
  const v = (k: string) => String(form.get(k) ?? "").trim() || null;
  const sent = form.get("tshirt_sent") === "on";
  const { data: cur } = await db.from("influencers").select("tshirt_sent_at").eq("id", id).single();
  const { error } = await db
    .from("influencers")
    .update({
      size_tshirt: v("size_tshirt"),
      tshirt_gift: form.get("tshirt_gift") === "on",
      tshirt_sent_at: sent ? (cur?.tshirt_sent_at ?? new Date().toISOString()) : null,
      admin_note: v("admin_note"),
    })
    .eq("id", id);
  revalidatePath("/admin", "layout");
  redirect(`/admin/ambassadeurs/${id}?${error ? "erreur=1" : "ok=1"}`);
}
