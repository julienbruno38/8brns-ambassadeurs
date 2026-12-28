import SignupForm from "@/components/SignupForm";
import { adminDb } from "@/lib/supabase/admin";
import { getSettings } from "@/lib/points";
import { FormErrors } from "@/components/FormErrors";

export const dynamic = "force-dynamic";

export default async function Invitation({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ erreur?: string; email?: string }> }) {
  const { token } = await params;
  const { erreur, email } = await searchParams;
  const db = adminDb();
  const { data: invite } = await db.from("invites").select("*").eq("token", decodeURIComponent(token)).maybeSingle();
  const s = await getSettings(db);
  const valid = invite && !invite.used_at && new Date(invite.expires_at) > new Date();
  return (
    <div className="phone">
      <main className="stack">
        <div className="brand">8BRNS</div>
        {!valid ? (
          <>
            <h1>Lien expiré</h1>
            <p className="muted">Ce lien d'invitation a déjà été utilisé ou a expiré. Demande un nouveau lien à la marque. Si ta candidature est déjà acceptée, <a href="/connexion">connecte-toi à ton espace</a>.</p>
          </>
        ) : (
          <>
            <span className="pill" style={{ alignSelf: "flex-start", fontSize: 12 }}>Invitation personnelle</span>
            <h1 style={{ fontSize: 34 }}>Deviens ambassadeur</h1>
            <p className="muted">
              Tu veux représenter 8BRNS ? Présente-toi, partage tes réseaux et dis-nous ce que tu aimerais faire avec la marque. On revient vers toi rapidement.
            </p>
            <FormErrors code={erreur} />
            <SignupForm token={invite.token} name={invite.name ?? undefined} instagram={invite.instagram ?? undefined} email={email} />
          </>
        )}
      </main>
    </div>
  );
}
