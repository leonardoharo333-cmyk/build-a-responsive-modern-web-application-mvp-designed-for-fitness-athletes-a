import { test } from "node:test";
import assert from "node:assert/strict";
import { milestoneFor, MILESTONES } from "../lib/milestones";
import { addDays } from "../lib/dates";
import type { CheckIn } from "../lib/types";

const base: Omit<CheckIn, "date"> = {
  sessionType: "rest", durationMin: 0, rpe: 0, sleepHours: 8, restingHr: null, mood: 4, fueling: 4,
  joints: { knees: 0, achilles: 0, shins: 0, shoulders: 0, lowerBack: 0 }, illness: [], notes: "",
} as unknown as Omit<CheckIn, "date">;
const T = "2026-12-20";
const run = (n: number, end = T) => Array.from({ length: n }, (_, i) => ({ ...base, date: addDays(end, -(n - 1 - i)) }) as CheckIn);

test("fires at each milestone and the day after, not between", () => {
  for (const m of MILESTONES) {
    assert.equal(milestoneFor(run(m), T, false, new Set())?.days, m);
    assert.equal(milestoneFor(run(m + 1), T, false, new Set())?.days, m);
  }
  assert.equal(milestoneFor(run(2), T, false, new Set()), null);
  assert.equal(milestoneFor(run(5), T, false, new Set()), null);
  assert.equal(milestoneFor(run(10), T, false, new Set()), null);
});

test("never shows in content-safe mode (Yellow/Red/Rest-Day Permission)", () => {
  for (const m of MILESTONES) assert.equal(milestoneFor(run(m), T, true, new Set()), null);
});

test("dismissal is per milestone and per streak; rest days count", () => {
  const m = milestoneFor(run(7), T, false, new Set())!;
  assert.equal(milestoneFor(run(7), T, false, new Set([m.key])), null);
  assert.equal(milestoneFor(run(7, addDays(T, 30)), addDays(T, 30), false, new Set([m.key]))?.days, 7);
  // yesterday-ended streak still counts (today not checked in yet)
  assert.equal(milestoneFor(run(3, addDays(T, -1)), T, false, new Set())?.days, 3);
});

test("copy never guilt-trips", () => {
  for (const m of MILESTONES) {
    const x = milestoneFor(run(m), T, false, new Set())!;
    assert.doesNotMatch(`${x.title} ${x.body}`, /don'?t break|lose|keep it going|miss|chain|!/i);
  }
});
