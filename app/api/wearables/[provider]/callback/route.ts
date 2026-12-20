import { cookies } from "next/headers";
import { timingSafeEqual } from "node:crypto";
import { getAdminSupabase, getSessionUser } from "@/lib/supabase/server";
import { exchangeCode, fetchProviderUserId } from "@/lib/wearables/providers";
import { providerEnv } from "@/lib/wearables/flags";
import { saveConnection, syncConnection } from "@/lib/wearables/server";
import { backToSettings, enabledProvider, redirectUri, STATE_COOKIE } from "@/lib/wearables/route-helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function GET(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const p = enabledProvider((await params).provider);
  if (!p) return backToSettings(request, "unavailable");
  const url = new URL(request.url);
  if (url.searchParams.get("error")) return backToSettings(request, "denied");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state") ?? "";
  const cookie = (await cookies()).get(STATE_COOKIE)?.value ?? "";
  const user = await getSessionUser();
  // State must match the cookie set at /start, for this provider AND this signed-in user.
  if (!code || !user || !cookie || !same(cookie, `${p}.${user.id}.${state}`)) return backToSettings(request, "expired");

  const admin = getAdminSupabase();
  if (!admin) return backToSettings(request, "unavailable");
  const env = providerEnv(p);
  try {
    const tokens = await exchangeCode(p, code, redirectUri(p, request), env.clientId, env.clientSecret);
    const providerUserId = await fetchProviderUserId(p, tokens.access_token);
    await saveConnection(admin, user.id, p, tokens, providerUserId);
  } catch (e) {
    // A provider account can link to one Steady account only (unique constraint).
    const dup = e instanceof Error && /23505/.test(e.message);
    return backToSettings(request, dup ? "in_use" : "failed");
  }
  const { data: conn } = await admin.from("wearable_connections").select("*").eq("user_id", user.id).eq("provider", p).single();
  if (conn) await syncConnection(admin, conn, 14); // first pull; errors are recorded on the row, not thrown
  return backToSettings(request, "connected");
}
