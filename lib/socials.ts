/** Réseaux proposés dans la candidature (tous facultatifs, au moins un demandé). */
export const SOCIALS = [
  { key: "instagram", label: "Instagram", placeholder: "@toncompte ou lien" },
  { key: "tiktok", label: "TikTok", placeholder: "@toncompte ou lien" },
  { key: "youtube", label: "YouTube", placeholder: "lien de ta chaîne" },
  { key: "strava", label: "Strava", placeholder: "lien de ton profil" },
  { key: "facebook", label: "Facebook", placeholder: "lien de ta page" },
  { key: "autre", label: "Autre (site, X, Twitch…)", placeholder: "lien" },
] as const;

const BASE: Record<string, string> = {
  instagram: "https://instagram.com/",
  tiktok: "https://www.tiktok.com/@",
};

/** Transforme « @compte » ou « compte » en lien cliquable quand c'est possible. */
export function socialUrl(key: string, value: string) {
  const v = value.trim();
  if (/^https?:\/\//i.test(v)) return v;
  if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(v)) return `https://${v}`;
  const handle = v.replace(/^@/, "");
  return BASE[key] ? BASE[key] + handle : null;
}

export function ageFrom(birth: string | null | undefined) {
  if (!birth) return null;
  const b = new Date(birth);
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) age--;
  return age;
}
