"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Cloud, CloudOff, HardDrive, Info, RefreshCw } from "lucide-react";
import { FREE_HISTORY_DAYS, PAID_HISTORY_OPTIONS } from "@/lib/entitlement";
import { takeFlash } from "@/lib/flash";
import { useAccount } from "@/lib/storage";
import type { DashboardModel } from "@/lib/useDashboard";

/** Sync / trial status, one-shot save notes, and the trend window selector. */
export function PlanBar({ model, showWindow = true }: { model: DashboardModel; showWindow?: boolean }) {
  const acct = useAccount();
  const [flash, setFlashState] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  useEffect(() => setFlashState(takeFlash()), []);

  const extended = model.entitlement.features.extendedHistory;
  const status = statusLine(acct);

  return (
    <div className="space-y-2">
      {flash && (
        <p role="status" className="flex items-start gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-muted">
          <HardDrive className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {flash}
        </p>
      )}
      {acct.auth === "signed-in" && acct.guestImportable > 0 && (
        <p className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-muted">
          <HardDrive className="h-4 w-4 shrink-0" aria-hidden />
          {acct.guestImportable} check-in{acct.guestImportable === 1 ? " was" : "s were"} saved in this browser before you signed in.
          <button onClick={() => void acct.importGuest()} className="font-medium text-fg underline underline-offset-2">
            Add to my account
          </button>
        </p>
      )}
      {acct.notice && (
        <p role="status" className="flex items-start justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm text-muted" data-testid="import-notice">
          <span>{acct.notice}</span>
          <button onClick={acct.dismissNotice} className="text-xs underline">
            Dismiss
          </button>
        </p>
      )}
      {acct.loadError && (
        <p role="status" className="flex items-start gap-2 rounded-xl border border-amber/40 bg-amber-soft px-3 py-2 text-sm text-fg">
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-amber" aria-hidden />
          {acct.loadError}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
        <p className="flex min-w-0 items-center gap-2 text-muted" data-testid="plan-status">
          {status.icon}
          <span>{status.text}</span>
          {status.link && (
            <Link href={status.link.href} className="font-medium text-fg underline underline-offset-2">
              {status.link.label}
            </Link>
          )}
          {acct.mode === "cloud" && acct.pendingSync > 0 && (
            <button
              disabled={syncing}
              onClick={async () => {
                setSyncing(true);
                await acct.syncDeviceQueue();
                setSyncing(false);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-0.5 text-xs text-fg"
            >
              <RefreshCw className={`h-3 w-3 ${syncing ? "animate-spin" : ""}`} aria-hidden />
              Sync {acct.pendingSync} now
            </button>
          )}
        </p>
        {showWindow && <div className="flex items-center gap-2">
          <span className="text-xs text-faint" id="trend-window-label">
            Trends
          </span>
          <div role="radiogroup" aria-labelledby="trend-window-label" className="flex rounded-lg border border-line bg-surface-2 p-0.5">
            {PAID_HISTORY_OPTIONS.map((d) => {
              const allowed = extended || d === FREE_HISTORY_DAYS;
              const active = model.historyDays === d;
              return (
                <button
                  key={d}
                  role="radio"
                  aria-checked={active}
                  aria-disabled={!allowed}
                  title={allowed ? undefined : "Longer trends come with Plus or the free trial"}
                  onClick={() => allowed && model.setHistoryDays(d)}
                  className={`rounded-md px-2.5 py-1 text-xs tabular-nums ${
                    active ? "bg-surface font-semibold text-fg shadow-sm" : allowed ? "text-muted hover:text-fg" : "cursor-default text-faint"
                  }`}
                >
                  {d}d
                </button>
              );
            })}
          </div>
        </div>}
      </div>
      {showWindow && !extended && (
        <p className="flex items-start gap-2 text-xs text-faint" data-testid="history-note">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>
            Showing your last {FREE_HISTORY_DAYS} days. Today&apos;s status and every flag still use all the history you&apos;ve
            logged. 28- and 90-day trends are part of{" "}
            <Link href="/pricing" className="underline underline-offset-2 hover:text-muted">
              Plus
            </Link>
            .
          </span>
        </p>
      )}
    </div>
  );
}

function statusLine(a: ReturnType<typeof useAccount>): { icon: React.ReactNode; text: string; link?: { href: string; label: string } } {
  const icon = (n: "drive" | "cloud" | "off") =>
    n === "cloud" ? <Cloud className="h-4 w-4 shrink-0" aria-hidden /> : n === "off" ? <CloudOff className="h-4 w-4 shrink-0" aria-hidden /> : <HardDrive className="h-4 w-4 shrink-0" aria-hidden />;
  const e = a.entitlement;
  if (a.auth === "unconfigured") return { icon: icon("drive"), text: "Demo mode: your check-ins stay in this browser." };
  if (a.auth === "signed-out" || a.auth === "loading") return { icon: icon("drive"), text: "Saved in this browser.", link: { href: "/login", label: "Sign in to sync" } };
  if (a.mode === "cloud") {
    if (e.reason === "trial") return { icon: icon("cloud"), text: `Free trial, ${e.trialDaysLeft} day${e.trialDaysLeft === 1 ? "" : "s"} left. Syncing across devices.`, link: { href: "/pricing", label: "Plans" } };
    return { icon: icon("cloud"), text: e.status === "past_due" ? "Synced. There's a billing issue to sort out." : "Synced across your devices.", link: e.status === "past_due" ? { href: "/settings#billing", label: "Fix billing" } : undefined };
  }
  if (e.reason === "paused") return { icon: icon("off"), text: "Plan paused. Your history is safe; new check-ins stay on this device until you resume.", link: { href: "/settings#billing", label: "Billing" } };
  return { icon: icon("off"), text: "Free plan. New check-ins save on this device; your synced history stays readable.", link: { href: "/pricing", label: "See Plus" } };
}
