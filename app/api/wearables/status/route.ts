import { NextResponse } from "next/server";
import { isProviderEnabled } from "@/lib/wearables/flags";

export const dynamic = "force-dynamic";

/** Which OAuth providers this deployment has switched on. No user data. */
export function GET() {
  return NextResponse.json({ oura: isProviderEnabled("oura"), whoop: isProviderEnabled("whoop") });
}
