import type { Metadata } from "next";
import { LegalPage, Section } from "@/components/layout/LegalPage";
import { PLUS_PRICE_LABEL } from "@/lib/env";

export const metadata: Metadata = { title: "Refunds & pausing · Steady" };

export default function RefundsPage() {
  return (
    <LegalPage title="Refunds, pausing and cancelling" intro={`How Plus billing (${PLUS_PRICE_LABEL}) works when your season changes.`}>
      <Section title="Free trial">
        <p>New accounts get 14 days of Plus with no card. When it ends you move to Free automatically and are never charged.</p>
      </Section>
      <Section title="Pause (1–3 months)">
        <p>From Account → Plan &amp; billing. You aren't billed while paused, your history is kept, and you use Free meanwhile. Resume early anytime; billing restarts when you resume or the pause ends.</p>
      </Section>
      <Section title="Move to Free / cancel">
        <p>Choose “Move to Free at period end”. You keep Plus until the end of the period you've paid for, then switch to Free. Changed your mind? “Keep Plus” undoes it until that date.</p>
      </Section>
      <Section title="Refunds">
        <ul>
          <li>Charged by mistake, or charged right after forgetting to cancel? Email support within 14 days of the charge and we'll refund it.</li>
          <li>Otherwise we don't refund part-used months, because you keep Plus until the period ends.</li>
          <li>Your legal rights as a consumer where you live always apply.</li>
        </ul>
      </Section>
      <Section title="Invoices and card details">
        <p>Account → “Invoices &amp; payment method” opens Stripe's secure billing portal.</p>
      </Section>
    </LegalPage>
  );
}
