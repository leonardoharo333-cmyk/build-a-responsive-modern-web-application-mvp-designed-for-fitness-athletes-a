import { NextResponse } from "next/server";
import { jsonError, requireUserProfile } from "@/lib/api/auth";
import { getStripe } from "@/lib/stripe/server";
import { ENTITLED_STATUSES } from "@/lib/entitlement";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST { confirm: "delete" } → deletes the account. Cancels any live subscription first
 * (so nobody is billed for a deleted account), then deletes the auth user; profiles,
 * check-ins and push subscriptions go with it via ON DELETE CASCADE.
 */
export async function POST(request: Request) {
  const ctx = await requireUserProfile(request);
  if ("error" in ctx) return ctx.error;
  const { user, profile, admin } = ctx;
  const body = (await request.json().catch(() => ({}))) as { confirm?: string };
  if (body.confirm !== "delete") return jsonError(400, "Missing confirmation.");

  if (profile.stripe_subscription_id && profile.subscription_status && (ENTITLED_STATUSES.includes(profile.subscription_status) || profile.subscription_status === "paused")) {
    const stripe = getStripe();
    if (!stripe) return jsonError(503, "Billing is unavailable, so we can't safely cancel your plan right now. Please try again later.");
    try {
      await stripe.subscriptions.cancel(profile.stripe_subscription_id);
    } catch {
      return jsonError(502, "We couldn't cancel your subscription, so nothing was deleted. Please try again.");
    }
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return jsonError(500, "Couldn't delete the account. Please try again.");
  return NextResponse.json({ ok: true });
}
