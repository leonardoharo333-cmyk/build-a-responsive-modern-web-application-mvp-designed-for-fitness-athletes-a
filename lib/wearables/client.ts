"use client";

import { useCallback, useEffect, useState } from "react";
import { getBrowserSupabase } from "@/lib/supabase/client";
import { useStore } from "@/lib/storage";
import { addDays, todayISO } from "@/lib/dates";
import type { WearableConnectionStatusRow } from "@/lib/supabase/database.types";
import type { MetricRow } from "./baseline";
import type { ImportedDay } from "./import";

/** Device-only imported days (demo mode, or signed out). Never leaves this browser. */
const LOCAL_KEY = "steady.wearables.local.v1";

export function readLocalMetrics(): MetricRow[] {
  try {
    return JSON.parse(window.localStorage.getItem(LOCAL_KEY) ?? "[]") as MetricRow[];
  } catch {
    return [];
  }
}

function writeLocalMetrics(rows: MetricRow[]) {
  window.localStorage.setItem(LOCAL_KEY, JSON.stringify(rows.slice(-400)));
}

export function clearLocalMetrics() {
  window.localStorage.removeItem(LOCAL_KEY);
}

/** Save imported days: to your account when signed in (RLS: manual_import rows only), else this device. */
export async function saveImported(rows: ImportedDay[], signedIn: boolean): Promise<{ where: "account" | "device"; count: number }> {
  const sb = getBrowserSupabase();
  if (signedIn && sb) {
    const { error } = await sb
      .from("wearable_daily_metrics")
      .upsert(rows.map((r) => ({ ...r, provider: "manual_import" as const, hr_measure: r.resting_hr !== null ? ("morning_spot" as const) : null, sleep_score: null, source_attribution: "Imported file" })), {
        onConflict: "user_id,date,provider",
      });
    if (error) throw new Error("Couldn't save the import to your account. Nothing was changed.");
    return { where: "account", count: rows.length };
  }
  const byDate = new Map(readLocalMetrics().map((r) => [r.date, r]));
  for (const r of rows) byDate.set(r.date, { date: r.date, provider: "manual_import", sleep_hours: r.sleep_hours, resting_hr: r.resting_hr });
  writeLocalMetrics([...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)));
  return { where: "device", count: rows.length };
}

/** Recent wearable/import days for prefill: your account's rows plus anything imported on this device. */
export function useWearableMetrics(days = 35) {
  const { auth } = useStore();
  const [rows, setRows] = useState<MetricRow[] | null>(null);
  const load = useCallback(async () => {
    const local = readLocalMetrics();
    const sb = getBrowserSupabase();
    if (auth === "signed-in" && sb) {
      const { data } = await sb
        .from("wearable_daily_metrics")
        .select("date, provider, sleep_hours, resting_hr, sync_status")
        .gte("date", addDays(todayISO(), -days))
        .order("date");
      setRows([...(data ?? []).map((r) => ({ ...r, sleep_hours: r.sleep_hours === null ? null : Number(r.sleep_hours) })), ...local]);
    } else if (auth !== "loading") setRows(local);
  }, [auth, days]);
  useEffect(() => void load(), [load]);
  return { rows, reload: load };
}

/** Connected-provider status (no tokens: those columns aren't granted to app users). */
export function useConnections() {
  const { auth } = useStore();
  const [rows, setRows] = useState<WearableConnectionStatusRow[]>([]);
  const [enabled, setEnabled] = useState<{ oura: boolean; whoop: boolean }>({ oura: false, whoop: false });
  const load = useCallback(async () => {
    const r = await fetch("/api/wearables/status").then((x) => (x.ok ? x.json() : null)).catch(() => null);
    if (r) setEnabled(r);
    const sb = getBrowserSupabase();
    if (auth !== "signed-in" || !sb) return setRows([]);
    const { data } = await sb.from("wearable_connections").select("id, user_id, provider, status, scopes, connected_at, last_synced_at, last_error");
    setRows(data ?? []);
  }, [auth]);
  useEffect(() => void load(), [load]);
  return { rows, enabled, reload: load };
}
