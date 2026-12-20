import type { Metadata } from "next";
import Link from "next/link";
import { Check, HeartPulse, Users } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { COACH_FOR_SALE, isStripeConfigured } from "@/lib/env";
import { plusPriceLabel } from "@/lib/stripe/price";
import { PlanButton } from "./PlanButton";

export const metadata: Metadata = {
  title: "Pricing · Steady",
  description: "The safety features are free. Plus keeps your training history, trends and reminders in one place across devices.",
};

// Reads server env at request time (Stripe keys can change without a rebuild).
export const dynamic = "force-dynamic";

const FREE = [
  "Daily check-in, as often as you like",
  "Today's readiness status and the suggested training swap",
  "All five flags, each explained in plain English",
  "Rest-Day Permission, and streaks that pause on Yellow and Red days",
  "How it works, plus the Support & Resources drawer",
  "Your last 7 days of trends, and a 7-day summary you can print",
];

const PLUS = [
  "Sync between your phone and laptop; your history lives in your account",
  "28- and 90-day load (ACWR) and recovery trends",
  "Coach / clinician summary over 28 or 90 days, with CSV export",
  "Reminders on your schedule: chosen days, quiet hours, and they follow you across time zones",
  "A 3-day deload content planner for creators on easier days",
  "Pause for the off-season (1–3 months) or move to Free whenever you like",
];

const FAQ: { q: string; a: string }[] = [
  {
    q: "What happens when the 14-day trial ends?",
    a: "You move to Free automatically. No card is taken up front and nothing is charged. Your synced history stays readable, today's check-in still works, and every flag still runs on all the data you've logged.",
  },
  {
    q: "Is anything about my safety behind the paywall?",
    a: "No. Readiness status, the training swap, all flags, Rest-Day Permission, streak-pausing and the support resources are free for good. Plus pays for convenience and continuity: sync, longer views, exports, reminders and planning.",
  },
  {
    q: "Can I pause during the off-season?",
    a: "Yes. Pause for 1 to 3 months from Account. You won't be billed while paused, your history is kept, and you use Free in the meantime. Resume early anytime.",
  },
  {
    q: "If I stop paying, do I lose my data?",
    a: "No. Synced history stays readable on Free, and you can export or delete it from Account at any time. New check-ins on Free are kept on the device you use.",
  },
  {
    q: "Can I get a refund?",
    a: "Cancel or move to Free anytime and you keep Plus until the end of the period you've paid for. If you were charged by mistake, contact support. The full summary is on the Refunds & pausing page.",
  },
  {
    q: "Is this medical advice?",
    a: "No. Steady gives training-load and recovery awareness. It doesn't diagnose anything. If something feels wrong, the Support drawer lists who to talk to.",
  },
];

export default async function PricingPage() {
  const billing = isStripeConfigured();
  const coachAvailable = COACH_FOR_SALE && billing && Boolean(process.env.STRIPE_COACH_PRICE_ID);
  const { label: price } = await plusPriceLabel();

  return (
    <div className="space-y-10">
      <header className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-faint">Pricing</p>
        <h1 className="mt-2 font-display text-3xl tracking-tight sm:text-4xl">The safety features are free. Plus keeps the thread.</h1>
        <p className="mt-3 text-muted">
          Knowing when to back off shouldn&apos;t depend on a subscription. Plus is for athletes and creators who want their
          history in one place, longer trends to plan a block, a summary ready for their coach, and reminders that fit their week.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="flex flex-col">
          <h2 className="font-display text-xl font-semibold">Free</h2>
          <p className="mt-1 text-sm text-muted">The safety core. Free for good.</p>
          <p className="mt-4 font-display text-3xl">$0</p>
          <List items={FREE} />
          <Link href="/check-in" className="mt-6 rounded-xl border border-line px-4 py-2.5 text-center text-sm font-semibold hover:bg-surface-2">
            Start a check-in
          </Link>
        </Card>

        <Card className="flex flex-col ring-1 ring-accent">
          <h2 className="font-display text-xl font-semibold">Plus</h2>
          <p className="mt-1 text-sm text-muted">Continuity for a training block and beyond.</p>
          <p className="mt-4 font-display text-3xl" data-testid="plus-price">
            {price}
          </p>
          <p className="text-xs text-faint">Billed monthly after the trial. Pause or move to Free anytime. Everything in Free, plus:</p>
          <List items={PLUS} />
          <div className="mt-6">
            <PlanButton tier="plus" billing={billing} />
          </div>
          <p className="mt-2 text-center text-xs text-faint">New accounts get 14 days of Plus. No card needed to try it.</p>
        </Card>

        <Card className="flex flex-col">
          <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
            <Users className="h-5 w-5" aria-hidden />
            Coach
          </h2>
          <p className="mt-1 text-sm text-muted">For coaches and physios working with a group.</p>
          <p className="mt-4 font-display text-xl text-muted">{coachAvailable ? "Priced at checkout" : "In development"}</p>
          <List
            items={[
              "Everything in Plus for your own account",
              "Roster view of athletes who choose to share with you (in development)",
              "Athletes stay in control: sharing is opt-in and can be revoked",
            ]}
          />
          <div className="mt-6">
            {coachAvailable ? (
              <PlanButton tier="coach" billing={billing} />
            ) : (
              <p className="rounded-xl border border-dashed border-line px-4 py-2.5 text-center text-sm text-muted">Not available yet</p>
            )}
          </div>
        </Card>
      </div>

      <section className="mx-auto max-w-3xl">
        <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
          <HeartPulse className="h-5 w-5" aria-hidden />
          Questions
        </h2>
        <dl className="mt-4 divide-y divide-line rounded-card border border-line bg-surface">
          {FAQ.map((f) => (
            <div key={f.q} className="p-(--card-pad)">
              <dt className="font-medium">{f.q}</dt>
              <dd className="mt-1 text-sm text-muted">{f.a}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-faint">
          See <Link href="/refunds" className="underline">Refunds &amp; pausing</Link>, <Link href="/terms" className="underline">Terms</Link> and{" "}
          <Link href="/privacy" className="underline">Privacy</Link>.
        </p>
      </section>
    </div>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="mt-4 flex-1 space-y-2 text-sm">
      {items.map((t) => (
        <li key={t} className="flex gap-2">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-sage" aria-hidden />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}
