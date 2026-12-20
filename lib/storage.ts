"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { CheckIn, Settings } from "./types";
import { DEFAULT_PERSONA, isPersonaId } from "./personas";

const CHECKINS_KEY = "steady.checkins.v1";
const SETTINGS_KEY = "steady.settings.v1";
const EVENT = "steady-storage";

const UI_KEY = "steady.ui.v1";

export const DEFAULT_SETTINGS: Settings = { restDayPermission: false, vibe: DEFAULT_PERSONA, softenOnAlert: true };

/** Fills in fields added after a user first saved settings (older v1 objects had only restDayPermission). */
function normalizeSettings(v: unknown): Settings {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Settings>;
  return {
    restDayPermission: o.restDayPermission === true,
    vibe: isPersonaId(o.vibe) ? o.vibe : DEFAULT_SETTINGS.vibe,
    softenOnAlert: o.softenOnAlert !== false,
  };
}

// Snapshots are cached by raw string so useSyncExternalStore gets stable references.
const cache = new Map<string, { raw: string | null; value: unknown }>();

function read<T>(key: string, fallback: T, normalize?: (v: unknown) => T): T {
  const raw = window.localStorage.getItem(key);
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.value as T;
  let value: T = fallback;
  if (raw) {
    try {
      value = JSON.parse(raw) as T;
    } catch {
      value = fallback;
    }
  }
  if (normalize) value = normalize(value);
  cache.set(key, { raw, value });
  return value;
}

function write(key: string, value: unknown) {
  window.localStorage.setItem(key, JSON.stringify(value));
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

const EMPTY: CheckIn[] = [];

/** Returns null during SSR / before hydration so pages can render a skeleton. */
export function useCheckIns() {
  const checkIns = useSyncExternalStore(
    subscribe,
    () => read<CheckIn[]>(CHECKINS_KEY, EMPTY),
    () => null,
  );

  const upsert = useCallback((ci: CheckIn) => {
    const all = read<CheckIn[]>(CHECKINS_KEY, EMPTY).filter((c) => c.date !== ci.date);
    write(CHECKINS_KEY, [...all, ci].sort((a, b) => a.date.localeCompare(b.date)));
  }, []);

  const replaceAll = useCallback((list: CheckIn[]) => write(CHECKINS_KEY, list), []);
  const clear = useCallback(() => write(CHECKINS_KEY, []), []);

  return { checkIns, upsert, replaceAll, clear };
}

export function useSettings() {
  const settings = useSyncExternalStore(
    subscribe,
    () => read<Settings>(SETTINGS_KEY, DEFAULT_SETTINGS, normalizeSettings),
    () => DEFAULT_SETTINGS,
  );
  const update = useCallback((patch: Partial<Settings>) => {
    write(SETTINGS_KEY, { ...read<Settings>(SETTINGS_KEY, DEFAULT_SETTINGS, normalizeSettings), ...patch });
  }, []);
  return { settings, update };
}

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Cached UI state read by the pre-paint script (so the soft palette doesn't flash on reload). */
export function cacheUiState(state: { soft: boolean }) {
  try {
    window.localStorage.setItem(UI_KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked: cosmetic only */
  }
}
