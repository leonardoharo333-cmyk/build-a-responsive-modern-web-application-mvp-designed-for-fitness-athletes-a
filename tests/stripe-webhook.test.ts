import { describe, it } from "node:test";
import assert from "node:assert/strict";
import Stripe from "stripe";
import { handleStripeEvent, subscriptionToPatch, type StripeSyncDeps } from "../lib/stripe/sync";

const stripe = new Stripe("sk_test_dummy_offline");
const SECRET = "whsec_test_secret";

function sub(over: Partial<Stripe.Subscription> = {}): Stripe.Subscription {
  return {
    id: "sub_1",
    object: "subscription",
    status: "active",
    customer: "cus_1",
    cancel_at_period_end: false,
    cancel_at: null,
    pause_collection: null,
    metadata: { user_id: "user-1" },
    items: { object: "list", data: [{ price: { id: "price_plus" }, current_period_end: 1798761600 }] },
    ...over,
  } as unknown as Stripe.Subscription;
}

function fakeDeps(current: Stripe.Subscription) {
  const calls: { by: string; id: string; patch: Record<string, unknown> }[] = [];
  const deps: StripeSyncDeps = {
    retrieveSubscription: async () => current,
    updateByUserId: async (id, patch) => void calls.push({ by: "user", id, patch }),
    updateByCustomerId: async (id, patch) => void calls.push({ by: "customer", id, patch }),
    coachPriceId: "price_coach",
  };
  return { deps, calls };
}

describe("stripe webhook", () => {
  it("rejects a payload whose signature doesn't verify, accepts a correct one", () => {
    const payload = JSON.stringify({ id: "evt_1", object: "event", type: "customer.subscription.updated", data: { object: sub() } });
    const good = stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET });
    assert.equal(stripe.webhooks.constructEvent(payload, good, SECRET).id, "evt_1");
    const forged = stripe.webhooks.generateTestHeaderString({ payload, secret: "whsec_attacker" });
    assert.throws(() => stripe.webhooks.constructEvent(payload, forged, SECRET));
    assert.throws(() => stripe.webhooks.constructEvent(payload.replace("evt_1", "evt_2"), good, SECRET), "tampered body");
  });

  it("maps subscription state to profile columns", () => {
    assert.deepEqual(subscriptionToPatch(sub(), "price_coach"), {
      subscription_status: "active",
      stripe_subscription_id: "sub_1",
      current_period_end: "2027-01-01T00:00:00.000Z",
      cancel_at_period_end: false,
      billing_paused: false,
      pause_resumes_at: null,
      plan_tier: "plus",
    });
    const coach = subscriptionToPatch(sub({ items: { data: [{ price: { id: "price_coach" } }] } as never }), "price_coach");
    assert.equal(coach.plan_tier, "coach");
  });

  it("off-season pause and scheduled downgrade are reflected", () => {
    const p = subscriptionToPatch(sub({ pause_collection: { behavior: "void", resumes_at: 1798761600 } as never, cancel_at_period_end: true }), "");
    assert.deepEqual([p.billing_paused, p.pause_resumes_at, p.cancel_at_period_end], [true, "2027-01-01T00:00:00.000Z", true]);
    assert.equal(subscriptionToPatch(sub({ cancel_at: 1798761600 } as never), "").cancel_at_period_end, true);
  });

  it("canceled subscription clears tier and pause", () => {
    const p = subscriptionToPatch(sub({ status: "canceled", pause_collection: { behavior: "void" } as never }), "");
    assert.deepEqual([p.subscription_status, p.plan_tier, p.billing_paused], ["canceled", null, false]);
  });

  it("checkout.session.completed links the customer to the user and syncs status", async () => {
    const { deps, calls } = fakeDeps(sub({ status: "active" }));
    const event = { type: "checkout.session.completed", data: { object: { mode: "subscription", client_reference_id: "user-1", customer: "cus_1", subscription: "sub_1", metadata: {} } } } as unknown as Stripe.Event;
    await handleStripeEvent(event, deps);
    assert.equal(calls.length, 1);
    assert.deepEqual([calls[0].by, calls[0].id, calls[0].patch.stripe_customer_id, calls[0].patch.subscription_status], ["user", "user-1", "cus_1", "active"]);
  });

  it("subscription.updated re-fetches so a stale event can't overwrite newer state", async () => {
    // Event says past_due, but Stripe's current state is active.
    const { deps, calls } = fakeDeps(sub({ status: "active" }));
    const event = { type: "customer.subscription.updated", data: { object: sub({ status: "past_due" }) } } as unknown as Stripe.Event;
    await handleStripeEvent(event, deps);
    assert.ok(calls.every((c) => c.patch.subscription_status === "active"));
    assert.deepEqual(calls.map((c) => c.by), ["customer", "user"]);
  });

  it("ignores unrelated events and non-subscription checkouts", async () => {
    const { deps, calls } = fakeDeps(sub());
    assert.equal(await handleStripeEvent({ type: "invoice.created", data: { object: {} } } as unknown as Stripe.Event, deps), null);
    assert.equal(await handleStripeEvent({ type: "checkout.session.completed", data: { object: { mode: "payment" } } } as unknown as Stripe.Event, deps), null);
    assert.equal(calls.length, 0);
  });
});
