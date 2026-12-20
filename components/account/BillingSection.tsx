"use client";

import Link from "next/link";
import { useState } from "react";
import { CreditCard, PauseCircle, PlayCircle, ShieldCheck } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { changeSubscription, openPortal, startCheckout } from "./billingClient";
import { useAccount } from "@/lib/storage";
import { PLUS_PRICE_LABEL } from "@/lib/env";

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : "";

const btn = "inline-flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-sm font-medium hover:bg-surface-2 disabled:opacity-60";
const primary = "inline-flex items-center gap-1.5 rounded-xl bg-accent px-3 py-2 text-sm font-semibold text-on-accent hover:opacity-90 disabled:opacity-60";

/** Plan & billing, including the Pause / Downgrade states. */
export function BillingSection() {
  const acct = useAccount();
  const e = acct.entitlement;
  const p = acct.profile;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [months, setMonths] = useState(1);
  const [confirmDowngrade, setConfirmDowngrade] = useState(false);

  if (!p) return null;
  const hasSub = Boolean(p.stripe_subscription_id) && p.subscription_status !== "canceled" && p.subscription_status !== "incomplete_expired";

  const run = async (fn: () => Promise<{ url?: string; error?: string }>, done?: string) => {
    setBusy(true);
    setMsg(null);
    const r = await fn();
    if (r.url) return window.location.assign(r.url);
    setBusy(false);
    if (r.error) return setMsg(r.error);
    await acct.refresh();
    if (done) setMsg(done);
  };

  const planName = e.tier === "coach" ? "Coach" : "Plus";
  let headline: string;
  let detail: string;
  if (e.paused) {
    headline = `${planName} is paused`;
    detail = `No charges while paused${e.pauseResumesAt ? `; billing resumes ${fmt(e.pauseResumesAt)}` : ""}. ${e.reason === "trial" ? "Your app trial still runs until it ends" : "You're on Free meanwhile"}, and your synced history is kept.`;
  } else if (e.reason === "subscription" && e.status === "past_due") {
    headline = `${planName}: payment needs attention`;
    detail = "The last payment didn't go through. You keep every feature while Stripe retries; updating your card fixes it.";
  } else if (e.reason === "subscription" && e.cancelAtPeriodEnd) {
    headline = `${planName} until ${fmt(e.currentPeriodEnd)}`;
    detail = "After that you move to Free. Nothing else is charged, and your history stays readable.";
  } else if (e.reason === "subscription") {
    headline = e.status === "trialing" ? `${planName} (trial)` : planName;
    detail = e.currentPeriodEnd ? `${e.status === "trialing" ? "First payment" : "Renews"} ${fmt(e.currentPeriodEnd)}.` : "Active.";
  } else if (e.reason === "trial") {
    headline = `Plus trial: ${e.trialDaysLeft} day${e.trialDaysLeft === 1 ? "" : "s"} left`;
    detail = "When it ends you move to Free automatically. No card on file, so nothing is charged.";
  } else {
    headline = "Free";
    detail = `Sync, 28–90 day trends, full summaries, reminders and the deload planner are part of Plus (${PLUS_PRICE_LABEL}).`;
  }

  return (
    <Card>
      <div id="billing" className="scroll-mt-20" />
      <CardHeader title="Plan & billing" icon={<CreditCard className="h-5 w-5" />} />
      <p className="font-display text-xl" data-testid="plan-headline">
        {headline}
      </p>
      <p className="mt-1 text-sm text-muted">{detail}</p>

      <div className="mt-4 flex flex-wrap gap-2">
        {!hasSub && (
          <button className={primary} disabled={busy} onClick={() => run(() => startCheckout("plus"))}>
            {e.reason === "trial" ? `Keep Plus after the trial · ${PLUS_PRICE_LABEL}` : `Choose Plus · ${PLUS_PRICE_LABEL}`}
          </button>
        )}
        {!hasSub && (
          <Link href="/pricing" className={btn}>
            Compare plans
          </Link>
        )}
        {e.paused && (
          <button className={primary} disabled={busy} onClick={() => run(() => changeSubscription("resume"), "Welcome back. Sync is on again.")}>
            <PlayCircle className="h-4 w-4" aria-hidden />
            Resume now
          </button>
        )}
        {hasSub && e.cancelAtPeriodEnd && (
          <button className={primary} disabled={busy} onClick={() => run(() => changeSubscription("keep"), `You'll stay on ${planName}.`)}>
            Keep {planName}
          </button>
        )}
        {p.stripe_customer_id && (
          <button className={btn} disabled={busy} onClick={() => run(openPortal)}>
            {e.status === "past_due" ? "Update payment method" : "Invoices & payment method"}
          </button>
        )}
      </div>

      {hasSub && e.reason === "subscription" && !e.cancelAtPeriodEnd && (
        <div className="mt-6 grid gap-4 border-t border-line pt-4 md:grid-cols-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold">
              <PauseCircle className="h-4 w-4" aria-hidden />
              Pause for the off-season
            </h3>
            <p className="mt-1 text-sm text-muted">No charges while paused. You use Free meanwhile; nothing is deleted.</p>
            <div className="mt-2 flex items-center gap-2">
              <label htmlFor="pause-months" className="sr-only">
                Pause length
              </label>
              <select id="pause-months" value={months} onChange={(ev) => setMonths(Number(ev.target.value))} className="rounded-xl border border-line bg-surface-2 px-2 py-2 text-sm">
                <option value={1}>1 month</option>
                <option value={2}>2 months</option>
                <option value={3}>3 months</option>
              </select>
              <button className={btn} disabled={busy} onClick={() => run(() => changeSubscription("pause", months), "Paused. Enjoy the off-season.")}>
                Pause
              </button>
            </div>
          </div>
          <div>
            <h3 className="text-sm font-semibold">Move to Free</h3>
            <p className="mt-1 text-sm text-muted">
              Keep {planName} until {fmt(e.currentPeriodEnd) || "the end of this period"}, then switch to Free. No refunds needed, no
              data lost.
            </p>
            {confirmDowngrade ? (
              <div className="mt-2 rounded-xl border border-line bg-surface-2 p-3 text-sm">
                <p className="font-medium">On Free you keep:</p>
                <p className="text-muted">check-ins, readiness, all flags, Rest-Day Permission, Support, 7-day trends, and read access to your synced history.</p>
                <p className="mt-2 font-medium">These stop:</p>
                <p className="text-muted">sync for new check-ins, 28–90 day views, CSV export, reminders and the deload planner.</p>
                <div className="mt-3 flex gap-2">
                  <button className={btn} disabled={busy} onClick={() => run(() => changeSubscription("downgrade"), `Done. You keep ${planName} until the period ends.`).then(() => setConfirmDowngrade(false))}>
                    Confirm: move to Free
                  </button>
                  <button className="text-sm text-muted underline" onClick={() => setConfirmDowngrade(false)}>
                    Never mind
                  </button>
                </div>
              </div>
            ) : (
              <button className={`${btn} mt-2`} onClick={() => setConfirmDowngrade(true)}>
                Move to Free at period end
              </button>
            )}
          </div>
        </div>
      )}

      {msg && (
        <p role="status" className="mt-4 text-sm text-fg">
          {msg}
        </p>
      )}
      <p className="mt-5 flex items-start gap-2 rounded-xl bg-surface-2 px-3 py-2 text-xs text-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        Whatever your plan, today&apos;s check-in, readiness status, all five flags, Rest-Day Permission, How it works and Support
        stay free.
      </p>
    </Card>
  );
}
