"use client";

/**
 * Client data store. Same hooks as the original localStorage MVP (useCheckIns,
 * useSettings), now backed by one of three modes:
 *
 *   demo            Not signed in, or Supabase not configured. Everything in this browser.
 *   cloud           Signed in with an active plan or trial. Check-ins sync via Supabase.
 *   cloud-readonly  Signed in, plan/trial not active (ended or paused). Synced history stays
 *                   readable; NEW check-ins are saved to this device and sync later.
 *
 * Safety rule: saving today's check-in never fails because of billing. If a cloud write
 * is refused or the network is down, the check-in lands in a per-user device queue.
 * The readiness engine always sees cloud + device check-ins merged.
 */
import { useCallback, useSyncExternalStore } from "react";
import type { Session } from "@supabase/supabase-js";
import { getBrowserSupabase } from "./supabase/client";
import { checkInToInsert, rowToCheckIn } from "./checkInMapping";
import { evaluateDay } from "./readiness";
import { computeEntitlement, DEMO_ENTITLEMENT, type Entitlement } from "./entitlement";
import { DEFAULT_PERSONA, isPersonaId } from "./personas";
import { addDays, todayISO } from "./dates";
import type { ProfilePreferences, ProfileRow } from "./supabase/database.types";
import type { CheckIn, Settings } from "./types";
import { isSupabaseConfigured } from "./env";

// ------------------------------------------------------------------ keys & defaults

const GUEST_KEY = "steady.checkins.v1"; // signed-out / demo check-ins (unchanged from the MVP)
const SETTINGS_KEY = "steady.settings.v1";
const UI_KEY = "steady.ui.v1";
const IMPORT_ON_SIGN_IN_KEY = "steady.importOnSignIn.v1"; // set on /login before auth
const deviceKey = (uid: string) => `steady.device.${uid}.v1`; // per-user unsynced queue

/** Cloud history loaded per session: 90-day views + 28 days of ACWR look-back. */
const CLOUD_LOOKBACK_DAYS = 130;

export const DEFAULT_SETTINGS: Settings = { restDayPermission: false, vibe: DEFAULT_PERSONA, softenOnAlert: true };

export type SyncMode = "demo" | "cloud" | "cloud-readonly";
export type AuthStatus = "unconfigured" | "loading" | "signed-out" | "signed-in";

export interface StoreState {
  auth: AuthStatus;
  userId: string | null;
  email: string | null;
  profile: ProfileRow | null;
  entitlement: Entitlement;
  mode: SyncMode;
  /** What every screen and the engine use. null = still loading. */
  checkIns: CheckIn[] | null;
  /** Signed-in only: check-ins on this device not yet synced. */
  pendingSync: number;
  /** Signed-in only: real (non-demo) check-ins saved in this browser before signing in. */
  guestImportable: number;
  settings: Settings;
  loadError: string | null;
  /** One-off informational message (e.g. "Added 5 check-ins from this browser"). */
  notice: string | null;
}

// ------------------------------------------------------------------ local helpers

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota / private mode: the in-memory state still updates */
  }
}

function normalizeSettings(v: unknown): Settings {
  const o = (v && typeof v === "object" ? v : {}) as Partial<Settings>;
  return {
    restDayPermission: o.restDayPermission === true,
    vibe: isPersonaId(o.vibe) ? o.vibe : DEFAULT_SETTINGS.vibe,
    softenOnAlert: o.softenOnAlert !== false,
  };
}

const sortByDate = (list: CheckIn[]) => [...list].sort((a, b) => a.date.localeCompare(b.date));
const isDemo = (c: CheckIn) => c.id.startsWith("demo-");

/** One check-in per date; `b` wins (device entries are newer than the cloud copy). */
export function mergeByDate(a: CheckIn[], b: CheckIn[]): CheckIn[] {
  const m = new Map(a.map((c) => [c.date, c]));
  b.forEach((c) => m.set(c.date, c));
  return sortByDate([...m.values()]);
}

function upsertLocal(key: string, ci: CheckIn) {
  const list = readJSON<CheckIn[]>(key, []).filter((c) => c.date !== ci.date);
  writeJSON(key, sortByDate([...list, ci]));
}

