import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Petits défis « bonus » codés en dur (sans ligne dans la table des défis) : points offerts une seule fois. */
export const NOTIF_CHALLENGE = { title: "Active les notifications", points: 10 };
const label = (title: string) => `Défi réussi : ${title}`;

export async function bonusRewarded(db: SupabaseClient, id: string, title: string) {
  const { data } = await db.from("points_ledger").select("id").eq("influencer_id", id).eq("kind", "challenge").eq("label", label(title)).limit(1);
  return (data ?? []).length > 0;
}

export async function rewardBonus(db: SupabaseClient, id: string, title: string, points: number) {
  if (await bonusRewarded(db, id, title)) return;
  await db.from("points_ledger").insert({ influencer_id: id, delta: points, kind: "challenge", label: label(title) });
  const { notify } = await import("@/lib/push");
  await notify(db, id, { title: `Défi réussi : +${points} pts`, body: title });
}
