import "server-only";
import Stripe from "stripe";
import { serverEnv } from "@/lib/env";

let stripe: Stripe | null = null;

/** Server-side Stripe client, or null when STRIPE_SECRET_KEY isn't set. */
export function getStripe(): Stripe | null {
  const key = serverEnv().stripeSecretKey;
  if (!key) return null;
  stripe ??= new Stripe(key, { appInfo: { name: "Steady" } });
  return stripe;
}

/** Price IDs per tier. The coach tier is optional (placeholder until roster features ship). */
export function priceIds() {
  return {
    plus: process.env.STRIPE_PRICE_ID ?? "",
    coach: process.env.STRIPE_COACH_PRICE_ID ?? "",
  };
}
