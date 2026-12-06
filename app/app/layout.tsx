import TabBar from "@/components/TabBar";
import LiveUpdates from "@/components/LiveUpdates";
import { requireInfluencer } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { inf } = await requireInfluencer();
  return (
    <div className="phone">
      <LiveUpdates influencerId={inf.id} />
      <main>{children}</main>
      <TabBar />
    </div>
  );
}
