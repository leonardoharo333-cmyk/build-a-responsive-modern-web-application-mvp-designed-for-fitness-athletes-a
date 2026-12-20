import "server-only";
import { PLUS_PRICE_LABEL } from "@/lib/env";
import { getStripe, priceIds } from "./server";
import { formatStripePrice } from "./format";

let cache: { label: string; at: number } | null = null;
const TTL_MS = 10 * 60 * 1000;

/**
 * The Plus price to show on /pricing. When Stripe is configured, the real Stripe price wins,
 * so the page can never advertise a different amount than checkout charges. Otherwise:
 * NEXT_PUBLIC_PRICE_LABEL, else $9.99/mo.
 */
export async function plusPriceLabel(): Promise<{ label: string; source: "stripe" | "env-or-default" }> {
  const stripe = getStripe();
  const id = priceIds().plus;
  if (!stripe || !id) return { label: PLUS_PRICE_LABEL, source: "env-or-default" };
  if (cache && Date.now() - cache.at < TTL_MS) return { label: cache.label, source: "stripe" };
  try {
    const price = await Promise.race([
      stripe.prices.retrieve(id),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 2500)),
    ]);
    if (price.unit_amount == null) return { label: PLUS_PRICE_LABEL, source: "env-or-default" };
    const label = formatStripePrice(price.unit_amount, price.currency, price.recurring?.interval ?? null);
    if (label !== PLUS_PRICE_LABEL) {
      console.warn(`[pricing] Stripe price ${id} is ${label} but the configured label is ${PLUS_PRICE_LABEL}. Showing the Stripe price.`);
    }
    cache = { label, at: Date.now() };
    return { label, source: "stripe" };
  } catch {
    return { label: PLUS_PRICE_LABEL, source: "env-or-default" };
  }
}
