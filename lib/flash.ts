"use client";

/**
 * One-shot messages carried across a client-side navigation (e.g. "saved on this device"
 * after a check-in), plus the dashboard's history-window preference.
 */
let flash: string | null = null;

export function setFlash(message: string | null) {
  flash = message;
}

export function takeFlash(): string | null {
  const m = flash;
  flash = null;
  return m;
}

const HISTORY_KEY = "steady.history.v1";

export function readHistoryPref(): number {
  try {
    const n = Number(window.localStorage.getItem(HISTORY_KEY));
    return Number.isFinite(n) && n > 0 ? n : 28;
  } catch {
    return 28;
  }
}

export function writeHistoryPref(days: number) {
  try {
    window.localStorage.setItem(HISTORY_KEY, String(days));
  } catch {
    /* private mode */
  }
}
