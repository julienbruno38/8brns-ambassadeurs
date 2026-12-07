import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export const PROOF_BUCKET = "preuves";
const STORAGE_PREFIX = "fichier:";

/** Une preuve = des lignes : liens (https://…) et fichiers envoyés (« fichier:chemin »). */
export function parseProof(raw: string | null) {
  const lines = (raw ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  return {
    links: lines.filter((l) => !l.startsWith(STORAGE_PREFIX)),
    files: lines.filter((l) => l.startsWith(STORAGE_PREFIX)).map((l) => l.slice(STORAGE_PREFIX.length)),
  };
}

export const fileLine = (path: string) => `${STORAGE_PREFIX}${path}`;

/** Crée l'espace de stockage privé des preuves s'il n'existe pas encore. */
export async function ensureBucket(db: SupabaseClient) {
  const { data } = await db.storage.getBucket(PROOF_BUCKET);
  if (!data) await db.storage.createBucket(PROOF_BUCKET, { public: false, fileSizeLimit: 8 * 1024 * 1024 });
}

/** Liens temporaires (1 h) pour afficher les captures dans le back-office. */
export async function signedProofUrls(db: SupabaseClient, paths: string[]) {
  if (paths.length === 0) return [];
  const { data } = await db.storage.from(PROOF_BUCKET).createSignedUrls(paths, 3600);
  return (data ?? []).map((d) => d.signedUrl).filter(Boolean) as string[];
}
