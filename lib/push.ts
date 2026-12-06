import "server-only";
import webpush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";

let ready = false;
function setup() {
  if (ready) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:contact@8brns.fr", pub, priv);
  ready = true;
  return true;
}

/** Envoie une notification sur tous les téléphones d'un ambassadeur. Ne bloque jamais le reste. */
export async function notify(db: SupabaseClient, influencerId: string, msg: { title: string; body: string; url?: string }) {
  try {
    if (!setup()) return;
    const { data: subs } = await db.from("push_subscriptions").select("*").eq("influencer_id", influencerId);
    await Promise.all(
      (subs ?? []).map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({ url: "/app", ...msg }),
            { TTL: 3600 }
          );
        } catch (e: any) {
          if (e?.statusCode === 404 || e?.statusCode === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
        }
      })
    );
  } catch (e) {
    console.error("Notification", e);
  }
}

/** Notifie tous les ambassadeurs actifs (sauf un éventuel). */
export async function notifyTeam(db: SupabaseClient, msg: { title: string; body: string; url?: string }, exceptId?: string) {
  try {
    const { data } = await db.from("influencers").select("id").eq("status", "active");
    await Promise.all((data ?? []).filter((i) => i.id !== exceptId).map((i) => notify(db, i.id, msg)));
  } catch (e) {
    console.error("Notification équipe", e);
  }
}
