import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";

/**
 * Refreshes the Supabase auth session cookie on navigation so server routes see a
 * valid user. Does nothing in demo mode. No page is blocked here: /method, the
 * Support drawer, /pricing and demo mode stay public.
 */
export async function middleware(request: NextRequest) {
  if (!isSupabaseConfigured) return NextResponse.next();

  // If the emailRedirectTo URL isn't in Supabase's allow-list, Supabase falls back to the Site URL
  // and the PKCE ?code= lands on "/" (or another page) where nothing exchanges it. Forward it.
  const { pathname, searchParams } = request.nextUrl;
  if (searchParams.has("code") && !pathname.startsWith("/auth/") && !pathname.startsWith("/api/")) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth/callback";
    if (!url.searchParams.has("next")) url.searchParams.set("next", pathname === "/" ? "/" : pathname);
    return NextResponse.redirect(url);
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  // Validates and, if needed, refreshes the session. Must run before any response is returned.
  await supabase.auth.getUser();
  return response;
}

export const config = {
  // Skip static assets and machine-to-machine endpoints (webhook verifies its own signature; cron uses a secret).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/stripe/webhook|api/reminders|api/wearables/webhook|manifest.webmanifest|\\.well-known|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
