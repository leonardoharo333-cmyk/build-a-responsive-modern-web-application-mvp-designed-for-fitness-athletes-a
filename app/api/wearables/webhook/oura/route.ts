import { NextResponse } from "next/server";
import { getAdminSupabase } from "@/lib/supabase/server";
import { isProviderEnabled, providerEnv } from "@/lib/wearables/flags";
import { verifyOuraSignature } from "@/lib/wearables/providers";
import { syncByProviderUser } from "@/lib/wearables/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Subscription verification: Oura calls GET ?verification_token=…&challenge=… and expects {challenge}. */
export function GET(request: Request) {
  if (!isProviderEnabled("oura")) return new NextResponse(null, { status: 404 });
  const u = new URL(request.url);
  const expected = providerEnv("oura").webhookVerificationToken;
  if (!expected || u.searchParams.get("verification_token") !== expected) return new NextResponse(null, { status: 401 });
  return NextResponse.json({ challenge: u.searchParams.get("challenge") ?? "" });
}

/**
 * Event: { event_type, data_type, object_id, user_id }. We never trust the payload's data:
 * it only tells us WHO to re-sync, and we fetch fresh values from Oura with our stored token.
 * If Oura sends a signature header it must verify.
 */
export async function POST(request: Request) {
  if (!isProviderEnabled("oura")) return new NextResponse(null, { status: 404 });
  const raw = await request.text();
  const sig = request.headers.get("x-oura-signature");
  if (sig && !verifyOuraSignature(raw, request.headers.get("x-oura-timestamp"), sig, providerEnv("oura").clientSecret)) {
    return new NextResponse(null, { status: 401 });
  }
  let evt: { user_id?: string; data_type?: string };
  try {
    evt = JSON.parse(raw);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const admin = getAdminSupabase();
  if (admin && evt.user_id && ["sleep", "daily_sleep", "daily_readiness"].includes(evt.data_type ?? "")) {
    await syncByProviderUser(admin, "oura", String(evt.user_id));
  }
  return NextResponse.json({ ok: true }); // 200 for unknown users too, so we don't leak who's connected
}
