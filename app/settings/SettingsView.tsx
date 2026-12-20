"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LogOut, UserRound } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { BillingSection } from "@/components/account/BillingSection";
import { RemindersSection } from "@/components/account/RemindersSection";
import { DataSection } from "@/components/account/DataSection";
import { DemoControls } from "@/components/dashboard/DemoControls";
import { WearablesSection } from "@/components/settings/WearablesSection";
import { useAccount } from "@/lib/storage";

export function SettingsView() {
  const acct = useAccount();
  const [checkout, setCheckout] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("checkout");
    if (q === "success") {
      setCheckout("Thanks. Your plan is being confirmed; this can take a few seconds.");
      // The webhook may land just after the redirect: refresh a couple of times.
      const t1 = setTimeout(() => void acct.refresh(), 2500);
      const t2 = setTimeout(() => void acct.refresh(), 8000);
      return () => (clearTimeout(t1), clearTimeout(t2));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (acct.auth === "loading" || (acct.auth === "signed-in" && !acct.profile && !acct.loadError)) {
    return <div className="mx-auto h-96 max-w-3xl animate-pulse rounded-card bg-surface" aria-busy="true" aria-label="Loading" />;
  }

  if (acct.auth === "unconfigured") {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="font-display text-3xl tracking-tight">Account</h1>
        <Card>
          <p className="text-sm text-muted">
            Accounts aren&apos;t switched on for this deployment, so Steady runs in demo mode: everything is saved in this browser.
            Change your vibe from the header.
          </p>
          <div className="mt-4">
            <DemoControls hasData={Boolean(acct.checkIns?.length)} />
          </div>
        </Card>
        <WearablesSection />
      </div>
    );
  }

  if (acct.auth === "signed-out") {
    return (
      <Card className="mx-auto max-w-md text-center">
        <h1 className="font-display text-2xl tracking-tight">Sign in to manage your account</h1>
        <p className="mt-2 text-sm text-muted">You don&apos;t need an account to check in. It&apos;s for syncing, reminders and billing.</p>
        <Link href="/login?next=/settings" className="mt-4 inline-block rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent">
          Sign in
        </Link>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="font-display text-3xl tracking-tight">Account</h1>
      {checkout && (
        <p role="status" className="rounded-xl border border-line bg-surface px-3 py-2 text-sm">
          {checkout}
        </p>
      )}
      {acct.loadError && (
        <p role="status" className="rounded-xl border border-amber/40 bg-amber-soft px-3 py-2 text-sm">
          {acct.loadError}
        </p>
      )}
      <Card>
        <CardHeader
          title="Signed in"
          icon={<UserRound className="h-5 w-5" />}
          action={
            <button
              onClick={async () => {
                await acct.signOut();
                window.location.assign("/");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line px-3 py-1.5 text-sm"
            >
              <LogOut className="h-4 w-4" aria-hidden />
              Sign out
            </button>
          }
        />
        <p className="text-sm">{acct.email}</p>
      </Card>
      <BillingSection />
      <RemindersSection />
      <WearablesSection />
      <DataSection />
    </div>
  );
}
