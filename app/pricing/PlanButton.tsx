"use client";

import Link from "next/link";
import { useState } from "react";
import { startCheckout } from "@/components/account/billingClient";
import { useStore } from "@/lib/storage";

export function PlanButton({ tier, billing }: { tier: "plus" | "coach"; billing: boolean }) {
  const { auth, entitlement } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cls = "block w-full rounded-xl bg-accent px-4 py-2.5 text-center text-sm font-semibold text-on-accent hover:opacity-90 disabled:opacity-60";

  if (!billing) {
    return <p className="rounded-xl border border-dashed border-line px-4 py-2.5 text-center text-sm text-muted">Billing isn&apos;t set up on this deployment</p>;
  }
  if (auth !== "signed-in") {
    return (
      <Link href="/login?next=/pricing" className={cls}>
        Start the free trial
      </Link>
    );
  }
  if (entitlement.reason === "subscription" || entitlement.reason === "paused") {
    return (
      <Link href="/settings#billing" className={cls}>
        {entitlement.tier === tier || entitlement.reason === "paused" ? "Manage your plan" : "Change plan in Account"}
      </Link>
    );
  }
  return (
    <>
      <button
        className={cls}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const r = await startCheckout(tier);
          if (r.url) window.location.assign(r.url);
          else {
            setError(r.error ?? "Couldn't start checkout.");
            setBusy(false);
          }
        }}
      >
        {busy ? "Opening checkout…" : entitlement.reason === "trial" ? `Keep ${tier === "coach" ? "Coach" : "Plus"} after the trial` : `Choose ${tier === "coach" ? "Coach" : "Plus"}`}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-center text-xs text-fg">
          {error}
        </p>
      )}
    </>
  );
}
