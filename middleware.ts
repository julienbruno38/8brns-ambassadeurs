import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );
  // Vérifie la session (et la rafraîchit si besoin) sans appel réseau quand les clés Supabase le permettent.
  // Les pages revérifient ensuite le compte auprès de Supabase (lib/auth.ts).
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  const path = request.nextUrl.pathname;
  if (signedIn && path === "/connexion" && !request.nextUrl.searchParams.has("erreur")) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }
  if (!signedIn && (path.startsWith("/app") || path.startsWith("/admin") || path.startsWith("/bienvenue"))) {
    const url = request.nextUrl.clone();
    url.pathname = "/connexion";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  // Toutes les pages (pour rafraîchir et enregistrer la session à chaque visite),
  // sauf les fichiers statiques, les icônes et les webhooks.
  matcher: ["/((?!_next/static|_next/image|api/webhooks|api/cron|sw.js|manifest.webmanifest|.*\\.(?:png|jpg|jpeg|svg|ico|webp)$).*)"],
};
