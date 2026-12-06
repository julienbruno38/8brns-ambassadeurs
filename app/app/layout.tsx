import TabBar from "@/components/TabBar";
import LiveUpdates from "@/components/LiveUpdates";
import { requireInfluencer } from "@/lib/auth";
import LeaderboardDrawer from "@/components/LeaderboardDrawer";
import { getBoards } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { inf, db } = await requireInfluencer();
  const boards = await getBoards(db, inf.id);
  return (
    <div className="phone">
      <LiveUpdates influencerId={inf.id} />
      <main>{children}</main>
      <LeaderboardDrawer month={boards.month} levels={boards.levels} myRank={boards.month.find((r) => r.me)?.rank} />
      <TabBar />
    </div>
  );
}
