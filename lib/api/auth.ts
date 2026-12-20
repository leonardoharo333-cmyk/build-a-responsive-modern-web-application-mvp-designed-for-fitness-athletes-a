import "server-only";
import { NextResponse } from "next/server";
import { getAdminSupabase, getSessionUser } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/env";

export function jsonError(status: number, message: string) {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Same-origin check for cookie-authenticated POSTs (defence in depth on top of
 * SameSite=Lax session cookies).
 */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // non-browser clients; the session cookie is still required
  const self = new URL(request.url).origin;
  return origin === self || origin === siteOrigin();
}

/** Signed-in user + their profile (read with the service role), or an error response. */
export async function requireUserProfile(request: Request) {
  if (!sameOrigin(request)) return { error: jsonError(403, "Cross-origin request refused.") } as const;
  const user = await getSessionUser();
  if (!user) return { error: jsonError(401, "Please sign in first.") } as const;
  const admin = getAdminSupabase();
  if (!admin) return { error: jsonError(503, "Accounts aren't configured on this deployment.") } as const;
  const { data: profile, error } = await admin.from("profiles").select("*").eq("id", user.id).single();
  if (error || !profile) return { error: jsonError(404, "Profile not found.") } as const;
  return { user, profile, admin } as const;
}
