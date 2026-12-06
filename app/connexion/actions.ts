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
  redirect("/connexion?envoye=1");
}
