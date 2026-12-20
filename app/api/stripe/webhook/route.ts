import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { serverEnv } from "@/lib/env";
import { getAdminSupabase } from "@/lib/supabase/server";
import { getStripe, priceIds } from "@/lib/stripe/server";
import { handleStripeEvent } from "@/lib/stripe/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Stripe → Supabase billing sync. Verifies the Stripe-Signature header on the raw body. */
export async function POST(request: Request) {
  const stripe = getStripe();
  const secret = serverEnv().stripeWebhookSecret;
  const admin = getAdminSupabase();
  if (!stripe || !secret || !admin) return NextResponse.json({ error: "Billing not configured" }, { status: 503 });

  const signature = request.headers.get("stripe-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature" }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await request.text(), signature, secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const update = async (column: "id" | "stripe_customer_id", value: string, patch: object) => {
    const { error } = await admin.from("profiles").update(patch).eq(column, value);
    if (error) throw new Error(`profiles update failed: ${error.message}`);
  };

  try {
    const result = await handleStripeEvent(event, {
      retrieveSubscription: (id) => stripe.subscriptions.retrieve(id),
      updateByUserId: (id, patch) => update("id", id, patch),
      updateByCustomerId: (id, patch) => update("stripe_customer_id", id, patch),
      coachPriceId: priceIds().coach,
    });
    if (result) console.info(`[stripe] ${event.id} ${result}`);
    return NextResponse.json({ received: true });
  } catch (e) {
    console.error(`[stripe] ${event.id} ${event.type} failed`, e);
    // 500 makes Stripe retry with backoff.
    return NextResponse.json({ error: "Handler failed" }, { status: 500 });
  }
}
