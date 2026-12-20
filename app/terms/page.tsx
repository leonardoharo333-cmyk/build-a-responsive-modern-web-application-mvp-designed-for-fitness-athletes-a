import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, Section } from "@/components/layout/LegalPage";

export const metadata: Metadata = { title: "Terms · Steady" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of service" intro="The short version: Steady is an awareness tool, not medical care. Use your judgement and talk to a professional when something feels wrong.">
      <Section title="Not medical advice">
        <p>
          Steady gives training-load and recovery awareness using simple published rules (see{" "}
          <Link href="/method" className="underline">How it works</Link>). It does not diagnose overtraining syndrome, RED-S, injury, illness or any medical or
          mental-health condition. If you have symptoms, pain or concerns, contact a qualified professional. In an emergency, call your local emergency number.
        </p>
      </Section>
      <Section title="Your account">
        <ul>
          <li>You need a working email address to sign in. Keep access to it secure.</li>
          <li>You can use Steady without an account; your data then stays in your browser.</li>
        </ul>
      </Section>
      <Section title="Plans and billing">
        <ul>
          <li>The safety features (daily check-in, readiness status, all flags, Rest-Day Permission, streak pausing, How it works, Support) are free.</li>
          <li>Plus is a monthly subscription that renews automatically until you cancel, pause or move to Free. New accounts get a 14-day trial without a card.</li>
          <li>Pausing, cancelling and refunds are summarised on <Link href="/refunds" className="underline">Refunds &amp; pausing</Link>.</li>
          <li>We'll give at least 30 days' notice by email before changing the price of an existing subscription.</li>
        </ul>
      </Section>
      <Section title="Fair use">
        <p>Don't misuse the service (for example, attacking it or using someone else's account). We may suspend accounts that do.</p>
      </Section>
      <Section title="Liability">
        <p>Steady is provided as is. To the extent the law allows, we aren't liable for training decisions made using it. Nothing here limits rights you have under consumer law.</p>
      </Section>
    </LegalPage>
  );
}
