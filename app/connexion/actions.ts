"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function sendMagicLink(form: FormData) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!email) redirect("/connexion");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback`, shouldCreateUser: true },
  });
  if (error) {
    const tooFast = error.status === 429 || /rate|seconds|security purposes/i.test(error.message);
    redirect(`/connexion?erreur=${tooFast ? "patience" : "envoi"}`);
  }
  redirect(`/connexion?envoye=1&email=${encodeURIComponent(email)}`);
}

/** Connexion avec le code à 6 chiffres reçu par e-mail (ne dépend pas du lien). */
export async function verifyCode(form: FormData) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const token = String(form.get("code") ?? "").replace(/\D/g, "");
  if (!email) redirect("/connexion");
  const back = `/connexion?envoye=1&email=${encodeURIComponent(email)}`;
  if (token.length < 6) redirect(`${back}&erreur=code`);
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error) {
    console.error("verifyCode", error.status, error.message);
    redirect(`${back}&erreur=code`);
  }
  redirect("/");
}
