/**
 * Maps Stripe events to `profiles` billing columns. Pure (dependencies injected) so it
 * is unit-tested without network access; see tests/stripe-webhook.test.ts.
 */
import type Stripe from "stripe";
import type { PlanTier, ProfileRow, SubscriptionStatus } from "@/lib/supabase/database.types";

export type BillingPatch = Pick<
  ProfileRow,
  | "subscription_status"
  | "stripe_subscription_id"
  | "current_period_end"
  | "cancel_at_period_end"
  | "billing_paused"
  | "pause_resumes_at"
  | "plan_tier"
> & { stripe_customer_id?: string };

export interface StripeSyncDeps {
  retrieveSubscription(id: string): Promise<Stripe.Subscription>;
  updateByUserId(userId: string, patch: Partial<BillingPatch>): Promise<void>;
  updateByCustomerId(customerId: string, patch: Partial<BillingPatch>): Promise<void>;
  coachPriceId: string;
}

const KNOWN: SubscriptionStatus[] = ["trialing", "active", "past_due", "canceled", "unpaid", "incomplete", "incomplete_expired", "paused"];
const iso = (sec: number | null | undefined) => (sec ? new Date(sec * 1000).toISOString() : null);
const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? null));

export function subscriptionToPatch(sub: Stripe.Subscription, coachPriceId: string): BillingPatch {
  const item = sub.items?.data?.[0];
  const priceId = item?.price?.id ?? "";
  const status = (KNOWN as string[]).includes(sub.status) ? (sub.status as SubscriptionStatus) : null;
  const ended = sub.status === "canceled" || sub.status === "incomplete_expired";
  const tier: PlanTier | null = ended ? null : coachPriceId && priceId === coachPriceId ? "coach" : "plus";
  return {
    subscription_status: status,
    stripe_subscription_id: sub.id,
    // Newer Stripe API versions put the billing period on subscription items.
    current_period_end: iso(item?.current_period_end),
    cancel_at_period_end: Boolean(sub.cancel_at_period_end || sub.cancel_at),
    billing_paused: !ended && Boolean(sub.pause_collection),
    pause_resumes_at: ended ? null : iso(sub.pause_collection?.resumes_at),
    plan_tier: tier,
  };
}

/** Returns a short description of what was done (for logs), or null if the event is ignored. */
export async function handleStripeEvent(event: Stripe.Event, deps: StripeSyncDeps): Promise<string | null> {
  switch (event.type) {
    case "checkout.session.completed": {
      const s = event.data.object;
      if (s.mode !== "subscription") return null;
      const userId = s.client_reference_id ?? s.metadata?.user_id ?? null;
      const customerId = idOf(s.customer);
      const subId = idOf(s.subscription);
      if (!userId || !customerId || !subId) return "checkout: missing user/customer/subscription, ignored";
      const sub = await deps.retrieveSubscription(subId);
      await deps.updateByUserId(userId, { ...subscriptionToPatch(sub, deps.coachPriceId), stripe_customer_id: customerId });
      return `checkout: linked ${customerId} to user ${userId}`;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed": {
      const evSub = event.data.object;
      // Re-fetch so out-of-order webhook deliveries can't write a stale status.
      const sub = event.type === "customer.subscription.deleted" ? evSub : await deps.retrieveSubscription(evSub.id);
      const patch = subscriptionToPatch(sub, deps.coachPriceId);
      const customerId = idOf(sub.customer);
      if (customerId) await deps.updateByCustomerId(customerId, patch);
      const userId = sub.metadata?.user_id;
      if (userId) await deps.updateByUserId(userId, customerId ? { ...patch, stripe_customer_id: customerId } : patch);
      return `${event.type}: ${sub.id} → ${patch.subscription_status}${patch.billing_paused ? " (paused)" : ""}`;
    }
    default:
      return null;
  }
}
