import type { SupabaseClient } from "@supabase/supabase-js";
import type { Settings } from "@/lib/points";

/**
 * Bienvenue en deux parties : un bon à l'arrivée si la marque coche la case, puis un bonus pour tous à la première
 * commande d'un client avec le code. Le total vient des réglages (welcome_points) : 1 000 points = 80 € + 20 €.
 */
export const WELCOME_LATER_POINTS = 200;

/** Le bonus vaut pour les ambassadeurs acceptés à partir de cette date. Les précédents ont eu l'ancien bon, crédité en une fois. */
const LATER_SINCE = Date.parse("2026-12-23T15:00:00Z");
const FIRST = "Bon de bienvenue, 1re partie";
const SECOND = "Bonus première vente";

export function welcomeParts(s: Pick<Settings, "welcome_points" | "points_per_euro">) {
  const total = Number(s.welcome_points);
  const later = Math.min(WELCOME_LATER_POINTS, total);
  const now = total - later;
  return { now, later, nowEur: now / s.points_per_euro, laterEur: later / s.points_per_euro };
}

/** Ligne de points créditée à l'arrivée. */
export function welcomeRow(influencerId: string, s: Settings) {
  const { now, nowEur } = welcomeParts(s);
  return { influencer_id: influencerId, delta: now, kind: "welcome", label: `${FIRST} (${nowEur} €)` };
}

type Ambassador = { id: string; accepted_at: string | null };

/** Vrai si le bonus attend encore la première commande d'un client (que le bon ait été offert ou non). */
export async function welcomeLaterWaiting(db: SupabaseClient, inf: Ambassador) {
  if (!inf.accepted_at || Date.parse(inf.accepted_at) < LATER_SINCE) return false;
  const { data, error } = await db.from("points_ledger").select("label").eq("influencer_id", inf.id).eq("kind", "welcome").neq("status", "cancelled");
  if (error) throw error;
  // Seule la 1re partie du nouveau bon laisse le bonus à venir : ancien bon complet ou bonus déjà versé, plus rien n'est dû.
  return (data ?? []).every((l) => String(l.label).startsWith(FIRST));
}

/** Crédite le bonus, disponible tout de suite et rattaché à la commande : si elle est annulée, il l'est aussi et la vente suivante le redonne. */
export async function creditWelcomeLater(db: SupabaseClient, inf: Ambassador, orderId: number, s: Settings) {
  const { later, laterEur } = welcomeParts(s);
  if (later <= 0 || !(await welcomeLaterWaiting(db, inf))) return 0;
  const { error } = await db.from("points_ledger").insert({ influencer_id: inf.id, delta: later, kind: "welcome", label: `${SECOND} (${laterEur} €)`, order_id: orderId });
  if (error) throw error;
  return later;
}
