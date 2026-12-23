/** Règles qui limitent le coût des défis avec preuve. Fonctions pures, sans accès à la base. */

/** Points maximum par mois pour les défis avec preuve : sans vente sur SALE_WINDOW_DAYS jours, puis avec au moins une vente. */
export const PROOF_CAP_NO_SALE = 50;
export const PROOF_CAP_WITH_SALE = 150;
export const SALE_WINDOW_DAYS = 30;

/** Points crédités pour un défi avec preuve, une fois le plafond du mois appliqué. */
export function cappedReward(reward: number, usedThisMonth: number, hasRecentSale: boolean) {
  const cap = hasRecentSale ? PROOF_CAP_WITH_SALE : PROOF_CAP_NO_SALE;
  return Math.max(0, Math.min(reward, cap - usedThisMonth));
}

// ---------- Journal des points ----------

/** Libellé des défis avec preuve : distinct de « Défi réussi » (défis automatiques), pour ne compter qu'eux dans le plafond. */
export const PROOF_LABEL = "Défi validé : ";
export const proofLabel = (title: string, partial: boolean) => `${PROOF_LABEL}${title}${partial ? " (plafond du mois atteint)" : ""}`;
export const correctionLabel = (title: string) => `Correction : défi « ${title} » compté deux fois`;

/**
 * Points réellement versés pour chaque validation encore en place d'un défi, de la plus ancienne à la plus récente.
 * Le barème a pu changer depuis : on relit le journal au lieu de prendre les points actuels du défi.
 */
export function paidAmounts(ledger: { label: string; delta: number }[], title: string) {
  const labels = new Set([`Défi réussi : ${title}`, proofLabel(title, false), proofLabel(title, true)]);
  const paid = ledger.filter((l) => labels.has(l.label) && l.delta >= 0).map((l) => l.delta);
  const corrections = ledger.filter((l) => l.label === correctionLabel(title)).length;
  return paid.slice(0, Math.max(0, paid.length - corrections));
}

/** Total versé pour les `count` dernières validations (points actuels du défi si le journal ne les retrouve pas, ex. défi renommé). */
export function paidForLast(paid: number[], count: number, fallback: number) {
  let total = 0;
  for (let k = 0; k < count; k++) total += paid[paid.length - 1 - k] ?? fallback;
  return total;
}

// ---------- Preuves ----------

/** Identifie une publication à partir de son lien. Renvoie null pour un simple lien de profil, réutilisable d'un défi à l'autre. */
export function publicationKey(raw: string): string | null {
  let url: URL;
  try { url = new URL(raw.trim()); } catch { return null; }
  const host = url.hostname.toLowerCase().replace(/^(www|m|mobile)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  if (host === "instagram.com") {
    // Même publication : /p/ID, /reel/ID, /reels/ID ou /compte/reel/ID
    const at = parts.findIndex((p) => ["p", "reel", "reels", "tv"].includes(p));
    if (at >= 0 && parts[at + 1]) return `instagram:${parts[at + 1]}`;
    if (parts.length < 2) return null;
  }
  if (host === "tiktok.com" && parts.length < 2) return null;
  if (parts.length === 0) return null;
  const video = url.searchParams.get("v") ?? url.searchParams.get("story_fbid");
  return `${host}/${parts.join("/")}${video ? `?${video}` : ""}`;
}

/** Empreinte de la capture, gardée dans le nom du fichier : <date>-<n>-<empreinte>.jpg. Absente des anciens envois. */
export const fileHash = (path: string) => path.match(/-([0-9a-f]{32})\.jpg$/)?.[1] ?? null;

// ---------- Barème conseillé et défis qui se ressemblent ----------

const plain = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[«»"]/g, "").trim();

const ADVISED: Record<string, number> = {
  "mettre ton code dans ta bio": 15,
  "ton code dans ta bio": 15,
  "story en tenue 8brns": 10,
  "repartage un post 8brns": 10,
  "ton code en story": 10,
  "sondage ou question en story": 10,
  "publier une photo en tenue 8brns": 20,
  "post photo en 8brns": 20,
  "3 stories avec ton code cette semaine": 20,
  "3 stories dans la semaine": 20,
  "reel a l'entrainement": 30,
  "reel prepare ta seance": 30,
};
/** Maximum conseillé pour un défi avec preuve qui n'est pas dans la liste. */
export const ADVISED_MAX = 30;
export const advisedPoints = (title: string) => ADVISED[plain(title)] ?? ADVISED_MAX;

const FAMILIES: [string, RegExp][] = [
  ["code dans la bio", /\bbio\b/],
  ["3 stories", /\b3 stories\b/],
  ["photo en tenue", /\b(post|publier|publie) (une )?photo\b/],
];
const family = (title: string) => FAMILIES.find(([, re]) => re.test(plain(title)))?.[0] ?? null;

type Row = { id: string; title: string; metric: string; active: boolean; period: string; reward_points: number };
export type Saving = { id: string; title: string; before: number; after: number; twinOf: string | null };

/**
 * Défis avec preuve actifs à alléger : points au-dessus du barème, ou jumeau d'un autre défi actif.
 * Dans une famille de jumeaux, on garde de préférence celui à faire une seule fois.
 */
export function savings(challenges: Row[]): Saving[] {
  const proofs = challenges.filter((c) => c.metric === "manual" && c.active);
  const kept = new Map<string, Row>();
  for (const c of [...proofs].sort((a, b) => Number(b.period === "once") - Number(a.period === "once"))) {
    const f = family(c.title);
    if (f && !kept.has(f)) kept.set(f, c);
  }
  return proofs
    .map((c) => {
      const f = family(c.title);
      const keeper = f ? kept.get(f)! : c;
      return { id: c.id, title: c.title, before: c.reward_points, after: Math.min(c.reward_points, advisedPoints(c.title)), twinOf: keeper.id === c.id ? null : keeper.title };
    })
    .filter((x) => x.twinOf || x.after < x.before);
}
