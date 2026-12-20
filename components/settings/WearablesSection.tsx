"use client";

import { useEffect, useRef, useState } from "react";
import { FileUp, Link2, RefreshCw, Unplug, Watch } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { useStore } from "@/lib/storage";
import { todayISO } from "@/lib/dates";
import { parseImport } from "@/lib/wearables/import";
import { clearLocalMetrics, readLocalMetrics, saveImported, useConnections } from "@/lib/wearables/client";
import { isNativeIOS } from "@/lib/wearables/healthkitBridge";

const btn = "inline-flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-sm font-medium hover:bg-surface-2 disabled:opacity-60";

const RESULT_COPY: Record<string, string> = {
  connected: "Connected. Your recent nights have been pulled in.",
  denied: "You cancelled the connection. Nothing was saved.",
  expired: "That connection attempt expired or didn't match your session. Please try again.",
  failed: "The provider didn't complete the connection. Please try again later.",
  in_use: "That device account is already linked to another Steady account.",
  unavailable: "That integration isn't switched on for this deployment.",
};

/** Wearables: optional Oura/WHOOP links (when switched on), CSV/JSON import, and the Apple Health note. */
export function WearablesSection() {
  const { auth } = useStore();
  const signedIn = auth === "signed-in";
  const { rows, enabled, reload } = useConnections();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [localCount, setLocalCount] = useState(0);
  const [native, setNative] = useState(false);
  useEffect(() => {
    const r = new URLSearchParams(window.location.search).get("wearable");
    if (r) setMsg(RESULT_COPY[r] ?? null);
    setLocalCount(readLocalMetrics().length);
    setNative(isNativeIOS());
  }, []);
  const file = useRef<HTMLInputElement>(null);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 1_000_000) return setMsg("That file is over 1 MB. Export a shorter date range.");
    setBusy(true);
    const parsed = parseImport(await f.text(), todayISO());
    if (!parsed.rows.length) {
      setMsg(parsed.errors[0] ?? "No usable rows found.");
    } else {
      try {
        const r = await saveImported(parsed.rows, signedIn);
        setLocalCount(readLocalMetrics().length);
        const skipped = parsed.errors.length ? ` ${parsed.errors.length} row${parsed.errors.length === 1 ? " was" : "s were"} skipped: ${parsed.errors[0]}` : "";
        setMsg(`Imported ${r.count} day${r.count === 1 ? "" : "s"} ${r.where === "account" ? "to your account" : "on this device"}.${skipped}`);
      } catch (e) {
        setMsg(e instanceof Error ? e.message : "Import failed.");
      }
    }
    setBusy(false);
    if (file.current) file.current.value = "";
  };

  const post = async (url: string, body?: object) => {
    setBusy(true);
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    await reload();
    return { ok: r.ok, j };
  };

  const providers = (["oura", "whoop"] as const).filter((p) => enabled[p]);

  return (
    <Card>
      <div id="wearables" data-testid="wearables-section">
        <CardHeader
          title="Wearables & imports"
          subtitle="Optional. Prefills sleep and resting HR in your check-in as changes from your own baseline. You can always edit them."
          icon={<Watch className="h-5 w-5" />}
        />
        {msg && (
          <p role="status" className="mb-3 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm">
            {msg}
          </p>
        )}

        {providers.length > 0 && (
          <ul className="mb-4 space-y-2">
            {providers.map((p) => {
              const c = rows.find((r) => r.provider === p);
              const name = p === "oura" ? "Oura" : "WHOOP";
              return (
                <li key={p} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2.5">
                  <div className="text-sm">
                    <p className="font-medium">{name}</p>
                    <p className="text-xs text-faint">
                      {!c
                        ? "Not connected"
                        : c.last_error
                          ? c.last_error
                          : c.last_synced_at
                            ? `Last synced ${new Date(c.last_synced_at).toLocaleString()}`
                            : "Connected, waiting for first sync"}
                    </p>
                  </div>
                  {!signedIn ? (
                    <span className="text-xs text-faint">Sign in to connect</span>
                  ) : !c || c.status === "needs_reauth" ? (
                    <a href={`/api/wearables/${p}/start`} className={btn}>
                      <Link2 className="h-4 w-4" aria-hidden />
                      {c ? "Reconnect" : "Connect"}
                    </a>
                  ) : (
                    <div className="flex gap-2">
                      <button
                        className={btn}
                        disabled={busy}
                        onClick={async () => {
                          const r = await post(`/api/wearables/${p}/sync`);
                          setMsg(r.ok ? (r.j.throttled ? "Synced less than a minute ago." : `Synced ${r.j.days} day(s).`) : (r.j.error ?? "Sync failed."));
                        }}
                      >
                        <RefreshCw className="h-4 w-4" aria-hidden />
                        Sync now
                      </button>
                      <button
                        className={btn}
                        disabled={busy}
                        onClick={async () => {
                          const del = window.confirm(`Also delete the ${name} days already synced to Steady? Cancel keeps them.`);
                          const r = await post(`/api/wearables/${p}/disconnect`, { deleteData: del });
                          setMsg(r.ok ? `${name} disconnected${del ? " and its synced days deleted" : ""}.${r.j.revokedAtProvider ? "" : ` You may also want to remove Steady in your ${name} app settings.`}` : (r.j.error ?? "Couldn't disconnect."));
                        }}
                      >
                        <Unplug className="h-4 w-4" aria-hidden />
                        Disconnect
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <div className="space-y-2 text-sm">
          <p className="font-medium">Import a CSV or JSON file</p>
          <p className="text-muted">
            Columns: <code className="text-xs">date, sleep_hours, resting_hr, hrv</code> (one row per day, YYYY-MM-DD). Works with exports from Garmin, Polar,
            Apple Health shortcuts or a spreadsheet. Vendor &quot;scores&quot; are ignored. {signedIn ? "Saved to your account." : "Saved on this device only."}
          </p>
          <div className="flex flex-wrap gap-2">
            <label className={`${btn} cursor-pointer`}>
              <FileUp className="h-4 w-4" aria-hidden />
              Choose file
              <input ref={file} type="file" accept=".csv,.json,text/csv,application/json" className="sr-only" disabled={busy} onChange={(e) => void onFile(e.target.files?.[0])} data-testid="wearable-import" />
            </label>
            {localCount > 0 && (
              <button
                className={btn}
                onClick={() => {
                  clearLocalMetrics();
                  setLocalCount(0);
                  setMsg("Removed imported days from this device.");
                }}
              >
                Remove {localCount} imported day{localCount === 1 ? "" : "s"} on this device
              </button>
            )}
          </div>
        </div>

        <p className="mt-4 text-xs text-faint">
          Apple Watch: browsers can&apos;t read Apple Health, so a direct sync needs the iOS app (in development).{" "}
          {native ? "" : "Until then, export from the Health app or a Shortcut and import the file here."}
          {providers.length === 0 && " Oura and WHOOP connections aren't switched on for this deployment yet."}
        </p>
      </div>
    </Card>
  );
}
