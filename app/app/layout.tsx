import { Suspense } from "react";
import TabBar from "@/components/TabBar";
import LiveUpdates from "@/components/LiveUpdates";
import { requireInfluencer } from "@/lib/auth";
import LeaderboardDrawer from "@/components/LeaderboardDrawer";
import { getBoards } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

/** Le classement arrive après la page : il ne la retarde pas. */
async function Drawer() {
  const { inf, db } = await requireInfluencer();
  const boards = await getBoards(db, inf.id);
  return <LeaderboardDrawer month={boards.month} levels={boards.levels} myRank={boards.month.find((r) => r.me)?.rank} />;
}

async function Live() {
  const { inf } = await requireInfluencer();
  return <LiveUpdates influencerId={inf.id} />;
}

/** Le cadre part tout de suite, sans attendre la base. Chaque page doit donc appeler requireInfluencer() elle-même. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="phone">
      <Suspense><Live /></Suspense>
      <main>{children}</main>
      <Suspense><Drawer /></Suspense>
      <TabBar />
    </div>
  );
}
