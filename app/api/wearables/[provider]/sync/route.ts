import { NextResponse } from "next/server";
import { jsonError, sameOrigin } from "@/lib/api/auth";
import { getAdminSupabase, getSessionUser } from "@/lib/supabase/server";
import { enabledProvider } from "@/lib/wearables/route-helpers";
import { syncConnection } from "@/lib/wearables/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST → "Sync now" from Settings. Throttled to once a minute per connection. */
export async function POST(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  if (!sameOrigin(request)) return jsonError(403, "Cross-origin request refused.");
  const p = enabledProvider((await params).provider);
  if (!p) return jsonError(404, "Not available.");
  const user = await getSessionUser();
  if (!user) return jsonError(401, "Please sign in first.");
  const admin = getAdminSupabase();
  if (!admin) return jsonError(503, "Accounts aren't configured on this deployment.");
  const { data: conn } = await admin.from("wearable_connections").select("*").eq("user_id", user.id).eq("provider", p).maybeSingle();
  if (!conn) return jsonError(404, "Not connected.");
  if (conn.last_synced_at && Date.now() - Date.parse(conn.last_synced_at) < 60_000) return NextResponse.json({ ok: true, days: 0, throttled: true });
  const r = await syncConnection(admin, conn, 14);
  return r.ok ? NextResponse.json(r) : jsonError(502, r.error ?? "Sync failed.");
}
