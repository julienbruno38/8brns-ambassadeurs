import "server-only";
import crypto from "node:crypto";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notify } from "@/lib/push";
import { creditWelcomeLater } from "@/lib/welcome";
import { PROOF_CAP_NO_SALE, PROOF_CAP_WITH_SALE, PROOF_LABEL, SALE_WINDOW_DAYS } from "@/lib/challengeRules";

export type Settings = {
  rate_bronze: number;
  rate_argent: number;
  rate_or: number;
  threshold_argent: number;
  threshold_or: number;
  points_per_euro: number;
  welcome_points: number;
  customer_discount: number;
  pending_days: number;
  referral_points: number;
  referral_sales: number;
};

/** Parrainage : points pour le parrain quand la marque accepte son filleul (puis referral_points à referral_sales ventes, et c'est tout). */
export const REFERRAL_ACCEPT_POINTS = 100;

export type Level = "bronze" | "argent" | "or";
export const LEVEL_LABEL: Record<Level, string> = { bronze: "Bronze", argent: "Argent", or: "Or" };

export const getSettings = cache(async (db: SupabaseClient): Promise<Settings> => {
  const { data, error } = await db.from("settings").select("*").eq("id", 1).single();
  if (error) throw error;
  return data as Settings;
});

/** Ventes par ambassadeur (« month » ou « all »), lues une seule fois par affichage. */
export const leaderboard = cache(async (db: SupabaseClient, period: "month" | "all") => {
  const { data } = await db.rpc("leaderboard", { p_period: period });
  return (data ?? []) as { influencer_id: string; sales: number; rank: number }[];
});

export function rateFor(level: Level, s: Settings) {
  return level === "or" ? s.rate_or : level === "argent" ? s.rate_argent : s.rate_bronze;
}

export function levelFor(totalSales: number, s: Settings): Level {
  if (totalSales >= s.threshold_or) return "or";
  if (totalSales >= s.threshold_argent) return "argent";
  return "bronze";
}

export function pointsForSale(amount: number, level: Level, s: Settings) {
  return Math.round(amount * (rateFor(level, s) / 100) * s.points_per_euro);
}

export const euros = (points: number, s: Pick<Settings, "points_per_euro">) => points / s.points_per_euro;

export function normalizeCode(raw: string) {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 15);
}

/** Code proposé automatiquement : prénom + 10 (ex. SALOME10), sinon prénom + initiale du nom, sinon 11, 12… */
export function suggestCode(fullName: string, taken: Set<string>) {
  // Accents retirés (Salomé → SALOME), pas supprimés
  const [first = "", ...rest] = String(fullName).normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().split(/\s+/);
  const base = normalizeCode(first).slice(0, 12) || "TEAM";
  const initial = normalizeCode(rest.join(""))[0] ?? "";
  const tries = [`${base}10`, ...(initial ? [`${base}${initial}10`] : []), ...Array.from({ length: 9 }, (_, i) => `${base}${11 + i}`)];
  return tries.find((c) => !taken.has(c)) ?? `${base}${Date.now() % 100}`;
}

/** Recalcule le CA cumulé et le niveau d'un ambassadeur. */
export async function refreshLevel(db: SupabaseClient, influencerId: string, s: Settings) {
  const { data } = await db.from("orders").select("amount, refunded, status").eq("influencer_id", influencerId);
  const { data: inf } = await db.from("influencers").select("imported_sales").eq("id", influencerId).single();
  const total = Number(inf?.imported_sales ?? 0) + (data ?? [])
    .filter((o) => o.status !== "cancelled")
    .reduce((sum, o) => sum + Number(o.amount) - Number(o.refunded), 0);
  const level = levelFor(total, s);
  await db.from("influencers").update({ total_sales: total, level }).eq("id", influencerId);
  return { total, level };
}

