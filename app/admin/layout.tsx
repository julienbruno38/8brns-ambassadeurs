import { Suspense } from "react";
import AdminNav from "@/components/AdminNav";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Les pastilles du menu arrivent après la page : elles ne la retardent pas. */
async function Nav() {
  const { db } = await requireAdmin();
  const [{ count: cands }, { count: apps }, { count: props }, { count: proofs }] = await Promise.all([
    db.from("influencers").select("id", { count: "exact", head: true }).eq("status", "pending"),
    db.from("event_applications").select("id", { count: "exact", head: true }).eq("status", "pending"),
    db.from("event_proposals").select("id", { count: "exact", head: true }).eq("status", "pending"),
    db.from("challenge_completions").select("id", { count: "exact", head: true }).eq("status", "submitted"),
  ]);
  return <AdminNav badges={{ "/admin/candidatures": cands ?? 0, "/admin/evenements": (apps ?? 0) + (props ?? 0), "/admin/defis": proofs ?? 0 }} />;
}

async function Email() {
  const { user } = await requireAdmin();
  return <>{user.email}</>;
}

/** Le cadre part tout de suite, sans attendre la base. Chaque page doit donc appeler requireAdmin() elle-même. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="admin">
      <aside>
        <div className="brand" style={{ marginBottom: 18 }}>8BRNS · Ambassadeurs</div>
        <Suspense fallback={<AdminNav badges={{}} />}><Nav /></Suspense>
        <div className="admin-foot tiny muted">
          <Suspense fallback={<>&nbsp;</>}><Email /></Suspense>
          <form action="/auth/deconnexion" method="post"><button className="btn ghost small" style={{ marginTop: 8 }}>Déconnexion</button></form>
        </div>
      </aside>
      <main>{children}</main>
    </div>
  );
}
