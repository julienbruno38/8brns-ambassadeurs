import { NextResponse, type NextRequest } from "next/server";
import { adminDb } from "@/lib/supabase/admin";
import { releasePendingPoints } from "@/lib/points";

/** Tâche quotidienne (Vercel Cron) : rend disponibles les points dont le délai est passé. */
export async function GET(request: NextRequest) {
  if (request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "non autorisé" }, { status: 401 });
  }
  const released = await releasePendingPoints(adminDb());
  return NextResponse.json({ ok: true, released });
}
