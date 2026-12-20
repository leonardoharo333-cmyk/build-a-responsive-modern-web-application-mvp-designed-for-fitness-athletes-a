import { NextResponse } from "next/server";
import { COACH_FOR_SALE, siteOrigin } from "@/lib/env";
import { jsonError, requireUserProfile } from "@/lib/api/auth";
import { getStripe, priceIds } from "@/lib/stripe/server";
import { ENTITLED_STATUSES } from "@/lib/entitlement";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST { tier?: "plus" | "coach" } → { url } for Stripe Checkout. */
export async function POST(request: Request) {
  const stripe = getStripe();
  if (!stripe) return jsonError(503, "Billing isn't configured on this deployment.");
  const ctx = await requireUserProfile(request);
  if ("error" in ctx) return ctx.error;
  const { user, profile, admin } = ctx;

  const body = (await request.json().catch(() => ({}))) as { tier?: string };
  const tier = body.tier === "coach" ? "coach" : "plus";
  if (tier === "coach" && !COACH_FOR_SALE) return jsonError(400, "The coach plan isn't available yet.");
  const price = priceIds()[tier];
  if (!price) return jsonError(400, tier === "coach" ? "The coach plan isn't available yet." : "No price configured.");

  // One subscription per account: paused or active subscribers manage it in billing instead.
  if (profile.stripe_subscription_id && profile.subscription_status && ENTITLED_STATUSES.includes(profile.subscription_status)) {
    return jsonError(409, "You already have a plan. Manage it from Account → Plan & billing.");
  }

  let customer = profile.stripe_customer_id;
  if (!customer) {
    const c = await stripe.customers.create({ email: user.email ?? undefined, metadata: { user_id: user.id } });
    customer = c.id;
    const { error } = await admin.from("profiles").update({ stripe_customer_id: customer }).eq("id", user.id);
    if (error) return jsonError(500, "Couldn't link your billing account. Please try again.");
  }

  // Subscribing during the app trial shouldn't cut it short: billing starts when it ends.
  // (Stripe Checkout needs trial_end at least 48 h ahead; closer than that, billing starts now.)
  const trialEnd = Math.floor(new Date(profile.trial_ends_at).getTime() / 1000);
  const keepTrial = trialEnd - Math.floor(Date.now() / 1000) > 48 * 3600;

  const origin = siteOrigin(request);
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    // Required: tax/VAT jurisdiction and card-fraud checks need a billing address.
    billing_address_collection: "required",
    customer,
    client_reference_id: user.id,
    line_items: [{ price, quantity: 1 }],
    subscription_data: { metadata: { user_id: user.id, tier }, ...(keepTrial ? { trial_end: trialEnd } : {}) },
    allow_promotion_codes: true,
    success_url: `${origin}/settings?checkout=success`,
    cancel_url: `${origin}/pricing?checkout=cancelled`,
  });
  return NextResponse.json({ url: session.url });
}
