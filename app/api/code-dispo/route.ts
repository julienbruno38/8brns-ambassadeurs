import { NextResponse, type NextRequest } from "next/server";
import { adminDb } from "@/lib/supabase/admin";
import { normalizeCode } from "@/lib/points";
import { codeExistsInShop, shopifyConfigured } from "@/lib/shopify";

export async function GET(request: NextRequest) {
  const code = normalizeCode(new URL(request.url).searchParams.get("code") ?? "");
  if (code.length < 4) return NextResponse.json({ ok: false, message: "4 caractères minimum" });
  const { data } = await adminDb().from("influencers").select("id").eq("code", code).maybeSingle();
  let taken = Boolean(data);
  if (!taken && shopifyConfigured()) {
    try { taken = await codeExistsInShop(code); } catch { /* on vérifiera à la validation */ }
  }
  return NextResponse.json(taken ? { ok: false, message: "Déjà pris, essaie une variante" } : { ok: true, message: "Disponible" });
}
