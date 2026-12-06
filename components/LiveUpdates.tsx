"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/** Écoute les nouveaux points en temps réel, affiche une alerte et rafraîchit l'écran. */
export default function LiveUpdates({ influencerId }: { influencerId: string }) {
  const router = useRouter();
  const [toast, setToast] = useState<{ title: string; pts: number } | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`points-${influencerId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "points_ledger", filter: `influencer_id=eq.${influencerId}` },
        (payload) => {
          const row = payload.new as { delta: number; kind: string; label: string };
          const title = row.kind === "sale" ? "Nouvelle vente avec ton code" : row.label;
          setToast({ title, pts: row.delta });
          router.refresh();
          setTimeout(() => setToast(null), 5000);
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [influencerId, router]);

  if (!toast) return null;
  return (
    <div className="notice toast" role="status">
      <span>{toast.title}</span>
      <span>{toast.pts > 0 ? "+" : ""}{toast.pts} pts</span>
    </div>
  );
}
