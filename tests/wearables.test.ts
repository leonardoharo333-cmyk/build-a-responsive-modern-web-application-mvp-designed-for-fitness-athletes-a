import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { decryptToken, encryptToken, keysFromEnv, parseKey } from "../lib/wearables/crypto";
import { authorizeUrl, exchangeCode, fetchOura, mapOuraSleep, mapWhoop, verifyWhoopSignature, verifyOuraSignature } from "../lib/wearables/providers";
import { parseImport } from "../lib/wearables/import";
import { applyPrefill, computePrefill, overrideSource, type MetricRow } from "../lib/wearables/baseline";
import { addDays } from "../lib/dates";
import type { CheckIn } from "../lib/types";

const k = randomBytes(32);
const keys = { current: k, version: 1 };
const ENC_RE = /^v[0-9]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/; // same as the DB check

describe("token crypto", () => {
  it("round-trips, matches the DB format, never contains the plaintext", () => {
    const e = encryptToken("secret-access-token", keys, "user-1:oura");
    assert.match(e, ENC_RE);
    assert.ok(!e.includes("secret"));
    assert.equal(decryptToken(e, keys, "user-1:oura"), "secret-access-token");
    assert.notEqual(encryptToken("x", keys), encryptToken("x", keys)); // fresh IV
  });
  it("rejects tampering, wrong key, and a token moved to another user (AAD)", () => {
    const e = encryptToken("tok", keys, "user-1:oura");
    const parts = e.split(".");
    const flipped = [...parts.slice(0, 3), Buffer.from("tox").toString("base64url")].join(".");
    assert.throws(() => decryptToken(flipped, keys, "user-1:oura"));
    assert.throws(() => decryptToken(e, { current: randomBytes(32), version: 1 }, "user-1:oura"));
    assert.throws(() => decryptToken(e, keys, "user-2:oura"));
  });
  it("decrypts old versions during rotation; key parsing is strict", () => {
    const old = encryptToken("tok", keys);
    const rotated = { current: randomBytes(32), version: 2, previous: k };
    assert.equal(decryptToken(old, rotated), "tok");
    assert.match(encryptToken("tok", rotated), /^v2\./);
    assert.equal(parseKey("too-short"), null);
    assert.equal(keysFromEnv({}), null);
    assert.equal(keysFromEnv({ WEARABLE_TOKEN_KEY: k.toString("base64") })?.version, 1);
    assert.equal(keysFromEnv({ WEARABLE_TOKEN_KEY: k.toString("hex") })?.current.equals(k), true);
  });
});