/** Enregistre une vente Shopify faite avec le code d'un ambassadeur. */
export async function recordSale(
  db: SupabaseClient,
  order: { id: number; name: string; code: string; amount: number; email?: string | null; createdAt: string }
) {
  const { data: inf } = await db
    .from("influencers")
    .select("id, email, accepted_at, level, status, referred_by, referral_rewarded")
    .eq("code", order.code)
    .maybeSingle();
  if (!inf || inf.status !== "active") return { skipped: "code inconnu ou inactif" };

  const { data: existing } = await db.from("orders").select("id").eq("id", order.id).maybeSingle();
  if (existing) return { skipped: "déjà enregistrée" };

  const s = await getSettings(db);
  const points = pointsForSale(order.amount, inf.level as Level, s);
  const availableAt = new Date(Date.now() + s.pending_days * 86400_000).toISOString();
  const customerKey = order.email
    ? crypto.createHash("sha256").update(order.email.trim().toLowerCase()).digest("hex").slice(0, 32)
    : null;

  const { error } = await db.from("orders").insert({
    id: order.id,
    influencer_id: inf.id,
    order_name: order.name,
    code: order.code,
    amount: order.amount,
    customer_key: customerKey,
    created_at: order.createdAt,
    available_at: availableAt,
  });
  if (error) throw error;

  await db.from("points_ledger").insert({
    influencer_id: inf.id,
    delta: points,
    kind: "sale",
    status: "pending",
    label: `Vente ${order.name} (${order.amount.toFixed(2).replace(".", ",")} €)`,
    order_id: order.id,
    available_at: availableAt,
  });

  const before = inf.level;
  const { level } = await refreshLevel(db, inf.id, s);
  await notify(db, inf.id, { title: `Nouvelle vente : +${points} pts`, body: `Commande de ${order.amount.toFixed(2).replace(".", ",")} € avec ton code ${order.code}.` });
  if (level !== before) {
    await notify(db, inf.id, { title: `Niveau ${LEVEL_LABEL[level]} débloqué !`, body: `Tu gagnes maintenant ${rateFor(level, s)} % sur chaque vente.` });
  }
  await evaluateChallenges(db, inf.id);

  // Bonus de bienvenue : première commande d'un client (pas une commande de l'ambassadeur lui-même)
  const ownOrder = order.email?.trim().toLowerCase() === String(inf.email).trim().toLowerCase();
  if (!ownOrder) {
    const bonus = await creditWelcomeLater(db, inf, order.id, s);
    if (bonus > 0) await notify(db, inf.id, { title: `Bonus première vente : +${bonus} pts 🎁`, body: "Première commande d'un client avec ton code, tes points sont déjà disponibles." });
  }

  // Bonus de parrainage quand le filleul atteint le nombre de ventes prévu
  if (inf.referred_by && !inf.referral_rewarded) {
    const { count } = await db
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("influencer_id", inf.id)
      .neq("status", "cancelled");
    if ((count ?? 0) >= s.referral_sales) {
      await db.from("influencers").update({ referral_rewarded: true }).eq("id", inf.id);
      await db.from("points_ledger").insert({
        influencer_id: inf.referred_by,
        delta: s.referral_points,
        kind: "referral",
        label: "Bonus parrainage : ton filleul a atteint ses ventes",
      });
      await notify(db, inf.referred_by, { title: `Parrainage : +${s.referral_points} pts`, body: "Ton filleul a atteint ses ventes.", url: "/app/parrainage" });
    }
  }
  return { points };
}

/** Remboursement partiel ou total : retire les points correspondants. */
export async function recordRefund(db: SupabaseClient, orderId: number, refundedAmount: number) {
  const { data: order } = await db.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (!order || order.status === "cancelled") return;
  const { data: saleRows } = await db
    .from("points_ledger")
    .select("delta, status")
    .eq("order_id", orderId)
    .eq("kind", "sale");
  const sale = saleRows?.[0];
  if (!sale) return;
  const newRefunded = Math.min(Number(order.amount), Number(order.refunded) + refundedAmount);
  const ratio = refundedAmount / Number(order.amount);
  const lost = Math.min(sale.delta, Math.round(sale.delta * ratio));
  const fullyRefunded = newRefunded >= Number(order.amount) - 0.01;

  await db
    .from("orders")
    .update({ refunded: newRefunded, status: fullyRefunded ? "cancelled" : order.status })
    .eq("id", orderId);
  // Commande entièrement remboursée : le bonus de bienvenue attend la vente suivante.
  if (fullyRefunded) await db.from("points_ledger").update({ status: "cancelled" }).eq("order_id", orderId).eq("kind", "welcome");
  if (lost > 0) {
    await db.from("points_ledger").insert({
      influencer_id: order.influencer_id,
      delta: -lost,
      kind: "refund",
      status: sale.status === "pending" ? "pending" : "available",
      label: `Remboursement ${order.order_name ?? ""}`.trim(),
      order_id: orderId,
      available_at: order.available_at,
    });
  }
  const s = await getSettings(db);
  await refreshLevel(db, order.influencer_id, s);
}

