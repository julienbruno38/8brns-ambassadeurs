"use server";
import { redirect } from "next/navigation";
import { adminDb } from "@/lib/supabase/admin";
import { normalizeCode } from "@/lib/points";
import { SOCIALS, ageFrom } from "@/lib/socials";
import { savePhoto } from "@/lib/photos";

const clean = (v: FormDataEntryValue | null) => (v ? String(v).trim() : "") || null;

export async function submitApplication(form: FormData) {
  const db = adminDb();
  const token = clean(form.get("token"));
  const parrain = normalizeCode(String(form.get("parrain") ?? ""));
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const first = clean(form.get("first_name"));
  const last = clean(form.get("last_name"));
  const birth = clean(form.get("birth_date"));
  const presentation = clean(form.get("presentation"));
  const back = token ? `/invitation/${encodeURIComponent(token)}` : "/devenir-ambassadeur";

  const socials: Record<string, string> = {};
  for (const s of SOCIALS) {
    const v = clean(form.get(`social_${s.key}`));
    if (v) socials[s.key] = v.slice(0, 300);
  }

  if (!email || !first || !last || !birth || !presentation || Object.keys(socials).length === 0) redirect(`${back}?erreur=champs`);
  const age = ageFrom(birth);
  if (age === null || Number.isNaN(age) || age < 10 || age > 100) redirect(`${back}?erreur=age`);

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

  const { data: created, error } = await db.from("influencers").insert({
    email,
    full_name: `${first} ${last}`,
    birth_date: birth,
    phone: clean(form.get("phone")),
    socials,
    instagram: socials.instagram ?? null,
    tiktok: socials.tiktok ?? null,
    presentation: presentation!.slice(0, 4000),
    palmares: clean(form.get("palmares"))?.slice(0, 4000) ?? null,
    project: clean(form.get("project"))?.slice(0, 4000) ?? null,
    invite_id: inviteId,
    referred_by: referredBy,
    source: token ? "invitation" : referredBy ? "parrainage" : "page publique",
  }).select("id").single();
  if (error) redirect(`${back}?erreur=${error.code === "23505" ? "doublon" : "inconnue"}`);
  if (created) await savePhoto(db, created.id, form.get("photo"));
  if (inviteId) await db.from("invites").update({ used_at: new Date().toISOString() }).eq("id", inviteId);
  redirect("/candidature-envoyee");
}
