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

/** Nom affiché : prénom + initiale du nom (« Louisiane P. »), jamais une URL ou un pseudo brut. */
export function displayName(full: string) {
  const parts = (full ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Ambassadeur";
  const first = parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
  return parts.length > 1 ? `${first} ${parts[parts.length - 1].charAt(0).toUpperCase()}.` : first;
}

/** Classe du premier au dernier ; à égalité, le rang est partagé seulement si tout est égal. */
function rankRows<T extends { a: number; b: number }>(list: T[]) {
  list.sort((x, y) => y.a - x.a || y.b - x.b);
  return list.map((r, i) => ({ ...r, rank: i > 0 && list[i - 1].a === r.a && list[i - 1].b === r.b ? -1 : i + 1 }));
}

export function currentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

type Inf = { id: string; full_name: string; level: Level; total_sales: number; imported_orders: number; month_backfill_orders: number; month_backfill_key: string | null };

async function activeInfluencers(db: SupabaseClient): Promise<Inf[]> {
  const { data } = await db.from("influencers").select("*").eq("status", "active");
  return (data ?? []).map((i: any) => ({ ...i, total_sales: Number(i.total_sales ?? 0), imported_orders: Number(i.imported_orders ?? 0), month_backfill_orders: Number(i.month_backfill_orders ?? 0), month_backfill_key: i.month_backfill_key ?? null }));
}

function finalize<T extends { rank: number }>(rows: T[]) {
  rows.forEach((r, i) => { if (r.rank === -1) r.rank = rows[i - 1].rank; });
  return rows;
}

/** Classement au nombre de ventes (« month » ou « all »). À égalité de ventes : le CA cumulé départage. */
export async function salesBoard(db: SupabaseClient, meId: string, period: "month" | "all"): Promise<BoardRow[]> {
  const [{ data }, infs] = await Promise.all([db.rpc("leaderboard", { p_period: period }), activeInfluencers(db)]);
  const sales = new Map(((data ?? []) as { influencer_id: string; sales: number }[]).map((r) => [r.influencer_id, Number(r.sales)]));
  // Depuis le début : on ajoute les commandes passées avant l'app (import Shopify).
  // Ce mois : on ajoute les ventes du mois passées avant l'app (rattrapage Shopify).
  const key = currentMonthKey();
  const extra = (i: Inf) => (period === "all" ? i.imported_orders : i.month_backfill_key === key ? i.month_backfill_orders : 0);
  const ranked = rankRows(infs.map((i) => ({ i, a: (sales.get(i.id) ?? 0) + extra(i), b: i.total_sales })));
  const max = Math.max(1, ...ranked.map((r) => r.a));
  return finalize(ranked.map(({ i, a, rank }) => {
    const name = displayName(i.full_name);
    return {
      id: i.id,
      rank,
      name,
      initial: name.charAt(0),
      level: i.level,
      pct: a === 0 ? 0 : Math.max(3, (a / max) * 100),
      label: `${a} vente${a > 1 ? "s" : ""}`,
      me: i.id === meId,
    };
  }));
}

/** Classement par progression sur l'échelle des niveaux (ventes cumulées depuis le début). */
export async function levelsBoard(db: SupabaseClient, meId: string): Promise<BoardRow[]> {
  const [s, infs] = await Promise.all([getSettings(db), activeInfluencers(db)]);
  const ranked = rankRows(infs.map((i) => ({ i, a: Math.round(levelProgress(i.total_sales, s) * 10), b: 0 })));
  return finalize(ranked.map(({ i, a, rank }) => {
    const name = displayName(i.full_name);
    return {
      id: i.id,
      rank,
      name,
      initial: name.charAt(0),
      level: i.level,
      pct: Math.max(2, a / 10),
      label: `${Math.round(a / 10)} %`,
      me: i.id === meId,
    };
  }));
}

export async function getBoards(db: SupabaseClient, meId: string) {
  const [month, levels] = await Promise.all([salesBoard(db, meId, "month"), levelsBoard(db, meId)]);
  return { month, levels };
}
