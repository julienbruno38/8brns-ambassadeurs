import { NextResponse, type NextRequest } from "next/server";
import { requireInfluencer } from "@/lib/auth";
import { NOTIF_CHALLENGE, rewardBonus } from "@/lib/bonus";

/** Enregistre le téléphone de l'ambassadeur pour les notifications. */
export async function POST(request: NextRequest) {
  const { inf, db } = await requireInfluencer();
  const sub = await request.json();
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) return NextResponse.json({ ok: false }, { status: 400 });
  await db.from("push_subscriptions").upsert(
    { influencer_id: inf.id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    { onConflict: "endpoint" }
  );
  await rewardBonus(db, inf.id, NOTIF_CHALLENGE.title, NOTIF_CHALLENGE.points);
  return NextResponse.json({ ok: true });
}
