import SignupForm from "@/components/SignupForm";
import { adminDb } from "@/lib/supabase/admin";
import { getSettings } from "@/lib/points";
import { FormErrors } from "@/components/FormErrors";

export const dynamic = "force-dynamic";

export default async function DevenirAmbassadeur({ searchParams }: { searchParams: Promise<{ parrain?: string; erreur?: string }> }) {
  const { parrain, erreur } = await searchParams;
  const s = await getSettings(adminDb());
  return (
    <div className="phone">
      <main className="stack">
        <div className="brand">8BRNS</div>
        <h1 style={{ fontSize: 34 }}>Deviens ambassadeur</h1>
        <p className="muted">
          Ton code, tes points, tes vêtements. {s.welcome_points / s.points_per_euro} € offerts dès que ta candidature est acceptée,
          puis chaque vente avec ton code te rapporte des points à dépenser sur le site. Livraison offerte en point relais.
        </p>
        {parrain && <div className="notice">Tu es parrainé·e par le code {parrain.toUpperCase()}.</div>}
        <FormErrors code={erreur} />
        <SignupForm parrain={parrain} discount={s.customer_discount} />
      </main>
    </div>
  );
}
