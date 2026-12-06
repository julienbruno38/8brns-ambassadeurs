import Link from "next/link";
import { requireInfluencer } from "@/lib/auth";
import { LEVEL_LABEL, type Level } from "@/lib/points";
import { fmt } from "@/lib/format";

const AVATARS = ["#C6A581", "#E3DED3", "#F2C48D", "#B9D7F0"];

export default async function Classement({ searchParams }: { searchParams: Promise<{ periode?: string }> }) {
  const { periode } = await searchParams;
  const period = periode === "tout" ? "all" : "month";
  const { inf, db } = await requireInfluencer();
  const { data } = await db.rpc("leaderboard", { p_period: period });
  const board = (data ?? []) as { rank: number; influencer_id: string; handle: string; level: Level; sales: number; points: number }[];
  const meIdx = board.findIndex((r) => r.influencer_id === inf.id);
  const me = board[meIdx];
  const ahead = meIdx > 0 ? board.slice(0, meIdx).reverse().find((r) => r.sales > me.sales) : undefined;

  return (
    <div className="stack">
      <h2>Classement</h2>
      <div className="grid2" style={{ background: "#E8E4DC", borderRadius: 12, padding: 4, gap: 4 }}>
        <Link href="/app/classement" className="btn small" style={{ background: period === "month" ? "#fff" : "transparent", color: "#111" }}>Ce mois</Link>
        <Link href="/app/classement?periode=tout" className="btn small" style={{ background: period === "all" ? "#fff" : "transparent", color: "#111" }}>Depuis le début</Link>
      </div>
      {me && (
        <div className="card dark stack" style={{ gap: 4 }}>
          <div className="small muted">Ta position</div>
          <div className="display" style={{ fontSize: 28, fontWeight: 700, color: "var(--accent)" }}>#{me.rank} sur {board.length}</div>
          <div className="small">
            {ahead ? `Plus que ${ahead.sales - me.sales + 1} vente(s) pour dépasser ${ahead.handle}` : "Tu es en tête, garde ta place"}
          </div>
        </div>
      )}
      {period === "month" && <p className="tiny muted">Remise à zéro le 1er de chaque mois.</p>}
      {board.map((r, i) => {
        const mine = r.influencer_id === inf.id;
        return (
          <div key={r.influencer_id} className="row" style={{ flexWrap: "nowrap", gap: 12, background: mine ? "#111" : "#fff", color: mine ? "#fff" : "#111", borderRadius: 12, padding: "10px 14px" }}>
            <div className="display" style={{ width: 28, fontWeight: 700, fontSize: 18 }}>{r.rank}</div>
            <div aria-hidden="true" style={{ width: 34, height: 34, borderRadius: 17, background: AVATARS[i % 4], color: "#111", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 13 }}>
              {r.handle.replace("@", "").charAt(0).toUpperCase()}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis" }}>{r.handle}{mine ? " (toi)" : ""}</div>
              <div className="tiny" style={{ opacity: 0.75 }}>{LEVEL_LABEL[r.level]}</div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontWeight: 700 }}>{r.sales} ventes</div>
              <div className="tiny" style={{ opacity: 0.75 }}>{fmt(r.points)} pts</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