describe("providers (sample payloads only, not live)", () => {
  it("builds an authorize URL with state and scopes", () => {
    const u = new URL(authorizeUrl("whoop", "cid", "https://x.test/cb", "st8"));
    assert.equal(u.searchParams.get("state"), "st8");
    assert.match(u.searchParams.get("scope")!, /offline/);
  });
  it("maps Oura: main sleep wins over naps, scores ignored, out-of-range dropped", () => {
    const rows = mapOuraSleep([
      { day: "2026-12-18", type: "long_sleep", total_sleep_duration: 26100, lowest_heart_rate: 48, average_hrv: 62.34 },
      { day: "2026-12-18", type: "rest", total_sleep_duration: 1800, lowest_heart_rate: 60 },
      { day: "2026-12-19", type: "long_sleep", total_sleep_duration: 22000, lowest_heart_rate: 400 },
    ]);
    assert.equal(rows.length, 2);
    assert.deepEqual(rows[0], { date: "2026-12-18", sleep_hours: 7.25, resting_hr: 48, hr_measure: "lowest_sleep", hrv_rmssd_ms: 62.3, sync_status: "synced", source_attribution: "Data from Oura" });
    assert.equal(rows[1].resting_hr, null);
    assert.equal(rows[1].sync_status, "partial");
    assert.ok(!("sleep_score" in rows[0]));
  });
  it("maps WHOOP: joins recovery by sleep id, uses local wake date, skips naps/unscored", () => {
    const rows = mapWhoop(
      [
        { id: "s1", start: "2026-12-18T22:30:00Z", end: "2026-12-19T05:30:00Z", timezone_offset: "-08:00", score_state: "SCORED", score: { stage_summary: { total_in_bed_time_milli: 7 * 3.6e6, total_awake_time_milli: 0.5 * 3.6e6 } } },
        { id: "s2", start: "2026-12-19T13:00:00Z", end: "2026-12-19T14:00:00Z", nap: true, score_state: "SCORED" },
        { id: "s3", start: "2026-12-19T22:00:00Z", end: "2026-12-20T06:00:00Z", score_state: "PENDING_SCORE" },
      ],
      [{ sleep_id: "s1", score_state: "SCORED", score: { resting_heart_rate: 51, hrv_rmssd_milli: 80.04 } }],
    );
    assert.deepEqual(rows, [{ date: "2026-12-18", sleep_hours: 6.5, resting_hr: 51, hr_measure: "lowest_sleep", hrv_rmssd_ms: 80, sync_status: "synced", source_attribution: "Data from WHOOP" }]);
  });
  it("fetches Oura with pagination and bearer auth via injected fetch", async () => {
    const calls: string[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      calls.push(url);
      assert.equal((init?.headers as Record<string, string>).authorization, "Bearer T");
      const page = new URL(url).searchParams.get("next_token");
      return new Response(JSON.stringify(page ? { data: [{ day: "2026-12-19", type: "long_sleep", total_sleep_duration: 25200, lowest_heart_rate: 50 }] } : { data: [{ day: "2026-12-18", type: "long_sleep", total_sleep_duration: 27000, lowest_heart_rate: 49 }], next_token: "p2" }));
    }) as typeof fetch;
    const rows = await fetchOura("T", "2026-12-18", "2026-12-19", f);
    assert.equal(calls.length, 2);
    assert.deepEqual(rows.map((r) => r.date), ["2026-12-18", "2026-12-19"]);
  });
  it("token exchange posts form data and errors without leaking the body", async () => {
    let body = "";
    const ok = (async (_u: string, init?: RequestInit) => ((body = String(init?.body)), new Response(JSON.stringify({ access_token: "a", refresh_token: "r", expires_in: 3600 })))) as typeof fetch;
    assert.equal((await exchangeCode("oura", "c0de", "https://x/cb", "id", "sec", ok)).refresh_token, "r");
    assert.match(body, /grant_type=authorization_code/);
    const bad = (async () => new Response("{\"error\":\"secret details\"}", { status: 400 })) as typeof fetch;
    await assert.rejects(exchangeCode("oura", "c", "u", "i", "s", bad), (e: Error) => !e.message.includes("secret details"));
  });
  it("verifies WHOOP signatures with a replay window", () => {
    const now = 1_766_000_000_000;
    const ts = String(now);
    const raw = '{"user_id":1,"type":"recovery.updated"}';
    const sig = createHmac("sha256", "whsec").update(ts + raw).digest("base64");
    assert.ok(verifyWhoopSignature(raw, ts, sig, "whsec", now));
    assert.ok(!verifyWhoopSignature(raw + " ", ts, sig, "whsec", now));
    assert.ok(!verifyWhoopSignature(raw, ts, sig, "other", now));
    assert.ok(!verifyWhoopSignature(raw, ts, sig, "whsec", now + 10 * 60_000));
    assert.ok(!verifyWhoopSignature(raw, null, sig, "whsec", now));
    const osig = createHmac("sha256", "osec").update(ts + raw).digest("hex");
    assert.ok(verifyOuraSignature(raw, ts, osig, "osec"));
    assert.ok(!verifyOuraSignature(raw, ts, osig, "x"));
  });
});

