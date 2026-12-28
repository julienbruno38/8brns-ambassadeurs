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
        <div className="notice small">Déjà ambassadeur ? <a href="/connexion">Accède à ton espace</a></div>
        <p className="muted">
          Tu veux représenter 8BRNS ? Présente-toi, partage tes réseaux et dis-nous ce que tu aimerais faire avec la marque. On revient vers toi rapidement.
        </p>
        {parrain && <div className="notice">Tu es parrainé·e par le code {parrain.toUpperCase()}.</div>}
        <FormErrors code={erreur} />
        <SignupForm parrain={parrain} />
      </main>
    </div>
  );
}
