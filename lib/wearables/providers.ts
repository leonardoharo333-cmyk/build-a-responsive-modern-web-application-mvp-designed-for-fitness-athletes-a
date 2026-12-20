/**
 * Oura and WHOOP adapters: OAuth endpoints, scopes and the mapping from their API payloads to
 * one daily row (sleep duration, resting HR, HRV). No secrets here; fetch is injectable for tests.
 *
 * NOT TESTED LIVE. Endpoints, scopes and field names follow each vendor's public v2 docs as of
 * late 2026 and are exercised against sample payloads only (tests/wearables.test.ts). Re-check
 * them against the developer portals before turning a provider on.
 *
 * Vendor scores (Oura "sleep score", WHOOP "recovery %") are deliberately not mapped: they are
 * proprietary, not comparable between vendors, and the readiness engine never uses them.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export type OAuthProvider = "oura" | "whoop";
export const OAUTH_PROVIDERS: OAuthProvider[] = ["oura", "whoop"];

export interface DailyMetric {
  date: string;
  sleep_hours: number | null;
  resting_hr: number | null;
  hr_measure: "lowest_sleep" | "average_sleep" | "morning_spot" | "resting_daily" | null;
  hrv_rmssd_ms: number | null;
  sync_status: "synced" | "partial";
  source_attribution: string;
}

export interface TokenSet {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
}

export interface ProviderConfig {
  id: OAuthProvider;
  name: string;
  authorizeUrl: string;
  tokenUrl: string;
  scopes: string[];
  attribution: string;
}

export const PROVIDERS: Record<OAuthProvider, ProviderConfig> = {
  oura: {
    id: "oura",
    name: "Oura",
    authorizeUrl: "https://cloud.ouraring.com/oauth/authorize",
    tokenUrl: "https://api.ouraring.com/oauth/token",
    scopes: ["daily", "heartrate", "personal"],
    attribution: "Data from Oura",
  },
  whoop: {
    id: "whoop",
    name: "WHOOP",
    authorizeUrl: "https://api.prod.whoop.com/oauth/oauth2/auth",
    tokenUrl: "https://api.prod.whoop.com/oauth/oauth2/token",
    // "offline" is what makes WHOOP return a refresh token.
    scopes: ["offline", "read:recovery", "read:sleep", "read:profile"],
    attribution: "Data from WHOOP",
  },
};

const OURA_API = "https://api.ouraring.com";
const WHOOP_API = "https://api.prod.whoop.com/developer";

export function authorizeUrl(p: OAuthProvider, clientId: string, redirectUri: string, state: string): string {
  const c = PROVIDERS[p];
  const u = new URL(c.authorizeUrl);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", clientId);
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("scope", c.scopes.join(" "));
  u.searchParams.set("state", state);
  return u.toString();
}

type Fetch = typeof fetch;

async function tokenRequest(p: OAuthProvider, body: Record<string, string>, f: Fetch): Promise<TokenSet> {
  const res = await f(PROVIDERS[p].tokenUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams(body).toString(),
  });
  if (!res.ok) throw new Error(`${PROVIDERS[p].name} token endpoint returned ${res.status}`);
  const json = (await res.json()) as TokenSet;
  if (!json.access_token) throw new Error(`${PROVIDERS[p].name} returned no access token`);
  return json;
}

export function exchangeCode(p: OAuthProvider, code: string, redirectUri: string, clientId: string, clientSecret: string, f: Fetch = fetch) {
  return tokenRequest(p, { grant_type: "authorization_code", code, redirect_uri: redirectUri, client_id: clientId, client_secret: clientSecret }, f);
}

export function refreshTokens(p: OAuthProvider, refreshToken: string, clientId: string, clientSecret: string, f: Fetch = fetch) {
  const body: Record<string, string> = { grant_type: "refresh_token", refresh_token: refreshToken, client_id: clientId, client_secret: clientSecret };
  if (p === "whoop") body.scope = "offline";
  return tokenRequest(p, body, f);
}

async function getJSON<T>(url: string, token: string, f: Fetch): Promise<T> {
  const res = await f(url, { headers: { authorization: `Bearer ${token}`, accept: "application/json" } });
  if (res.status === 401) throw Object.assign(new Error("unauthorized"), { status: 401 });
  if (!res.ok) throw new Error(`GET ${new URL(url).pathname} returned ${res.status}`);
  return (await res.json()) as T;
}

/** Provider's stable user id, used to route webhooks to the right Steady account. */
export async function fetchProviderUserId(p: OAuthProvider, token: string, f: Fetch = fetch): Promise<string> {
  if (p === "oura") return String((await getJSON<{ id: string }>(`${OURA_API}/v2/usercollection/personal_info`, token, f)).id);
  return String((await getJSON<{ user_id: number }>(`${WHOOP_API}/v2/user/profile/basic`, token, f)).user_id);
}

