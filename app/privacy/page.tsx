import type { Metadata } from "next";
import { LegalPage, Section } from "@/components/layout/LegalPage";

export const metadata: Metadata = { title: "Privacy · Steady" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" intro="Plain-English summary of what Steady stores, why, and how to get it back or delete it.">
      <Section title="What we store">
        <ul>
          <li>Without an account: your check-ins and settings stay in this browser (localStorage). We never receive them.</li>
          <li>With an account: your email address, your check-ins (training minutes and effort, sleep, resting heart rate, mood, soreness, fueling, illness symptoms), your preferences and reminder schedule.</li>
          <li>If you subscribe: Stripe customer and subscription IDs and status. Card details go to Stripe and never touch our servers.</li>
          <li>If you connect a wearable (where offered) or import a file: daily sleep duration, resting heart rate and HRV, plus encrypted access tokens for the connected service. We don&apos;t read vendor scores. Disconnecting deletes the tokens; you choose whether to keep the synced days.</li>
          <li>If you join peer rooms (where offered): a handle you choose, the rooms you joined, what you post, and reports or blocks you make. Other members see only your handle and messages.</li>
        </ul>
        <p>Check-ins include health-related information. We use it only to show you your own readiness, trends and summaries.</p>
      </Section>
      <Section title="What we don't do">
        <ul>
          <li>No selling or renting your data, no advertising, no ad trackers.</li>
          <li>No sharing your check-ins with coaches, clinicians, other members or anyone else unless you send them a summary yourself. Peer-room matching uses your recent check-ins on our side but never shows them to anyone.</li>
        </ul>
      </Section>
      <Section title="Service providers">
        <p>Supabase (database and sign-in), Stripe (payments), Resend (emails), Vercel (hosting), and Oura or WHOOP only if you connect them. They process data on our behalf to run the service.</p>
      </Section>
      <Section title="Cookies">
        <p>One sign-in session cookie when you have an account, plus browser storage for your settings. No analytics or marketing cookies.</p>
      </Section>
      <Section title="Your choices">
        <ul>
          <li>Export everything as JSON, delete your check-in history, or delete your account from Account → Your data. Account deletion cancels any subscription and removes your profile and synced check-ins.</li>
          <li>Turn reminder emails off anytime in Account → Reminders, or from the link in any reminder.</li>
        </ul>
      </Section>
      <Section title="Retention">
        <p>Synced data is kept while your account exists, on every plan, including Free. Billing records are kept by Stripe as the law requires.</p>
      </Section>
    </LegalPage>
  );
}
