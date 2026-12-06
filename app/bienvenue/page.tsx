import { redirect } from "next/navigation";
import { requireInfluencer } from "@/lib/auth";
import { getSettings } from "@/lib/points";
import CodePicker from "./CodePicker";

export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  court: "Tape au moins 3 lettres avant le 10.",
  pris: "Ce code est déjà pris, essaie une variante.",
  shopify: "Le code n'a pas pu être créé sur la boutique. Réessaie dans un instant ou préviens la marque.",
};

export default async function Bienvenue({ searchParams }: { searchParams: Promise<{ erreur?: string }> }) {
  const { erreur } = await searchParams;
  const { inf, db } = await requireInfluencer({ allowNoCode: true });
  if (inf.code) redirect("/app");
  const s = await getSettings(db);
  const first = String(inf.full_name).split(" ")[0];
  return (
    <div className="phone">
      <main className="stack">
        <div className="brand">8BRNS</div>
        <span className="pill" style={{ alignSelf: "flex-start", fontSize: 12 }}>Bienvenue dans la team</span>
        <h1 style={{ fontSize: 34 }}>Bravo {first} !</h1>
        <p className="muted">
          Ta candidature est acceptée. Ton bon de bienvenue de {s.welcome_points / s.points_per_euro} € est déjà crédité.
          Dernière étape : crée ton code promo, il finira par 10. Tes abonnés auront -{s.customer_discount} % avec, et chaque vente te rapporte des points.
        </p>
        {erreur && ERRORS[erreur] && <div className="error">{ERRORS[erreur]}</div>}
        <CodePicker discount={s.customer_discount} />
      </main>
    </div>
  );
}
