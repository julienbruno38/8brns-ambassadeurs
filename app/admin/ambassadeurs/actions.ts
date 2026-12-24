"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { adminEmails } from "@/lib/admins";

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

/** Supprime définitivement un ambassadeur (après confirmation : il faut retaper son prénom). */
export async function deleteAmbassador(form: FormData) {
  const { db } = await requireAdmin();
  const id = String(form.get("id"));
  const { data: i } = await db.from("influencers").select("id, full_name, email, code, user_id, shopify_discount_id").eq("id", id).maybeSingle();
  if (!i) redirect("/admin/ambassadeurs");
  const typed = String(form.get("confirm") ?? "").trim().toLowerCase();
  if (typed !== i.full_name.split(" ")[0].toLowerCase()) redirect(`/admin/ambassadeurs/${id}?suppr=confirm#supprimer`);

  let codeNote = "";
  if (form.get("deactivate_code") === "on" && i.code) {
    try {
      const { deactivateCode, shopifyConfigured } = await import("@/lib/shopify");
      if (shopifyConfigured()) codeNote = (await deactivateCode(i.code, i.shopify_discount_id)) ? "&code=off" : "&code=erreur";
    } catch {
      codeNote = "&code=erreur";
    }
  }

  // Liens vers lui à détacher (sinon la suppression est refusée), puis suppression (ventes, points, défis… suivent).
  await db.from("influencers").update({ referred_by: null }).eq("referred_by", id);
  await db.from("events").update({ proposed_by: null }).eq("proposed_by", id);
  const { error } = await db.from("influencers").delete().eq("id", id);
  if (error) redirect(`/admin/ambassadeurs/${id}?suppr=erreur#supprimer`);
  await db.storage.from("photos").remove([`${id}.jpg`]).catch(() => null);
  // Son accès à l'app (sauf si c'est un compte administrateur)
  if (i.user_id && !adminEmails().includes(String(i.email).toLowerCase())) await db.auth.admin.deleteUser(i.user_id).catch(() => null);
  revalidatePath("/admin", "layout");
  redirect(`/admin/ambassadeurs?supprime=${encodeURIComponent(i.full_name)}${codeNote}`);
}
