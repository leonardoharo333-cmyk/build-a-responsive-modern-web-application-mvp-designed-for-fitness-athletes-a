/**
 * Morning prefill from wearable data, as deltas from YOUR OWN baseline.
 *
 * - Each source has its own baseline (28-day median of that source only). Sources are never
 *   pooled or averaged together, and vendor scores are never read.
 * - Sleep: hours are hours, so the value is prefilled as measured, with its delta shown.
 * - Resting HR: a ring's lowest overnight HR runs several bpm below a morning spot check, so
 *   mixing them would trip the engine's "RHR elevated" rule. When you have a hand-entered
 *   morning RHR baseline, the prefill is your manual baseline + today's wearable delta.
 *   Otherwise it's the measured value, labelled with how it was measured.
 * - Everything is a suggestion: editing a prefilled field marks it "wearable_overridden".
 */
import { addDays } from "../dates";
import type { CheckIn, WearableProvider } from "../types";

export interface MetricRow {
  date: string;
  provider: WearableProvider;
  sleep_hours: number | null;
  resting_hr: number | null;
  sync_status?: string;
}

export interface Prefill {
  provider: WearableProvider;
  sleepHours: number | null;
  sleepDelta: number | null;
  restingHr: number | null;
  rhrDelta: number | null;
  /** True when restingHr was mapped onto your hand-entered morning scale. */
  rhrMapped: boolean;
  baselineDays: number;
}

export const BASELINE_WINDOW = 28;
export const BASELINE_MIN_DAYS = 5;
const PRIORITY: WearableProvider[] = ["oura", "whoop", "apple_health", "manual_import"];

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function windowed<T extends { date: string }>(rows: T[], date: string): T[] {
  const from = addDays(date, -BASELINE_WINDOW);
  return rows.filter((r) => r.date >= from && r.date < date);
}

export function computePrefill(metrics: MetricRow[], checkIns: CheckIn[], date: string): Prefill | null {
  const today = metrics.filter((m) => m.date === date && m.sync_status !== "error" && (m.sleep_hours !== null || m.resting_hr !== null));
  if (!today.length) return null;
  const pick = today.sort((a, b) => PRIORITY.indexOf(a.provider) - PRIORITY.indexOf(b.provider))[0];
  const own = windowed(metrics.filter((m) => m.provider === pick.provider), date);
  const sleepBase = own.filter((m) => m.sleep_hours !== null).length >= BASELINE_MIN_DAYS ? median(own.flatMap((m) => (m.sleep_hours !== null ? [m.sleep_hours] : []))) : null;
  const hrSeries = own.flatMap((m) => (m.resting_hr !== null ? [m.resting_hr] : []));
  const hrBase = hrSeries.length >= BASELINE_MIN_DAYS ? median(hrSeries) : null;

  const manualHr = windowed(checkIns, date).flatMap((c) => (c.restingHr !== null && (c.restingHrSource ?? "manual") === "manual" ? [c.restingHr] : []));
  const manualBase = manualHr.length >= BASELINE_MIN_DAYS ? median(manualHr) : null;

  const sleepHours = pick.sleep_hours !== null ? Math.min(11, Math.max(3, Math.round(pick.sleep_hours * 4) / 4)) : null;
  const rhrDelta = pick.resting_hr !== null && hrBase !== null ? Math.round(pick.resting_hr - hrBase) : null;
  const rhrMapped = manualBase !== null && rhrDelta !== null;
  const restingHr = pick.resting_hr === null ? null : rhrMapped ? Math.round(manualBase! + rhrDelta!) : pick.resting_hr;

  return {
    provider: pick.provider,
    sleepHours,
    sleepDelta: pick.sleep_hours !== null && sleepBase !== null ? Math.round((pick.sleep_hours - sleepBase) * 10) / 10 : null,
    restingHr,
    rhrDelta,
    rhrMapped,
    baselineDays: own.length,
  };
}

/** Apply a prefill to a draft check-in, without touching anything the user already typed. */
export function applyPrefill(ci: CheckIn, p: Prefill, touched: { sleep: boolean; hr: boolean }): CheckIn {
  const next = { ...ci };
  let used = false;
  if (p.sleepHours !== null && !touched.sleep) (next.sleepHours = p.sleepHours), (next.sleepSource = "wearable"), (used = true);
  if (p.restingHr !== null && !touched.hr) (next.restingHr = p.restingHr), (next.restingHrSource = "wearable"), (used = true);
  if (used) next.wearableProvider = p.provider;
  return next;
}

/** Editing a prefilled value keeps the user's number and records that they overrode it. */
export function overrideSource(src: CheckIn["sleepSource"]): CheckIn["sleepSource"] {
  return src === "wearable" ? "wearable_overridden" : src;
}

export const PROVIDER_LABEL: Record<WearableProvider, string> = {
  oura: "Oura",
  whoop: "WHOOP",
  apple_health: "Apple Health",
  manual_import: "your import",
};
