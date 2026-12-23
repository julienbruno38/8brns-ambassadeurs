import { Suspense } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import TabBar from "@/components/TabBar";
import LiveUpdates from "@/components/LiveUpdates";
import { requireInfluencer } from "@/lib/auth";
import LeaderboardDrawer from "@/components/LeaderboardDrawer";
import { getBoards } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

/** Le classement arrive après la page : il ne la retarde pas. */
async function Drawer({ db, me }: { db: SupabaseClient; me: string }) {
  const boards = await getBoards(db, me);
  return <LeaderboardDrawer month={boards.month} levels={boards.levels} myRank={boards.month.find((r) => r.me)?.rank} />;
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { inf, db } = await requireInfluencer();
  return (
    <div className="phone">
      <LiveUpdates influencerId={inf.id} />
      <main>{children}</main>
      <Suspense><Drawer db={db} me={inf.id} /></Suspense>
      <TabBar />
    </div>
  );
}
