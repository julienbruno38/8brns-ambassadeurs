"use server";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { mailConfigured, sendMail, teamEmail } from "@/lib/mail";

/** E-mail à tous les ambassadeurs actifs (ou seulement ceux sans notifications activées). */
export async function sendTeamEmail(form: FormData) {
  const { db } = await requireAdmin();
  if (!mailConfigured()) redirect("/admin/message?erreur=cle");
  const subject = String(form.get("subject") ?? "").trim();
  const title = String(form.get("title") ?? "").trim() || subject;
  const body = String(form.get("body") ?? "").trim();
  if (!subject || !body) redirect("/admin/message?erreur=champs");
  const { data: infs } = await db.from("influencers").select("id, full_name, email").eq("status", "active");
  let list = (infs ?? []) as { id: string; full_name: string; email: string }[];
  if (form.get("only_no_notif") === "on") {
    const { data: subs } = await db.from("push_subscriptions").select("influencer_id");
    const withPush = new Set((subs ?? []).map((s: any) => s.influencer_id));
    list = list.filter((i) => !withPush.has(i.id));
  }
  const site = process.env.NEXT_PUBLIC_SITE_URL || "https://8brns-ambassadeurs.vercel.app";
  let sent = 0;
  for (const i of list) {
    const html = teamEmail({ fullName: i.full_name, title, body, cta: { label: "Ouvrir l'app", href: `${site}/app/profil` } });
    if (await sendMail({ email: i.email, name: i.full_name }, subject, html)) sent++;
  }
  redirect(`/admin/message?envoye=${sent}&sur=${list.length}`);
}
