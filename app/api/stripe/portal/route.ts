import { NextResponse } from "next/server";
import { siteOrigin } from "@/lib/env";
import { jsonError, requireUserProfile } from "@/lib/api/auth";
import { getStripe } from "@/lib/stripe/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST → { url } for the Stripe Customer Portal (payment method, invoices, plan changes). */
export async function POST(request: Request) {
  const stripe = getStripe();
  if (!stripe) return jsonError(503, "Billing isn't configured on this deployment.");
  const ctx = await requireUserProfile(request);
  if ("error" in ctx) return ctx.error;
  if (!ctx.profile.stripe_customer_id) return jsonError(400, "No billing account yet.");
  const session = await stripe.billingPortal.sessions.create({
    customer: ctx.profile.stripe_customer_id,
    return_url: `${siteOrigin(request)}/settings`,
  });
  return NextResponse.json({ url: session.url });
}
