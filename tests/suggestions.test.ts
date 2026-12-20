import { test } from "node:test";
import assert from "node:assert/strict";
import { suggestRelief, suggestSession, SUGGESTION_DISCLAIMER } from "../lib/suggestions";
import { evaluateDay } from "../lib/readiness";
import { generateDemoData } from "../lib/demo";
import type { CheckIn, DayEvaluation, FlagId, IllnessSymptom, ReadinessStatus } from "../lib/types";

const FLAGS: FlagId[] = ["fatigue_burnout", "overuse_injury", "low_energy", "mental_strain", "illness"];
const SYMPTOMS: IllnessSymptom[][] = [[], ["sore_throat"], ["chills"], ["congestion", "unusual_fatigue"]];
const STATUSES: ReadinessStatus[] = ["green", "yellow", "red"];
const sore = { knees: 4, achilles: 3, shins: 2, shoulders: 5, lowerBack: 3 };

function ev(status: ReadinessStatus, flags: FlagId[], illness: IllnessSymptom[]): DayEvaluation {
  return {
    status,
    flags: flags.map((id) => ({ id, title: id, summary: "", reasons: [], suggestion: "" })),
    checkIn: { soreness: sore, illness } as unknown as CheckIn,
  } as unknown as DayEvaluation;
}

const HARD_WORDS = /interval|sprint|tempo|race|plyo|max(imum)?[- ]effort sets? today|heavy|run\b|lift/i;

test("exhaustive: Red, illness or Rest-Day Permission never suggests training", () => {
  let checked = 0;
  for (const status of STATUSES)
    for (let mask = 0; mask < 1 << FLAGS.length; mask++)
      for (const illness of SYMPTOMS)
        for (const rdp of [false, true]) {
          const flags = FLAGS.filter((_, i) => mask & (1 << i));
          const e = ev(status, flags, illness);
          const s = suggestSession(e, rdp);
          const relief = suggestRelief(e, rdp);
          assert.ok(s.items.every((i) => i.intensity !== "hard"));
          const restDay = status === "red" || flags.includes("illness") || illness.length > 0 || rdp;
          if (restDay) {
            checked++;
            assert.equal(s.kind, "rest");
            assert.equal(s.rpeCap, 0);
            assert.ok(s.items.every((i) => i.intensity === "none" || i.intensity === "gentle"), JSON.stringify(s));
            assert.ok(s.items.some((i) => /drink|hydrat/i.test(i.text)));
            for (const i of s.items) assert.doesNotMatch(i.text, HARD_WORDS);
            for (const b of relief) assert.ok(b.moves.every((m) => m.restSafe), b.joint);
            if (illness.length || flags.includes("illness")) assert.ok(s.items.every((i) => i.intensity === "none"));
          } else if (status === "yellow" || flags.length) {
            assert.equal(s.kind, "easy");
            assert.ok(s.rpeCap !== null && s.rpeCap <= 5);
            assert.ok(s.items.every((i) => i.intensity !== "planned"));
          } else {
            assert.equal(s.kind, "as_planned");
          }
        }
  assert.ok(checked > 300);
});

test("relief covers every area at 2+, worst first, with clinician prompt at 4+", () => {
  const r = suggestRelief(ev("green", [], []));
  assert.deepEqual(r.map((b) => b.joint), ["shoulders", "knees", "achilles", "lowerBack", "shins"]);
  assert.deepEqual(r.filter((b) => b.seeSomeone).map((b) => b.joint), ["shoulders", "knees"]);
  assert.ok(r.every((b) => b.moves.length >= 2));
  const calm = { ...ev("green", [], []), checkIn: { soreness: { knees: 1, achilles: 0, shins: 0, shoulders: 1, lowerBack: 0 }, illness: [] } } as unknown as DayEvaluation;
  assert.deepEqual(suggestRelief(calm), []);
  assert.match(SUGGESTION_DISCLAIMER, /not medical advice/);
});

test("agrees with the real engine on demo data", () => {
  const data = generateDemoData();
  for (const c of data.slice(-40) as CheckIn[]) {
    const e = evaluateDay(data, c.date);
    const s = suggestSession(e);
    if (e.status === "red" || c.illness.length) assert.equal(s.kind, "rest", c.date);
    if (e.status === "green" && !e.flags.length && !c.illness.length) assert.equal(s.kind, "as_planned");
  }
});
