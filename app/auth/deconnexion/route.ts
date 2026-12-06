import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" }); // seulement cet appareil
  return NextResponse.redirect(new URL("/connexion", request.url), { status: 303 });
}
