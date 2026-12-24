import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { adminEmails } from "@/lib/admins";

// L'icône de l'app ouvre toujours /app. Pour un gestionnaire sans fiche ambassadeur, on retient son compte
// (posé par lib/auth.ts via ?memoriser=1) et on l'envoie directement au back-office à l'ouverture suivante.
const MANAGER_COOKIE = "8brns-gestion";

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
  // Une redirection doit aussi emporter la session rafraîchie, sinon la personne serait déconnectée.
  const withSession = (redirect: NextResponse) => {
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  };
  // Vérifie la session (et la rafraîchit si besoin) sans appel réseau quand les clés Supabase le permettent.
  // Les pages revérifient ensuite le compte auprès de Supabase (lib/auth.ts).
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  const path = request.nextUrl.pathname;
  const claims = data?.claims;
  const isAdmin = adminEmails().includes(String(claims?.email ?? "").toLowerCase());
  if (claims && isAdmin) {
    const url = request.nextUrl.clone();
    if (path === "/app" && request.cookies.get(MANAGER_COOKIE)?.value === claims.sub) {
      url.pathname = "/admin";
      return withSession(NextResponse.redirect(url));
    }
    if (path === "/admin" && url.searchParams.has("memoriser")) {
      response.cookies.set(MANAGER_COOKIE, claims.sub, { path: "/", httpOnly: true, secure: url.protocol === "https:", sameSite: "lax", maxAge: 60 * 60 * 24 * 90 });
    }
  }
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
