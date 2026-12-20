/**
 * Free vs. paid, in one place.
 *
 * FREE SAFETY CORE (never gated, never blurred, works signed-out):
 *   daily check-in, today's status + training swap, all 5 flags, Rest-Day Permission,
 *   streak hiding on Yellow/Red, /method, Support drawer.
 *   The readiness engine ALWAYS runs on every check-in stored for the user (up to
 *   28 days for ACWR), whatever the tier. Tiers only change what is synced, how much
 *   history is *shown*, and convenience features.
 *
 * PAID / TRIAL (continuity, depth, creator workflows): cloud sync across devices,
 * 28–90 day history views, full exports, reminder schedules, deload content planner.
 *
 * Must stay consistent with public.has_active_access() in supabase/migrations.
 */
import type { PlanTier, ProfileRow, SubscriptionStatus } from "./supabase/database.types";

export const ENTITLED_STATUSES: readonly SubscriptionStatus[] = ["active", "trialing", "past_due"];

/** History shown on the free tier (and in demo mode). */
export const FREE_HISTORY_DAYS = 7;
/** History views on paid / trial. */
export const PAID_HISTORY_OPTIONS = [7, 28, 90] as const;
export type HistoryDays = (typeof PAID_HISTORY_OPTIONS)[number];

export type Feature =
  | "cloudSync"
  | "extendedHistory"
  | "fullExport"
  | "reminderSchedules"
  | "contentPlanner"
  | "roster";

export interface Entitlement {
  /** Paid or trial features available (cloud sync etc.). */
  active: boolean;
  reason: "subscription" | "trial" | "paused" | "none";
  tier: PlanTier | null;
  /** Whole days left in the app trial (0 when ended). */
  trialDaysLeft: number;
  status: SubscriptionStatus | null;
  paused: boolean;
  pauseResumesAt: string | null;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
  features: Record<Feature, boolean>;
}

const NO_FEATURES: Record<Feature, boolean> = {
  cloudSync: false,
  extendedHistory: false,
  fullExport: false,
  reminderSchedules: false,
  contentPlanner: false,
  roster: false,
};

export type EntitlementProfile = Pick<
  ProfileRow,
  "subscription_status" | "trial_ends_at" | "plan_tier" | "billing_paused" | "pause_resumes_at" | "cancel_at_period_end" | "current_period_end"
>;

export function computeEntitlement(profile: EntitlementProfile | null, now: Date = new Date()): Entitlement {
  if (!profile) {
    return {
      active: false,
      reason: "none",
      tier: null,
      trialDaysLeft: 0,
      status: null,
      paused: false,
      pauseResumesAt: null,
      cancelAtPeriodEnd: false,
      currentPeriodEnd: null,
      features: { ...NO_FEATURES },
    };
  }
  const status = profile.subscription_status;
  const msLeft = new Date(profile.trial_ends_at).getTime() - now.getTime();
  const trialDaysLeft = msLeft > 0 ? Math.ceil(msLeft / 86_400_000) : 0;
  const paidActive = Boolean(status && ENTITLED_STATUSES.includes(status)) && !profile.billing_paused;
  const trialActive = msLeft > 0;
  const active = paidActive || trialActive;
  // The app trial is "full-feature" for a solo athlete; the coach roster needs the coach tier.
  const tier: PlanTier | null = paidActive ? (profile.plan_tier ?? "plus") : null;

  return {
    active,
    reason: paidActive ? "subscription" : trialActive ? "trial" : profile.billing_paused ? "paused" : "none",
    tier,
    trialDaysLeft,
    status,
    paused: profile.billing_paused,
    pauseResumesAt: profile.pause_resumes_at,
    cancelAtPeriodEnd: profile.cancel_at_period_end,
    currentPeriodEnd: profile.current_period_end,
    features: active
      ? {
          cloudSync: true,
          extendedHistory: true,
          fullExport: true,
          reminderSchedules: true,
          contentPlanner: true,
          roster: tier === "coach",
        }
      : { ...NO_FEATURES },
  };
}

/** Demo / signed-out visitors: the free safety core only. */
export const DEMO_ENTITLEMENT = computeEntitlement(null);

export function historyDaysFor(ent: Entitlement, requested: number): number {
  if (!ent.features.extendedHistory) return FREE_HISTORY_DAYS;
  return (PAID_HISTORY_OPTIONS as readonly number[]).includes(requested) ? requested : 28;
}
