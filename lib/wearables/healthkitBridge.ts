"use client";

/**
 * Apple Watch / Apple Health: a bridge for a FUTURE native iOS shell. Not wired to anything yet.
 *
 * Safari and installed PWAs cannot read HealthKit; there is no web API for it. The only way
 * to get Apple Watch sleep and resting HR is a native app. The plan (docs/HEALTHKIT.md):
 * wrap this site in Capacitor, add a small HealthKit plugin, and have it call
 * `window.SteadyHealthBridge.dailyMetrics(start, end)`. The web app then writes rows with
 * provider "apple_health", which RLS allows from the signed-in user only.
 *
 * Until that ships: export from the Health app (or a Shortcut) to CSV and use the import.
 */
import type { ImportedDay } from "./import";

export interface HealthBridge {
  /** Resolves with one row per day; rejects if the user denies HealthKit permission. */
  dailyMetrics(start: string, end: string): Promise<ImportedDay[]>;
  /** Shows the HealthKit permission sheet (sleep analysis, resting heart rate, HRV SDNN). */
  requestAuthorization(): Promise<boolean>;
}

declare global {
  interface Window {
    Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
    SteadyHealthBridge?: HealthBridge;
  }
}

export function isNativeIOS(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.Capacitor?.isNativePlatform?.() && window.Capacitor.getPlatform?.() === "ios");
}

export function healthBridge(): HealthBridge | null {
  return isNativeIOS() && window.SteadyHealthBridge ? window.SteadyHealthBridge : null;
}