function settingsFromProfile(p: ProfileRow): Settings {
  return { vibe: p.vibe, softenOnAlert: p.soften_on_risk, restDayPermission: p.rest_day_permission };
}

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Cached UI state read by the pre-paint script (so the soft palette doesn't flash on reload). */
export function cacheUiState(state: { soft: boolean }) {
  writeJSON(UI_KEY, state);
}

// ------------------------------------------------------------------ store

const SERVER_STATE: StoreState = {
  auth: "loading",
  userId: null,
  email: null,
  profile: null,
  entitlement: DEMO_ENTITLEMENT,
  mode: "demo",
  checkIns: null,
  pendingSync: 0,
  guestImportable: 0,
  settings: DEFAULT_SETTINGS,
  loadError: null,
  notice: null,
};

let state: StoreState = SERVER_STATE;
let cloudCheckIns: CheckIn[] = [];
let started = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function set(patch: Partial<StoreState>) {
  state = { ...state, ...patch };
  emit();
}

function guestCheckIns(): CheckIn[] {
  return sortByDate(readJSON<CheckIn[]>(GUEST_KEY, []));
}

/** Recompute derived fields for a signed-in user from cloud + device data. */
function recomputeSignedIn(extra: Partial<StoreState> = {}) {
  const s = { ...state, ...extra };
  if (s.auth !== "signed-in" || !s.userId) return set(extra);
  const device = readJSON<CheckIn[]>(deviceKey(s.userId), []);
  const entitlement = computeEntitlement(s.profile);
  set({
    ...extra,
    entitlement,
    mode: entitlement.features.cloudSync ? "cloud" : "cloud-readonly",
    checkIns: s.profile ? mergeByDate(cloudCheckIns, device) : s.checkIns,
    pendingSync: device.length,
    guestImportable: guestCheckIns().filter((c) => !isDemo(c)).length,
  });
}

function setSignedOut() {
  cloudCheckIns = [];
  set({
    auth: isSupabaseConfigured ? "signed-out" : "unconfigured",
    userId: null,
    email: null,
    profile: null,
    entitlement: DEMO_ENTITLEMENT,
    mode: "demo",
    checkIns: guestCheckIns(),
    pendingSync: 0,
    guestImportable: 0,
    loadError: null,
  });
}

async function loadCloud(userId: string) {
  const sb = getBrowserSupabase();
  if (!sb) return;
  const since = addDays(todayISO(), -CLOUD_LOOKBACK_DAYS);
  const [profileRes, rowsRes] = await Promise.all([
    sb.from("profiles").select("*").eq("id", userId).single(),
    sb.from("check_ins").select("*").gte("date", since).order("date", { ascending: true }),
  ]);
  if (state.userId !== userId) return; // signed out / switched user meanwhile
  if (profileRes.error || rowsRes.error) {
    // Keep the safety core usable: show whatever is on this device and say what failed.
    cloudCheckIns = [];
    recomputeSignedIn({
      profile: profileRes.data ?? null,
      checkIns: readJSON<CheckIn[]>(deviceKey(userId), []),
      loadError: "Couldn't load your synced history. Check-ins you save now are kept on this device.",
    });
    return;
  }
  const profile = profileRes.data;
  cloudCheckIns = rowsRes.data.map(rowToCheckIn);
  const settings = settingsFromProfile(profile);
  writeJSON(SETTINGS_KEY, settings);
  recomputeSignedIn({ profile, settings, loadError: null });

  // Travel / timezone handling: follow the device's timezone when the user opted in.
  const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (profile.follow_device_timezone && deviceTz && deviceTz !== profile.timezone) {
    void updateProfilePrefs({ timezone: deviceTz });
  }
  // Merge pre-sign-in check-ins if the user opted in on /login.
  if (readJSON(IMPORT_ON_SIGN_IN_KEY, false)) {
    setImportOnSignIn(false);
    if (state.guestImportable > 0) {
      const r = await importGuest();
      set({ notice: importNotice(r) });
      return;
    }
  }
  // Auto-sync anything queued on this device once the plan allows it.
  if (state.mode === "cloud" && state.pendingSync > 0) void syncDeviceQueue();
}

function handleSession(session: Session | null) {
  if (!session) return setSignedOut();
  const u = session.user;
  if (state.auth === "signed-in" && state.userId === u.id && state.profile) return; // token refresh
  cloudCheckIns = [];
  set({
    auth: "signed-in",
    userId: u.id,
    email: u.email ?? null,
    profile: null,
    entitlement: DEMO_ENTITLEMENT,
    mode: "cloud-readonly",
    checkIns: null,
    loadError: null,
  });
  void loadCloud(u.id);
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  state = {
    ...SERVER_STATE,
    auth: isSupabaseConfigured ? "loading" : "unconfigured",
    settings: normalizeSettings(readJSON(SETTINGS_KEY, {})),
    checkIns: isSupabaseConfigured ? null : guestCheckIns(),
  };

  window.addEventListener("storage", (e) => {
    if (e.key === SETTINGS_KEY) set({ settings: normalizeSettings(readJSON(SETTINGS_KEY, {})) });
    if (e.key === GUEST_KEY && state.mode === "demo") set({ checkIns: guestCheckIns() });
    if (state.userId && e.key === deviceKey(state.userId)) recomputeSignedIn();
  });

  const sb = getBrowserSupabase();
  if (!sb) return;
  // Supabase recommends not awaiting other Supabase calls inside this callback.
  sb.auth.onAuthStateChange((_event, session) => setTimeout(() => handleSession(session), 0));
}

function subscribe(cb: () => void) {
  start();
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function getSnapshot() {
  start();
  return state;
}

const getServerSnapshot = () => SERVER_STATE;

// ------------------------------------------------------------------ actions

export class SaveResult {
  constructor(
    public savedTo: "device" | "cloud",
    public note: string | null = null,
  ) {}
}

/** Engine band for a day, stored alongside the check-in only for peer-room matching. */
function bandFor(ci: CheckIn) {
  return evaluateDay(mergeByDate(state.checkIns ?? [], [ci]), ci.date).status;
}

/** Save a check-in. Never throws for billing reasons; see SaveResult.savedTo. */
async function upsertCheckIn(ci: CheckIn): Promise<SaveResult> {
  if (state.mode === "demo" || !state.userId) {
    upsertLocal(GUEST_KEY, ci);
    set({ checkIns: guestCheckIns() });
    return new SaveResult("device");
  }
  const uid = state.userId;
  const toDevice = (note: string | null) => {
    upsertLocal(deviceKey(uid), ci);
    recomputeSignedIn();
    return new SaveResult("device", note);
  };
  if (state.mode === "cloud-readonly") {
    return toDevice("Saved on this device. It will sync if you start or resume a plan.");
  }
  const sb = getBrowserSupabase();
  if (!sb) return toDevice(null);
  const { data, error } = await sb.from("check_ins").upsert(checkInToInsert(ci, bandFor(ci)), { onConflict: "user_id,date" }).select().single();
  if (error || !data) {
    if (error?.code === "42501") void refresh(); // access changed (trial ended / paused): pick up new mode
    return toDevice("Couldn't sync right now, so it's saved on this device and will sync later.");
  }
  cloudCheckIns = mergeByDate(cloudCheckIns, [rowToCheckIn(data)]);
  // A cloud copy now exists for this date; drop any stale device copy.
  writeJSON(deviceKey(uid), readJSON<CheckIn[]>(deviceKey(uid), []).filter((c) => c.date !== ci.date));
  recomputeSignedIn();
  return new SaveResult("cloud");
}

/** Push device-queued check-ins to the cloud (paid/trial only). Returns how many synced. */
async function syncDeviceQueue(): Promise<number> {
  const sb = getBrowserSupabase();
  const uid = state.userId;
  if (!sb || !uid || state.mode !== "cloud") return 0;
  const queued = readJSON<CheckIn[]>(deviceKey(uid), []);
  if (!queued.length) return 0;
  const { data, error } = await sb
    .from("check_ins")
    .upsert(queued.map((c) => checkInToInsert(c, bandFor(c))), { onConflict: "user_id,date" })
    .select();
  if (error || !data) {
    set({ loadError: "Some check-ins on this device couldn't sync yet. They're safe here; we'll retry." });
    return 0;
  }
  cloudCheckIns = mergeByDate(cloudCheckIns, data.map(rowToCheckIn));
  const synced = new Set(data.map((r) => r.date));
  writeJSON(deviceKey(uid), queued.filter((c) => !synced.has(c.date)));
  recomputeSignedIn({ loadError: null });
  return data.length;
}

export interface ImportResult {
  added: number;
  /** Dates already in the account: the account's copy was kept. */
  skipped: number;
}

/** Real (non-demo) check-ins saved in this browser while signed out. Safe to call before sign-in. */
export function countGuestCheckIns(): number {
  if (typeof window === "undefined") return 0;
  return guestCheckIns().filter((c) => !isDemo(c)).length;
}

/** Ask the store to merge this browser's check-ins right after the next sign-in completes. */
export function setImportOnSignIn(on: boolean) {
  if (on) writeJSON(IMPORT_ON_SIGN_IN_KEY, true);
  else {
    try {
      window.localStorage.removeItem(IMPORT_ON_SIGN_IN_KEY);
    } catch {
      /* ignore */
    }
  }
}

/** Move real check-ins saved while signed out into this account (device queue, then sync). */
async function importGuest(): Promise<ImportResult> {
  const uid = state.userId;
  if (!uid) return { added: 0, skipped: 0 };
  const guest = guestCheckIns().filter((c) => !isDemo(c));
  if (!guest.length) return { added: 0, skipped: 0 };
  const existing = readJSON<CheckIn[]>(deviceKey(uid), []);
  const cloudDates = new Set(cloudCheckIns.map((c) => c.date));
  const fresh = guest.filter((c) => !cloudDates.has(c.date)); // never overwrite synced days
  writeJSON(deviceKey(uid), mergeByDate(fresh, existing));
  writeJSON(GUEST_KEY, guestCheckIns().filter(isDemo));
  recomputeSignedIn();
  if (state.mode === "cloud") await syncDeviceQueue();
  return { added: fresh.length, skipped: guest.length - fresh.length };
}

function importNotice(r: ImportResult): string {
  const n = (k: number) => `${k} check-in${k === 1 ? "" : "s"}`;
  const where = state.mode === "cloud" ? "to your account" : "to your account on this device (they'll sync with Plus)";
  return `Added ${n(r.added)} from this browser ${where}.${r.skipped ? (r.skipped === 1 ? " 1 was for a day already in your account, so your account's version was kept." : ` ${r.skipped} were for days already in your account, so your account's versions were kept.`) : ""}`;
}

function loadDemo(list: CheckIn[]) {
  if (state.mode !== "demo") return; // never write demo data into a real account
  writeJSON(GUEST_KEY, list);
  set({ checkIns: guestCheckIns() });
}

/** Demo: clear this browser. Signed in: delete synced history AND this device's queue. */
async function clearAll(): Promise<void> {
  if (state.mode === "demo" || !state.userId) {
    writeJSON(GUEST_KEY, []);
    set({ checkIns: [] });
    return;
  }
  const sb = getBrowserSupabase();
  if (sb) {
    // Deleting your own data never requires a plan (RLS allows it on every tier).
    const { error } = await sb.from("check_ins").delete().eq("user_id", state.userId);
    if (error) throw new Error("Couldn't delete synced history. Please try again.");
  }
  cloudCheckIns = [];
  writeJSON(deviceKey(state.userId), []);
  recomputeSignedIn();
}

async function updateProfilePrefs(patch: Partial<ProfilePreferences>): Promise<void> {
  const sb = getBrowserSupabase();
  if (!sb || !state.userId) return;
  const { data, error } = await sb.from("profiles").update(patch).eq("id", state.userId).select().single();
  if (error) throw new Error(error.message);
  recomputeSignedIn({ profile: data });
}

function updateSettings(patch: Partial<Settings>) {
  const settings = { ...state.settings, ...patch };
  writeJSON(SETTINGS_KEY, settings);
  set({ settings });
  if (state.auth === "signed-in" && state.profile) {
    const p: Partial<ProfilePreferences> = {};
    if (patch.vibe) p.vibe = patch.vibe;
    if (patch.softenOnAlert !== undefined) p.soften_on_risk = patch.softenOnAlert;
    if (patch.restDayPermission !== undefined) p.rest_day_permission = patch.restDayPermission;
    // Preferences save on every tier; a failure only affects other devices.
    void updateProfilePrefs(p).catch(() => set({ loadError: "Couldn't save preferences to your account." }));
  }
}

async function refresh() {
  if (state.userId) await loadCloud(state.userId);
}

async function signOut() {
  await getBrowserSupabase()?.auth.signOut();
  setSignedOut();
}

// ------------------------------------------------------------------ hooks

export function useStore(): StoreState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** checkIns is null during SSR / before hydration / while cloud data loads. */
export function useCheckIns() {
  const s = useStore();
  const upsert = useCallback((ci: CheckIn) => upsertCheckIn(ci), []);
  const replaceAll = useCallback((list: CheckIn[]) => loadDemo(list), []);
  const clear = useCallback(() => clearAll(), []);
  return { checkIns: s.checkIns, mode: s.mode, upsert, replaceAll, clear };
}

export function useSettings() {
  const s = useStore();
  const update = useCallback((patch: Partial<Settings>) => updateSettings(patch), []);
  return { settings: s.settings, update };
}

async function importGuestWithNotice(): Promise<ImportResult> {
  const r = await importGuest();
  set({ notice: importNotice(r) });
  return r;
}

export function useAccount() {
  const s = useStore();
  return {
    ...s,
    dismissNotice: () => set({ notice: null }),
    refresh,
    signOut,
    syncDeviceQueue,
    importGuest: importGuestWithNotice,
    updateProfilePrefs,
  };
}