/** Commande annulée : tous les points de la vente sont annulés. */
export async function cancelOrder(db: SupabaseClient, orderId: number) {
  const { data: order } = await db.from("orders").select("influencer_id, status").eq("id", orderId).maybeSingle();
  if (!order || order.status === "cancelled") return;
  await db.from("orders").update({ status: "cancelled" }).eq("id", orderId);
  await db.from("points_ledger").update({ status: "cancelled" }).eq("order_id", orderId);
  const s = await getSettings(db);
  await refreshLevel(db, order.influencer_id, s);
}

/** Passe en "disponible" les points dont le délai d'attente est écoulé. */
export async function releasePendingPoints(db: SupabaseClient) {
  const now = new Date().toISOString();
  await db.from("orders").update({ status: "available" }).eq("status", "pending").lte("available_at", now);
  const { data } = await db
    .from("points_ledger")
    .update({ status: "available" })
    .eq("status", "pending")
    .lte("available_at", now)
    .select("id");
  return data?.length ?? 0;
}

// ---------- Défis ----------

export type Challenge = {
  id: string;
  title: string;
  description: string | null;
  size: "petit" | "grand";
  metric: string;
  target: number;
  period: "once" | "week" | "month" | "cumul";
  reward_points: number;
  reward_text: string | null;
  active: boolean;
  sort: number;
};

function periodStart(period: Challenge["period"]) {
  const now = new Date();
  if (period === "month") return new Date(now.getFullYear(), now.getMonth(), 1);
  if (period === "week") {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const day = (d.getDay() + 6) % 7; // lundi = 0
    d.setDate(d.getDate() - day);
    return d;
  }
  return new Date(0);
}

export function periodKey(period: Challenge["period"]) {
  const start = periodStart(period);
  if (period === "month") return `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}`;
  if (period === "week") return `S-${start.toISOString().slice(0, 10)}`;
  return "toujours";
}

export type ChallengeProgress = Challenge & { value: number; done: boolean; submitted: boolean; refused: boolean; periodKey: string };

