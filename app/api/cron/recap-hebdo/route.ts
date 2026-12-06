import { NextResponse, type NextRequest } from "next/server";
import { adminDb } from "@/lib/supabase/admin";
import { isCronRequest } from "@/lib/cron";
import { salesBoard } from "@/lib/leaderboard";
import { notify } from "@/lib/push";
import { fmt } from "@/lib/format";

/** Tâche du lundi matin (Vercel Cron) : récap de la semaine envoyé à chaque ambassadeur. */
export async function GET(request: NextRequest) {
  if (!isCronRequest(request)) return NextResponse.json({ error: "non autorisé" }, { status: 401 });
  const db = adminDb();
  const since = new Date(Date.now() - 7 * 864e5).toISOString();

  const { data: infs } = await db.from("influencers").select("id").eq("status", "active");
  const [{ data: orders }, { data: ledger }] = await Promise.all([
    db.from("orders").select("influencer_id").neq("status", "cancelled").gte("created_at", since),
    db.from("points_ledger").select("influencer_id, delta, kind").gt("delta", 0).neq("kind", "welcome").neq("status", "cancelled").gte("created_at", since),
  ]);
  // Le classement du mois est le même pour tous : on le calcule une fois.
  const board = await salesBoard(db, "", "month");

  let sent = 0;
  for (const inf of infs ?? []) {
    const sales = (orders ?? []).filter((o) => o.influencer_id === inf.id).length;
    const pts = (ledger ?? []).filter((l) => l.influencer_id === inf.id).reduce((t, l) => t + Number(l.delta), 0);
    const idx = board.findIndex((r) => r.id === inf.id);
    const me = board[idx];
    const ahead = idx > 0 ? board.slice(0, idx).reverse().find((r) => r.rank < me.rank) : undefined;
    const gap = ahead ? parseInt(ahead.label) - parseInt(me.label) + 1 : 0;

    const week = sales > 0 ? `${sales} vente${sales > 1 ? "s" : ""} et +${fmt(pts)} pts cette semaine 🔥` : pts > 0 ? `+${fmt(pts)} pts cette semaine` : "Pas de vente cette semaine";
    const rank = !me
      ? ""
      : me.rank === 1
        ? `Tu es 1er du mois 👑, garde ta place !`
        : gap > 0 && ahead
          ? `Tu es ${me.rank}e du mois : plus que ${gap} vente${gap > 1 ? "s" : ""} pour passer devant ${ahead.name} 🚀`
          : `Tu es ${me.rank}e du mois : une story avec ton code et tu remontes 💪`;

    await notify(db, inf.id, { title: "Ton récap de la semaine 📊", body: `${week}. ${rank}`.trim(), url: "/app/classement" });
    sent++;
  }
  return NextResponse.json({ ok: true, sent });
}
