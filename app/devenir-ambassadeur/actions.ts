"use server";
import { redirect } from "next/navigation";
import { adminDb } from "@/lib/supabase/admin";
import { normalizeCode } from "@/lib/points";

const clean = (v: FormDataEntryValue | null) => (v ? String(v).trim() : "") || null;

export async function submitApplication(form: FormData) {
  const db = adminDb();
  const token = clean(form.get("token"));
  const parrain = normalizeCode(String(form.get("parrain") ?? ""));
  const code = normalizeCode(String(form.get("code") ?? ""));
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const back = token ? `/invitation/${encodeURIComponent(token)}` : "/devenir-ambassadeur";

  if (code.length < 4 || !email || !form.get("full_name")) redirect(`${back}?erreur=champs`);

  let inviteId: string | null = null;
  if (token) {
    const { data: invite } = await db.from("invites").select("*").eq("token", token).maybeSingle();
    if (!invite || invite.used_at || new Date(invite.expires_at) < new Date()) redirect(`${back}?erreur=lien`);
    inviteId = invite.id;
  }
  let referredBy: string | null = null;
  if (parrain) {
    const { data: p } = await db.from("influencers").select("id").eq("code", parrain).eq("status", "active").maybeSingle();
    referredBy = p?.id ?? null;
  }

  const { error } = await db.from("influencers").insert({
    email,
    full_name: clean(form.get("full_name")),
    phone: clean(form.get("phone")),
    instagram: clean(form.get("instagram")),
    tiktok: clean(form.get("tiktok")),
    followers: Number(String(form.get("followers") ?? "").replace(/\D/g, "")) || null,
    size_top: clean(form.get("size_top")),
    size_bottom: clean(form.get("size_bottom")),
    size_shoes: clean(form.get("size_shoes")),
    code,
    invite_id: inviteId,
    referred_by: referredBy,
    source: token ? "invitation" : referredBy ? "parrainage" : "page publique",
  });
  if (error) redirect(`${back}?erreur=${error.code === "23505" ? "doublon" : "inconnue"}`);
  if (inviteId) await db.from("invites").update({ used_at: new Date().toISOString() }).eq("id", inviteId);
  redirect("/candidature-envoyee");
}
