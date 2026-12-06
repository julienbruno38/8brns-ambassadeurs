"use server";
import { redirect } from "next/navigation";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

const TYPES: EmailOtpType[] = ["email", "magiclink", "signup", "invite", "recovery", "email_change"];

export async function confirmLink(form: FormData) {
  const token_hash = String(form.get("token_hash") ?? "");
  let type = String(form.get("type") ?? "email") as EmailOtpType;
  if (!TYPES.includes(type)) type = "email";
  if (type === "magiclink") type = "email";
  if (!token_hash) redirect("/connexion?erreur=lien");
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash });
  if (error) {
    console.error("verifyOtp", type, error.status, error.message);
    redirect("/connexion?erreur=lien");
  }
  redirect("/");
}
