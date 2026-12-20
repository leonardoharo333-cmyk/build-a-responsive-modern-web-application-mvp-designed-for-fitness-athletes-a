import { NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/supabase/server";
import { isProviderEnabled, providerEnv } from "@/lib/wearables/flags";
import { verifyWhoopSignature } from "@/lib/wearables/providers";
import { syncByProviderUser } from "@/lib/wearables/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** WHOOP v2 webhooks: { user_id, id, type: "recovery.updated" | "sleep.updated" | ..., trace_id }, HMAC-signed. */
export async function POST(request: Request) {
  if (!isProviderEnabled("whoop")) return new NextResponse(null, { status: 404 });
  const raw = await request.text();
  const ok = verifyWhoopSignature(raw, request.headers.get("x-whoop-signature-timestamp"), request.headers.get("x-whoop-signature"), providerEnv("whoop").clientSecret);
  if (!ok) return new NextResponse(null, { status: 401 });
  let evt: { user_id?: number | string; type?: string };
  try {
    evt = JSON.parse(raw);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const admin = getAdminSupabase();
  if (admin && evt.user_id != null && /^(recovery|sleep)\.(updated|deleted)$/.test(evt.type ?? "")) {
    await syncByProviderUser(admin, "whoop", String(evt.user_id));
  }
  return NextResponse.json({ ok: true });
}
