import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSettings, type Level, type Settings } from "@/lib/points";

/** Une ligne du classement, sans aucun montant en euros (seulement des % de remplissage). */
export type BoardRow = {
  id: string;
  rank: number;
  name: string;
  initial: string;
  level: Level;
  pct: number;      // remplissage de la barre, 0 à 100
  label: string;    // ce qu'on affiche à droite (« 12 ventes », « Argent »…)
  me: boolean;
};

/** Progression sur l'échelle des niveaux : Bronze 0-33 %, Argent 33-66 %, Or 66-100 %. */
export function levelProgress(total: number, s: Pick<Settings, "threshold_argent" | "threshold_or">) {
  const a = Number(s.threshold_argent) || 1000;
  const o = Number(s.threshold_or) || 5000;
  if (total < a) return (total / a) * 33.3;
  if (total < o) return 33.3 + ((total - a) / (o - a)) * 33.3;
  return Math.min(100, 66.6 + ((total - o) / o) * 33.4);
}

const nameOf = (handle: string | null, full: string) => {
  const h = (handle ?? "").trim();
  return h ? (h.startsWith("@") ? h : `@${h}`) : full.split(" ")[0];
};

/** Classement au nombre de ventes (« month » ou « all »), barre relative au premier. */
export async function salesBoard(db: SupabaseClient, meId: string, period: "month" | "all"): Promise<BoardRow[]> {
  const { data } = await db.rpc("leaderboard", { p_period: period });
  const m = (data ?? []) as { rank: number; influencer_id: string; handle: string; level: Level; sales: number }[];
  const max = Math.max(1, ...m.map((r) => Number(r.sales)));
  return m.map((r) => ({
    id: r.influencer_id,
    rank: Number(r.rank),
    name: r.handle.startsWith("@") || !r.handle.includes(" ") ? r.handle : r.handle.split(" ")[0],
    initial: r.handle.replace("@", "").charAt(0).toUpperCase(),
    level: r.level,
    pct: (Number(r.sales) / max) * 100,
    label: `${r.sales} vente${Number(r.sales) > 1 ? "s" : ""}`,
    me: r.influencer_id === meId,
  }));
}

/** Classement par progression sur l'échelle des niveaux (ventes cumulées depuis le début). */
export async function levelsBoard(db: SupabaseClient, meId: string): Promise<BoardRow[]> {
  const [s, { data: infs }] = await Promise.all([
    getSettings(db),
    db.from("influencers").select("id, full_name, instagram, level, total_sales").eq("status", "active"),
  ]);
  // Niveaux : progression sur l'échelle Bronze → Argent → Or, depuis le début.
  const lv = (infs ?? [])
    .map((i: any) => ({ i, p: levelProgress(Number(i.total_sales ?? 0), s) }))
    .sort((a, b) => b.p - a.p);
  const levelRows: BoardRow[] = lv.map(({ i, p }, idx) => {
    const name = nameOf(i.instagram, i.full_name);
    return {
      id: i.id,
      rank: idx > 0 && Math.abs(lv[idx - 1].p - p) < 0.01 ? -1 : idx + 1,
      name,
      initial: name.replace("@", "").charAt(0).toUpperCase(),
      level: i.level,
      pct: Math.max(2, p),
      label: `${Math.round(p)} %`,
      me: i.id === meId,
    };
  });
  // Ex aequo : même rang que la ligne précédente.
  levelRows.forEach((r, idx) => { if (r.rank === -1) r.rank = levelRows[idx - 1].rank; });
  return levelRows;
}

export async function getBoards(db: SupabaseClient, meId: string) {
  const [month, levels] = await Promise.all([salesBoard(db, meId, "month"), levelsBoard(db, meId)]);
  return { month, levels };
}