/** Calcule la progression de chaque défi actif pour un ambassadeur. */
export async function challengeProgress(db: SupabaseClient, influencerId: string): Promise<ChallengeProgress[]> {
  const [{ data: challenges }, { data: orders }, { data: inf }, { data: completions }, { data: filleuls }, { data: events }, board] =
    await Promise.all([
      db.from("challenges").select("*").eq("active", true).order("sort"),
      db.from("orders").select("amount, refunded, status, created_at, customer_key").eq("influencer_id", influencerId),
      db.from("influencers").select("*").eq("id", influencerId).single(),
      db.from("challenge_completions").select("challenge_id, period_key, status").eq("influencer_id", influencerId),
      db.from("influencers").select("id").eq("referred_by", influencerId).eq("status", "active"),
      db.from("event_applications").select("status").eq("influencer_id", influencerId).in("status", ["accepted", "attended"]),
      leaderboard(db, "month"),
    ]);

  const valid = (orders ?? []).filter((o) => o.status !== "cancelled");
  let rank: number | null = null;
  if ((challenges ?? []).some((c) => c.metric === "rank_top")) {
    rank = board.find((r) => r.influencer_id === influencerId)?.rank ?? null;
  }

  // Les défis « filleuls » sont remplacés par le bonus direct de parrainage (REFERRAL_ACCEPT_POINTS) : on les ignore.
  return (challenges ?? []).filter((c: Challenge) => c.metric !== "referrals").map((c: Challenge) => {
    const key = periodKey(c.period);
    const since = periodStart(c.period).getTime();
    const inPeriod = valid.filter((o) => new Date(o.created_at).getTime() >= since);
    let value = 0;
    switch (c.metric) {
      case "profile_complete":
        value = inf && inf.size_top && inf.address1 && inf.zip && inf.city && inf.relay_point ? 1 : 0;
        break;
      case "first_sale":
        value = valid.length;
        break;
      case "sales_count":
        value = inPeriod.length;
        break;
      case "weekend_sale":
        value = inPeriod.filter((o) => [0, 6].includes(new Date(o.created_at).getDay())).length;
        break;
      case "basket_over":
        value = valid.some((o) => Number(o.amount) >= c.target) ? c.target : Math.max(0, ...valid.map((o) => Number(o.amount)));
        break;
      case "distinct_customers":
        value = new Set(valid.map((o) => o.customer_key).filter(Boolean)).size;
        break;
      case "sales_amount":
        value = Number(inf?.total_sales ?? 0);
        break;
      case "referrals":
        value = filleuls?.length ?? 0;
        break;
      case "events":
        value = events?.length ?? 0;
        break;
      case "rank_top":
        value = rank ?? 0;
        break;
    }
    // Un défi passé de « chaque semaine » à « une fois » reste réussi s'il a déjà été validé une semaine passée.
    const completion =
      (completions ?? []).find((x) => x.challenge_id === c.id && x.period_key === key) ??
      (c.period === "once" ? (completions ?? []).find((x) => x.challenge_id === c.id && x.status === "done") : undefined);
    let done = completion?.status === "done";
    if (c.metric === "rank_top") done = rank !== null && rank <= c.target && valid.length > 0;
    else if (c.metric !== "manual" && !done) done = value >= c.target;
    return { ...c, value, done, submitted: completion?.status === "submitted", refused: completion?.status === "refused", periodKey: key };
  });
}

/** Plafond du mois pour les défis avec preuve : points déjà crédités, et vente récente ou non. */
export async function proofAllowance(db: SupabaseClient, influencerId: string) {
  const since = new Date(Date.now() - SALE_WINDOW_DAYS * 86400_000).toISOString();
  const [ledger, sales] = await Promise.all([
    db.from("points_ledger").select("delta").eq("influencer_id", influencerId).eq("kind", "challenge").neq("status", "cancelled")
      .like("label", `${PROOF_LABEL}%`).gte("created_at", periodStart("month").toISOString()),
    db.from("orders").select("id", { count: "exact", head: true }).eq("influencer_id", influencerId).neq("status", "cancelled").gte("created_at", since),
  ]);
  if (ledger.error) throw ledger.error;
  if (sales.error) throw sales.error;
  const used = (ledger.data ?? []).reduce((t, l) => t + Number(l.delta), 0);
  const hasRecentSale = (sales.count ?? 0) > 0;
  return { used, hasRecentSale, cap: hasRecentSale ? PROOF_CAP_WITH_SALE : PROOF_CAP_NO_SALE };
}

/** Valide automatiquement les défis atteints et crédite leurs points (une fois par période). */
export async function evaluateChallenges(db: SupabaseClient, influencerId: string) {
  const progress = await challengeProgress(db, influencerId);
  for (const c of progress) {
    if (c.metric === "manual" || c.metric === "rank_top" || !c.done) continue;
    const { data: inserted, error } = await db
      .from("challenge_completions")
      .insert({ challenge_id: c.id, influencer_id: influencerId, period_key: c.periodKey, status: "done" })
      .select("id")
      .maybeSingle();
    if (error || !inserted) continue; // déjà validé pour cette période
    if (c.reward_points > 0) {
      await db.from("points_ledger").insert({
        influencer_id: influencerId,
        delta: c.reward_points,
        kind: "challenge",
        label: `Défi réussi : ${c.title}`,
      });
      await notify(db, influencerId, { title: `Défi réussi : +${c.reward_points} pts`, body: c.title });
    }
  }
}
