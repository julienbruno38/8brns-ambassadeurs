import AdminNav from "@/components/AdminNav";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { db, user } = await requireAdmin();
  const [{ count: cands }, { count: apps }, { count: props }, { count: proofs }] = await Promise.all([
    db.from("influencers").select("id", { count: "exact", head: true }).eq("status", "pending"),
    db.from("event_applications").select("id", { count: "exact", head: true }).eq("status", "pending"),
    db.from("event_proposals").select("id", { count: "exact", head: true }).eq("status", "pending"),
    db.from("challenge_completions").select("id", { count: "exact", head: true }).eq("status", "submitted"),
  ]);
  return (
    <div className="admin">
      <aside>
        <div className="brand" style={{ marginBottom: 18 }}>8BRNS · Ambassadeurs</div>
        <AdminNav badges={{ "/admin/candidatures": cands ?? 0, "/admin/evenements": (apps ?? 0) + (props ?? 0), "/admin/defis": proofs ?? 0 }} />
        <div style={{ marginTop: "auto", paddingTop: 20 }} className="tiny muted">
          {user.email}
          <form action="/auth/deconnexion" method="post"><button className="btn ghost small" style={{ color: "#fff", borderColor: "#fff", marginTop: 8 }}>Déconnexion</button></form>
        </div>
      </aside>
      <main>{children}</main>
    </div>
  );
}
