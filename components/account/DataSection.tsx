"use client";

import { useState } from "react";
import { Database, Download, RefreshCw, Trash2 } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { rowToCheckIn } from "@/lib/checkInMapping";
import { useAccount, useCheckIns } from "@/lib/storage";
import type { CheckIn } from "@/lib/types";
import { readLocalMetrics } from "@/lib/wearables/client";

const btn = "inline-flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-sm font-medium hover:bg-surface-2 disabled:opacity-60";

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Your data, on every plan: export everything, sync, import, delete. */
export function DataSection() {
  const acct = useAccount();
  const { clear } = useCheckIns();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmAccount, setConfirmAccount] = useState("");

  const act = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setMsg(null);
    try {
      const m = await fn();
      if (m) setMsg(m);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Something went wrong.");
    }
    setBusy(false);
  };

  const exportAll = () =>
    act(async () => {
      // Data portability is free: fetch ALL synced rows (not just the loaded window) + device copies.
      const sb = getBrowserSupabase();
      let all: CheckIn[] = acct.checkIns ?? [];
      let wearableDays: unknown[] = readLocalMetrics();
      if (sb && acct.userId) {
        const { data, error } = await sb.from("check_ins").select("*").order("date");
        if (error) throw new Error("Couldn't fetch synced history for export.");
        const m = new Map(data.map(rowToCheckIn).map((c) => [c.date, c]));
        all.forEach((c) => m.set(c.date, c));
        all = [...m.values()].sort((a, b) => a.date.localeCompare(b.date));
        const w = await sb.from("wearable_daily_metrics").select("*").order("date");
        if (!w.error) wearableDays = [...(w.data ?? []), ...wearableDays];
      }
      download(`steady-export-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ exportedAt: new Date().toISOString(), checkIns: all, wearableDays }, null, 2), "application/json");
      return `Exported ${all.length} check-in${all.length === 1 ? "" : "s"}.`;
    });

  return (
    <Card>
      <CardHeader title="Your data" subtitle="Yours on every plan: export or delete it whenever you like." icon={<Database className="h-5 w-5" />} />
      <div className="space-y-4 text-sm">
        {acct.pendingSync > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-muted">
              {acct.pendingSync} check-in{acct.pendingSync === 1 ? " is" : "s are"} saved on this device only.
              {acct.mode !== "cloud" && " They'll sync if you start or resume Plus."}
            </p>
            {acct.mode === "cloud" && (
              <button className={btn} disabled={busy} onClick={() => act(async () => `Synced ${await acct.syncDeviceQueue()}.`)}>
                <RefreshCw className="h-4 w-4" aria-hidden />
                Sync now
              </button>
            )}
          </div>
        )}
        {acct.guestImportable > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-muted">{acct.guestImportable} check-in(s) from before you signed in are in this browser.</p>
            <button className={btn} disabled={busy} onClick={() => act(async () => void (await acct.importGuest()))}>
              Add to my account
            </button>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button className={btn} disabled={busy} onClick={exportAll}>
            <Download className="h-4 w-4" aria-hidden />
            Export all (JSON)
          </button>
          <button
            className={btn}
            disabled={busy}
            onClick={() =>
              window.confirm("Delete every check-in synced to your account and saved on this device? This can't be undone.") &&
              act(async () => {
                await clear();
                return "Check-in history deleted.";
              })
            }
          >
            <Trash2 className="h-4 w-4" aria-hidden />
            Delete check-in history
          </button>
        </div>

        <details className="rounded-xl border border-line p-3">
          <summary className="cursor-pointer font-medium">Delete my account</summary>
          <p className="mt-2 text-muted">
            Cancels any subscription (no further charges), then permanently deletes your account, profile and synced check-ins.
            Type <span className="font-mono text-fg">delete</span> to confirm.
          </p>
          <div className="mt-2 flex gap-2">
            <input
              aria-label="Type delete to confirm"
              value={confirmAccount}
              onChange={(e) => setConfirmAccount(e.target.value)}
              className="rounded-xl border border-line bg-surface-2 px-3 py-2"
            />
            <button
              className={btn}
              disabled={busy || confirmAccount !== "delete"}
              onClick={() =>
                act(async () => {
                  const res = await fetch("/api/account/delete", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ confirm: "delete" }),
                  });
                  const j = (await res.json().catch(() => ({}))) as { error?: string };
                  if (!res.ok) throw new Error(j.error ?? "Couldn't delete the account.");
                  await acct.signOut();
                  window.location.assign("/");
                })
              }
            >
              Delete account
            </button>
          </div>
        </details>
      </div>
      {acct.notice && (
        <p role="status" className="mt-3 text-sm">
          {acct.notice}
        </p>
      )}
      {msg && (
        <p role="status" className="mt-3 text-sm">
          {msg}
        </p>
      )}
    </Card>
  );
}
