import { requireAdmin } from "@/lib/auth";
import { photoUrls } from "@/lib/photos";
import { cleanHandle, splitName } from "@/lib/visuals";
import PresentationCards, { TeamCard } from "@/components/PresentationCards";

export const dynamic = "force-dynamic";

export default async function Presentation() {
  const { db } = await requireAdmin();
  const { data } = await db.from("influencers").select("id, full_name, instagram, socials").eq("status", "active").order("full_name");
  const rows = data ?? [];
  const photos = await photoUrls(db, rows.map((i: any) => i.id));
  const people = rows
    .filter((i: any) => photos[i.id])
    .map((i: any) => ({ id: i.id, ...splitName(i.full_name), handle: cleanHandle(i.instagram || i.socials?.instagram), thumb: photos[i.id] }));
  const without = rows.length - people.length;

  return (
    <>
      <h1>Présenter la team</h1>
      <p className="muted small">
        Visuels prêts à poster pour présenter tes ambassadeurs sur les réseaux : photo de profil, prénom et nom, une phrase si tu veux, et son compte Instagram. Pas de code promo ni de chiffres.
        {" "}{people.length} ambassadeur{people.length > 1 ? "s ont" : " a"} une photo{without > 0 ? `, ${without} n'en ont pas encore (le petit défi « Ajoute ta photo de profil » les y pousse)` : ""}.
      </p>
      {people.length === 0 ? (
        <div className="card muted">Personne n'a encore de photo de profil.</div>
      ) : (
        <>
          <TeamCard people={people} />
          <PresentationCards people={people} />
        </>
      )}
    </>
  );
}
