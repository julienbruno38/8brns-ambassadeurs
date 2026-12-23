import { welcomeParts } from "@/lib/welcome";
import { redirect } from "next/navigation";
import { requireInfluencer } from "@/lib/auth";
import { getSettings } from "@/lib/points";
import CodePicker from "./CodePicker";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  court: "Ton code doit faire au moins 4 caractères.",
  pris: "Ce code est déjà pris, essaie une variante.",
  shopify: "Le code n'a pas pu être créé sur la boutique. Réessaie dans un instant ou préviens la marque.",
};

export default async function Bienvenue({ searchParams }: { searchParams: Promise<{ erreur?: string }> }) {
  const { erreur } = await searchParams;
  const { inf, db } = await requireInfluencer({ allowNoCode: true });
  if (inf.code) redirect("/app");
  const s = await getSettings(db);
  const { data: gifts } = await db.from("points_ledger").select("id").eq("influencer_id", inf.id).eq("kind", "welcome").limit(1);
  const first = String(inf.full_name).split(" ")[0];
  return (
    <div className="phone">
      <main className="stack">
        <div className="brand">8BRNS</div>
        <span className="pill" style={{ alignSelf: "flex-start", fontSize: 12 }}>Bienvenue dans la team</span>
        <h1 style={{ fontSize: 34 }}>Bravo {first} !</h1>
        <p className="muted">
          Ta candidature est acceptée. {(gifts ?? []).length > 0 && `Ton bon de bienvenue de ${welcomeParts(s).nowEur} € est déjà crédité. `}{welcomeParts(s).laterEur} € se débloquent dès la première commande d'un client avec ton code.
          Dernière étape : choisis ton code promo. Tes abonnés auront -{s.customer_discount} % avec, et chaque vente te rapporte des points.
        </p>
        {erreur && ERRORS[erreur] && <div className="error">{ERRORS[erreur]}</div>}
        <CodePicker discount={s.customer_discount} />
      </main>
    </div>
  );
}