describe("CSV/JSON import", () => {
  const T = "2026-12-20";
  it("parses CSV with aliases, quotes, decimal commas and ignores unknown/score columns", () => {
    const r = parseImport('Date,Sleep (h),RHR,HRV,Sleep Score\n2026-12-18,"7,5",52,60,88\n2026-12-19,6.25,,,90', T);
    assert.equal(r.errors.length, 0);
    assert.deepEqual(r.rows, [
      { date: "2026-12-18", sleep_hours: 7.5, resting_hr: 52, hrv_rmssd_ms: 60 },
      { date: "2026-12-19", sleep_hours: 6.25, resting_hr: null, hrv_rmssd_ms: null },
    ]);
  });
  it("parses JSON arrays and {data:[...]}; reports bad rows without failing the rest", () => {
    const r = parseImport(JSON.stringify({ data: [{ date: "2026-12-17", rhr: 49 }, { date: "nope", rhr: 50 }, { date: "2026-12-30", rhr: 50 }, { date: "2026-12-16", rhr: 999 }] }), T);
    assert.deepEqual(r.rows.map((x) => x.date), ["2026-12-17"]);
    assert.equal(r.errors.length, 3);
    assert.deepEqual(parseImport("{oops", T).rows, []);
    assert.equal(parseImport("date\n", T).errors.length, 1);
  });
});

describe("baseline-delta prefill", () => {
  const D = "2026-12-20";
  const ci = (date: string, hr: number | null, src: "manual" | "wearable" = "manual") => ({ date, restingHr: hr, restingHrSource: src }) as unknown as CheckIn;
  const series = (provider: MetricRow["provider"], hr: number, sleep: number, n = 10): MetricRow[] =>
    Array.from({ length: n }, (_, i) => ({ date: addDays(D, -(i + 1)), provider, resting_hr: hr, sleep_hours: sleep }));

  it("deltas come from the same source only; sources are never pooled", () => {
    const m = [...series("oura", 48, 7.5), ...series("whoop", 60, 6), { date: D, provider: "oura" as const, resting_hr: 52, sleep_hours: 6.9 }];
    const p = computePrefill(m, [], D)!;
    assert.equal(p.provider, "oura");
    assert.equal(p.rhrDelta, 4);
    assert.equal(p.sleepDelta, -0.6);
    assert.equal(p.restingHr, 52);
    assert.equal(p.rhrMapped, false);
    assert.equal(p.sleepHours, 7);
  });
  it("maps onto a hand-entered morning RHR scale when one exists", () => {
    const m = [...series("oura", 48, 7.5), { date: D, provider: "oura" as const, resting_hr: 52, sleep_hours: 7 }];
    const checks = Array.from({ length: 8 }, (_, i) => ci(addDays(D, -(i + 1)), 58));
    const p = computePrefill(m, checks, D)!;
    assert.equal(p.rhrMapped, true);
    assert.equal(p.restingHr, 62); // 58 + (52 − 48)
  });
  it("no baseline → no delta; no data today → null; apply respects typed values; edits become overrides", () => {
    const p = computePrefill([{ date: D, provider: "manual_import", resting_hr: 55, sleep_hours: 8 }], [], D)!;
    assert.equal(p.rhrDelta, null);
    assert.equal(p.sleepDelta, null);
    assert.equal(computePrefill(series("oura", 48, 7), [], D), null);
    const draft = { sleepHours: 7.5, restingHr: 60, sleepSource: "manual", restingHrSource: "manual" } as unknown as CheckIn;
    const a = applyPrefill(draft, p, { sleep: false, hr: true });
    assert.equal(a.sleepHours, 8);
    assert.equal(a.sleepSource, "wearable");
    assert.equal(a.restingHr, 60);
    assert.equal(a.restingHrSource, "manual");
    assert.equal(a.wearableProvider, "manual_import");
    assert.equal(overrideSource("wearable"), "wearable_overridden");
    assert.equal(overrideSource("manual"), "manual");
  });
});
