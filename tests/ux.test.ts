import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { pickScene, SCENES, sceneSrc } from "../lib/imagery";
import { classifyAuthError, normalizeOtp, AUTH_ERROR_COPY } from "../lib/auth/errors";
import { formatStripePrice } from "../lib/stripe/format";
import { DEFAULT_PLUS_PRICE_LABEL } from "../lib/env";
import { generateDemoData } from "../lib/demo";
import { evaluateDay } from "../lib/readiness";
import { existsSync } from "node:fs";
import type { CheckIn, DayEvaluation, FlagId } from "../lib/types";

const END = "2026-12-20";
const base = generateDemoData(END);

function ev(status: DayEvaluation["status"], flags: FlagId[] = []): DayEvaluation {
  const e = evaluateDay(base, END);
  return { ...e, status, flags: flags.map((id) => ({ id, title: id, summary: "", reasons: [], suggestion: "" })) };
}

describe("scene imagery (safety)", () => {
  it("training imagery only on a clean Green day", () => {
    assert.equal(pickScene(ev("green"), false), "push");
    assert.equal(pickScene(ev("green"), true), "ease", "rest-day permission");
    assert.equal(pickScene(ev("green", ["mental_strain"]), false), "ease", "any flag");
    assert.equal(pickScene(ev("yellow"), false), "ease");
  });
  it("illness and Red show rest; RED-S signal shows fuel/water", () => {
    assert.equal(pickScene(ev("red"), false), "rest");
    assert.equal(pickScene(ev("yellow", ["illness"]), false), "rest");
    assert.equal(pickScene(ev("red", ["illness", "low_energy"]), false), "rest", "illness wins");
    assert.equal(pickScene(ev("yellow", ["low_energy"]), false), "fuel");
    assert.equal(pickScene(ev("red", ["low_energy"]), false), "fuel");
  });
  it("never 'push' for any non-green or flagged evaluation (exhaustive)", () => {
    const all: FlagId[] = ["fatigue_burnout", "overuse_injury", "low_energy", "mental_strain", "illness"];
    for (const status of ["green", "yellow", "red"] as const)
      for (let mask = 0; mask < 32; mask++) {
        const flags = all.filter((_, i) => mask & (1 << i));
        for (const perm of [false, true]) {
          const s = pickScene(ev(status, flags), perm);
          if (s === "push") assert.ok(status === "green" && !flags.length && !perm, `${status} ${flags} ${perm}`);
          if (status === "red" || flags.includes("illness")) assert.ok(s === "rest" || s === "fuel");
        }
      }
  });
  it("sick real check-in → rest scene", () => {
    const sick: CheckIn[] = [...base.slice(0, -1), { ...base.at(-1)!, illness: ["chills"] }];
    assert.equal(pickScene(evaluateDay(sick, END), false), "rest");
  });
  it("every vibe × scene has an image file and alt text", () => {
    for (const scene of Object.keys(SCENES) as (keyof typeof SCENES)[])
      for (const vibe of ["editorial", "iron", "road"] as const) {
        assert.ok(existsSync(`public${sceneSrc(vibe, scene)}`), sceneSrc(vibe, scene));
        assert.ok(SCENES[scene].alt[vibe].length > 20);
      }
  });
});

describe("auth errors", () => {
  it("maps Supabase codes to actionable kinds", () => {
    assert.equal(classifyAuthError("otp_expired"), "expired");
    assert.equal(classifyAuthError("over_email_send_rate_limit", 429), "rate_limited");
    assert.equal(classifyAuthError(undefined, 429), "rate_limited");
    assert.equal(classifyAuthError("bad_code_verifier"), "other_browser");
    assert.equal(classifyAuthError("flow_state_not_found"), "other_browser");
    assert.equal(classifyAuthError("access_denied", undefined, "Email link is invalid or has expired"), "expired");
    assert.equal(classifyAuthError("redirect_not_allowed"), "redirect_not_allowed");
    assert.equal(classifyAuthError("something_new"), "unknown");
    for (const k of Object.values(AUTH_ERROR_COPY)) assert.ok(k.title && k.body);
  });
  it("OTP input accepts pasted codes with spaces, 6–10 digits", () => {
    assert.equal(normalizeOtp(" 123 456 "), "123456");
    assert.equal(normalizeOtp("12-34-56-78"), "12345678");
    assert.equal(normalizeOtp("12345678901234"), "1234567890");
  });
});

describe("pricing", () => {
  it("defaults to $9.99/mo", () => assert.equal(DEFAULT_PLUS_PRICE_LABEL, "$9.99/mo"));
  it("formats Stripe prices", () => {
    assert.equal(formatStripePrice(999, "usd", "month"), "$9.99/mo");
    assert.equal(formatStripePrice(9900, "usd", "year"), "$99/yr");
    assert.equal(formatStripePrice(899, "eur", "month"), "€8.99/mo");
  });
});