const round = (n: number, step: number) => Number((Math.round(n / step) * step).toFixed(2));
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const clampHr = (v: number | null) => (v !== null && v >= 25 && v <= 220 ? Math.round(v) : null);
const clampHrv = (v: number | null) => (v !== null && v >= 1 && v <= 300 ? round(v, 0.1) : null);
const clampSleep = (v: number | null) => (v !== null && v > 0 && v <= 24 ? round(v, 0.05) : null);

// ------------------------------------------------------------------ Oura

export interface OuraSleep {
  day: string;
  type?: string;
  total_sleep_duration?: number | null; // seconds
  lowest_heart_rate?: number | null;
  average_hrv?: number | null;
}

/** One row per day from Oura sleep periods: the main ("long_sleep") period wins; naps are ignored. */
export function mapOuraSleep(items: OuraSleep[]): DailyMetric[] {
  const byDay = new Map<string, OuraSleep>();
  for (const s of items) {
    if (!s.day || (s.type && !["long_sleep", "sleep"].includes(s.type))) continue;
    const prev = byDay.get(s.day);
    if (!prev || (s.total_sleep_duration ?? 0) > (prev.total_sleep_duration ?? 0)) byDay.set(s.day, s);
  }
  return [...byDay.values()]
    .map((s) => {
      const sleep = clampSleep(num(s.total_sleep_duration) !== null ? s.total_sleep_duration! / 3600 : null);
      const hr = clampHr(num(s.lowest_heart_rate));
      return {
        date: s.day,
        sleep_hours: sleep,
        resting_hr: hr,
        hr_measure: hr !== null ? ("lowest_sleep" as const) : null,
        hrv_rmssd_ms: clampHrv(num(s.average_hrv)),
        sync_status: sleep !== null && hr !== null ? ("synced" as const) : ("partial" as const),
        source_attribution: PROVIDERS.oura.attribution,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function fetchOura(token: string, start: string, end: string, f: Fetch = fetch): Promise<DailyMetric[]> {
  const items: OuraSleep[] = [];
  let next: string | null = null;
  do {
    const u = new URL(`${OURA_API}/v2/usercollection/sleep`);
    u.searchParams.set("start_date", start);
    u.searchParams.set("end_date", end);
    if (next) u.searchParams.set("next_token", next);
    const page: { data: OuraSleep[]; next_token?: string | null } = await getJSON(u.toString(), token, f);
    items.push(...page.data);
    next = page.next_token ?? null;
  } while (next && items.length < 500);
  return mapOuraSleep(items);
}

// ------------------------------------------------------------------ WHOOP

export interface WhoopSleep {
  id: string;
  start: string;
  end: string;
  nap?: boolean;
  timezone_offset?: string;
  score_state?: string;
  score?: { stage_summary?: { total_in_bed_time_milli?: number; total_awake_time_milli?: number } } | null;
}
export interface WhoopRecovery {
  sleep_id?: string;
  score_state?: string;
  score?: { resting_heart_rate?: number; hrv_rmssd_milli?: number } | null;
}

/** Local wake-up date of a WHOOP sleep (end time + its timezone offset). */
function wakeDate(s: WhoopSleep): string {
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(s.timezone_offset ?? "");
  const offsetMin = m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
  return new Date(new Date(s.end).getTime() + offsetMin * 60_000).toISOString().slice(0, 10);
}

/** Joins WHOOP sleeps (duration) with recoveries (RHR, HRV) by sleep id; one row per wake-up day. */
export function mapWhoop(sleeps: WhoopSleep[], recoveries: WhoopRecovery[]): DailyMetric[] {
  const rec = new Map(recoveries.filter((r) => r.sleep_id && r.score_state === "SCORED").map((r) => [r.sleep_id!, r]));
  const byDay = new Map<string, DailyMetric & { _len: number }>();
  for (const s of sleeps) {
    if (s.nap || s.score_state !== "SCORED") continue;
    const st = s.score?.stage_summary;
    const ms = st?.total_in_bed_time_milli != null ? st.total_in_bed_time_milli - (st.total_awake_time_milli ?? 0) : null;
    const r = rec.get(s.id);
    const hr = clampHr(num(r?.score?.resting_heart_rate));
    const sleep = clampSleep(ms !== null ? ms / 3_600_000 : null);
    const row = {
      date: wakeDate(s),
      sleep_hours: sleep,
      resting_hr: hr,
      hr_measure: hr !== null ? ("lowest_sleep" as const) : null,
      hrv_rmssd_ms: clampHrv(num(r?.score?.hrv_rmssd_milli)),
      sync_status: sleep !== null && hr !== null ? ("synced" as const) : ("partial" as const),
      source_attribution: PROVIDERS.whoop.attribution,
      _len: ms ?? 0,
    };
    const prev = byDay.get(row.date);
    if (!prev || row._len > prev._len) byDay.set(row.date, row);
  }
  return [...byDay.values()].map(({ _len, ...r }) => (void _len, r)).sort((a, b) => a.date.localeCompare(b.date));
}

async function whoopPaged<T>(path: string, token: string, start: string, end: string, f: Fetch): Promise<T[]> {
  const out: T[] = [];
  let next: string | null = null;
  do {
    const u = new URL(`${WHOOP_API}${path}`);
    u.searchParams.set("start", `${start}T00:00:00.000Z`);
    u.searchParams.set("end", `${end}T23:59:59.999Z`);
    u.searchParams.set("limit", "25");
    if (next) u.searchParams.set("nextToken", next);
    const page: { records: T[]; next_token?: string | null } = await getJSON(u.toString(), token, f);
    out.push(...page.records);
    next = page.next_token ?? null;
  } while (next && out.length < 500);
  return out;
}

export async function fetchWhoop(token: string, start: string, end: string, f: Fetch = fetch): Promise<DailyMetric[]> {
  const [sleeps, recs] = await Promise.all([
    whoopPaged<WhoopSleep>("/v2/activity/sleep", token, start, end, f),
    whoopPaged<WhoopRecovery>("/v2/recovery", token, start, end, f),
  ]);
  return mapWhoop(sleeps, recs);
}

export function fetchDaily(p: OAuthProvider, token: string, start: string, end: string, f: Fetch = fetch) {
  return p === "oura" ? fetchOura(token, start, end, f) : fetchWhoop(token, start, end, f);
}

/** Best-effort revoke at the vendor on disconnect. Failure never blocks removing our copy. */
export async function revokeAtProvider(p: OAuthProvider, token: string, f: Fetch = fetch): Promise<boolean> {
  try {
    const res =
      p === "oura"
        ? await f(`${OURA_API}/oauth/revoke?access_token=${encodeURIComponent(token)}`, { method: "POST" })
        : await f(`${WHOOP_API}/v2/user/access`, { method: "DELETE", headers: { authorization: `Bearer ${token}` } });
    return res.ok;
  } catch {
    return false;
  }
}

// ------------------------------------------------------------------ webhooks

/** WHOOP: base64(HMAC-SHA256(timestamp + rawBody, client secret)) in X-WHOOP-Signature. */
export function verifyWhoopSignature(rawBody: string, timestamp: string | null, signature: string | null, secret: string, now = Date.now()): boolean {
  if (!timestamp || !signature || !secret) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(now - ts) > 5 * 60_000) return false; // replay window
  const expected = createHmac("sha256", secret).update(timestamp + rawBody).digest();
  const given = Buffer.from(signature, "base64");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Oura: x-oura-signature = hex HMAC-SHA256(timestamp + rawBody, client secret), when sent. */
export function verifyOuraSignature(rawBody: string, timestamp: string | null, signature: string | null, secret: string): boolean {
  if (!timestamp || !signature || !secret) return false;
  const expected = createHmac("sha256", secret).update(timestamp + rawBody).digest("hex");
  const a = Buffer.from(signature.toLowerCase());
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
