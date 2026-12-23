import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Photos de profil des ambassadeurs : espace privé « photos », un fichier par personne (<id>.jpg). Pas de colonne en base. */
export const PHOTO_BUCKET = "photos";
const pathFor = (id: string) => `${id}.jpg`;

async function ensureBucket(db: SupabaseClient) {
  const { data } = await db.storage.getBucket(PHOTO_BUCKET);
  if (!data) await db.storage.createBucket(PHOTO_BUCKET, { public: false, fileSizeLimit: 10 * 1024 * 1024 });
}

/** Enregistre la photo si un fichier image a été envoyé. Renvoie true si une photo a été enregistrée. */
export async function savePhoto(db: SupabaseClient, influencerId: string, file: FormDataEntryValue | null) {
  if (!(file instanceof File) || file.size === 0 || !file.type.startsWith("image/")) return false;
  await ensureBucket(db);
  const { error } = await db.storage.from(PHOTO_BUCKET).upload(pathFor(influencerId), file, { contentType: file.type, upsert: true, cacheControl: "60" });
  if (error) console.error("photo", error.message);
  else revalidateTag("photos");
  return !error;
}

const HALF_HOUR = 1800;

/**
 * Liens temporaires (1 h) vers les photos existantes, par id d'ambassadeur.
 * Le même lien est réutilisé pendant une demi-heure : le téléphone garde la photo au lieu de la retélécharger à chaque écran.
 */
export async function photoUrls(db: SupabaseClient, ids: string[], download = false): Promise<Record<string, string>> {
  if (ids.length === 0) return {};
  const sorted = [...ids].sort();
  // La demi-heure en cours fait partie de la clé : un lien périmé ne peut jamais ressortir du cache.
  const slot = Math.floor(Date.now() / (HALF_HOUR * 1000));
  const sign = unstable_cache(
    async () => {
      const { data, error } = await db.storage.from(PHOTO_BUCKET).createSignedUrls(sorted.map(pathFor), 3600, download ? { download: true } : undefined);
      if (error) throw error; // une panne n'est pas gardée en cache
      const out: Record<string, string> = {};
      (data ?? []).forEach((d, i) => { if (d.signedUrl && !d.error) out[sorted[i]] = d.signedUrl; });
      return out;
    },
    ["photo-urls", String(slot), String(download), ...sorted],
    { revalidate: HALF_HOUR, tags: ["photos"] }
  );
  try { return await sign(); } catch { return {}; }
}

export async function photoUrl(db: SupabaseClient, id: string, download = false) {
  return (await photoUrls(db, [id], download))[id] ?? null;
}

export async function hasPhoto(db: SupabaseClient, id: string) {
  return Boolean(await photoUrl(db, id));
}

/** Petit défi « Ajoute ta photo de profil » (points offerts une seule fois). */
export const PHOTO_CHALLENGE = { title: "Ajoute ta photo de profil", points: 10 };
const PHOTO_LABEL = `Défi réussi : ${PHOTO_CHALLENGE.title}`;

export async function photoRewarded(db: SupabaseClient, id: string) {
  const { data } = await db.from("points_ledger").select("id").eq("influencer_id", id).eq("kind", "challenge").eq("label", PHOTO_LABEL).limit(1);
  return (data ?? []).length > 0;
}

export async function rewardPhoto(db: SupabaseClient, id: string) {
  if (await photoRewarded(db, id)) return;
  await db.from("points_ledger").insert({ influencer_id: id, delta: PHOTO_CHALLENGE.points, kind: "challenge", label: PHOTO_LABEL });
  const { notify } = await import("@/lib/push");
  await notify(db, id, { title: `Défi réussi : +${PHOTO_CHALLENGE.points} pts`, body: PHOTO_CHALLENGE.title });
}
