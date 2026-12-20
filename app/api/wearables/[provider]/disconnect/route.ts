import { NextResponse } from "next/server";
import { jsonError, sameOrigin } from "@/lib/api/auth";
import { getAdminSupabase, getSessionUser } from "@/lib/supabase/server";
import { asProvider } from "@/lib/wearables/route-helpers";
import { revokeAtProvider } from "@/lib/wearables/providers";
import { accessTokenFor } from "@/lib/wearables/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST { deleteData?: boolean } → revoke at the vendor (best effort), delete the stored tokens,
 * and optionally the synced days. Works even if the provider has since been switched off.
 */
export async function POST(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  if (!sameOrigin(request)) return jsonError(403, "Cross-origin request refused.");
  const p = asProvider((await params).provider);
  if (!p) return jsonError(404, "Not available.");
  const user = await getSessionUser();
  if (!user) return jsonError(401, "Please sign in first.");
  const admin = getAdminSupabase();
  if (!admin) return jsonError(503, "Accounts aren't configured on this deployment.");
  const body = (await request.json().catch(() => ({}))) as { deleteData?: boolean };

  const { data: conn } = await admin.from("wearable_connections").select("*").eq("user_id", user.id).eq("provider", p).maybeSingle();
  let revoked = false;
  if (conn) {
    try {
      revoked = await revokeAtProvider(p, await accessTokenFor(admin, conn));
    } catch {
      revoked = false;
    }
    const { error } = await admin.from("wearable_connections").delete().eq("id", conn.id);
    if (error) return jsonError(500, "Couldn't disconnect. Please try again.");
  }
  if (body.deleteData) await admin.from("wearable_daily_metrics").delete().eq("user_id", user.id).eq("provider", p);
  return NextResponse.json({ ok: true, revokedAtProvider: revoked });
}
