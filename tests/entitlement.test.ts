import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeEntitlement, FREE_HISTORY_DAYS, historyDaysFor, type EntitlementProfile } from "../lib/entitlement";

const now = new Date("2026-12-20T12:00:00Z");
const base: EntitlementProfile = {
  subscription_status: null,
  trial_ends_at: "2026-12-01T00:00:00Z",
  plan_tier: null,
  billing_paused: false,
  pause_resumes_at: null,
  cancel_at_period_end: false,
  current_period_end: null,
};

describe("entitlement", () => {
  it("no profile (demo) → free safety core only", () => {
    const e = computeEntitlement(null, now);
    assert.equal(e.active, false);
    assert.equal(Object.values(e.features).some(Boolean), false);
    assert.equal(historyDaysFor(e, 90), FREE_HISTORY_DAYS);
  });

  it("app trial gives full solo features and counts down", () => {
    const e = computeEntitlement({ ...base, trial_ends_at: "2026-12-30T12:00:00Z" }, now);
    assert.equal(e.reason, "trial");
    assert.equal(e.trialDaysLeft, 10);
    assert.equal(e.features.cloudSync && e.features.extendedHistory && e.features.reminderSchedules, true);
    assert.equal(e.features.roster, false, "roster needs the coach tier");
  });

  it("expired trial, no plan → free", () => {
    const e = computeEntitlement(base, now);
    assert.deepEqual([e.active, e.reason, e.trialDaysLeft], [false, "none", 0]);
  });

  for (const status of ["active", "trialing", "past_due"] as const) {
    it(`${status} subscription is entitled`, () => {
      assert.equal(computeEntitlement({ ...base, subscription_status: status }, now).active, true);
    });
  }

  for (const status of ["canceled", "unpaid", "incomplete", "incomplete_expired", "paused"] as const) {
    it(`${status} subscription is not entitled`, () => {
      assert.equal(computeEntitlement({ ...base, subscription_status: status }, now).active, false);
    });
  }

  it("paused billing falls back to free, keeping pause info for the UI", () => {
    const e = computeEntitlement({ ...base, subscription_status: "active", billing_paused: true, pause_resumes_at: "2027-02-01T00:00:00Z" }, now);
    assert.deepEqual([e.active, e.reason, e.paused, e.pauseResumesAt], [false, "paused", true, "2027-02-01T00:00:00Z"]);
  });

  it("coach tier unlocks roster; plus does not", () => {
    assert.equal(computeEntitlement({ ...base, subscription_status: "active", plan_tier: "coach" }, now).features.roster, true);
    assert.equal(computeEntitlement({ ...base, subscription_status: "active", plan_tier: "plus" }, now).features.roster, false);
  });

  it("history window: paid can choose 7/28/90, invalid falls back to 28", () => {
    const e = computeEntitlement({ ...base, subscription_status: "active" }, now);
    assert.deepEqual([historyDaysFor(e, 7), historyDaysFor(e, 90), historyDaysFor(e, 365)], [7, 90, 28]);
  });
});
