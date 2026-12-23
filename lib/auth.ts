import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminDb } from "@/lib/supabase/admin";

export function adminEmails() {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

/** Compte connecté, vérifié une seule fois par affichage (cache), même si la mise en page et la page le demandent toutes les deux. */
export const getUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
});

const currentInfluencer = cache(async () => {
  const user = await getUser();
  if (!user) redirect("/connexion");
  const db = adminDb();
  let { data: inf } = await db.from("influencers").select("*").eq("user_id", user.id).maybeSingle();
  if (!inf && user.email) {
    const { data: byEmail } = await db
      .from("influencers")
      .select("*")
      .ilike("email", user.email)
      .is("user_id", null)
      .maybeSingle();
    if (byEmail) {
      await db.from("influencers").update({ user_id: user.id }).eq("id", byEmail.id);
      inf = { ...byEmail, user_id: user.id };
    }
  }
  if (!inf) {
    if (user.email && adminEmails().includes(user.email.toLowerCase())) redirect("/admin");
    redirect("/connexion?erreur=inconnu");
  }
  if (inf.status === "pending") redirect("/connexion?erreur=attente");
  if (inf.status !== "active") redirect("/connexion?erreur=inactif");
  return { user, inf, db };
});

/** Ambassadeur connecté (relie le compte à sa fiche à la première connexion). */
export async function requireInfluencer(opts: { allowNoCode?: boolean } = {}) {
  const current = await currentInfluencer();
  if (!current.inf.code && !opts.allowNoCode) redirect("/bienvenue");
  return current;
}

/** Administrateur de la marque (e-mail listé dans ADMIN_EMAILS). */
export async function requireAdmin() {
  const user = await getUser();
  if (!user) redirect("/connexion");
  if (!user.email || !adminEmails().includes(user.email.toLowerCase())) redirect("/app");
  return { user, db: adminDb() };
}
