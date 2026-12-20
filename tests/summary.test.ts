import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildSummary, summaryCsv } from "../lib/summary";
import { deloadPlan } from "../lib/deload";
import { generateDemoData } from "../lib/demo";
import { evaluateDay, evaluateRange } from "../lib/readiness";
import { addDays } from "../lib/dates";

const END = "2026-12-20";
const data = generateDemoData(END);

describe("summary", () => {
  it("covers exactly the requested window and counts logged days", () => {
    const s = buildSummary(data, END, 7);
    assert.equal(s.rows.length, 7);
    assert.equal(s.start, addDays(END, -6));
    assert.equal(s.logged, 7);
    assert.equal(s.statusCounts.green + s.statusCounts.yellow + s.statusCounts.red, 7);
    const s28 = buildSummary(data, END, 28);
    assert.equal(s28.rows.length, 28);
    assert.equal(s28.logged, data.length);
    assert.equal(s28.rows.filter((r) => !r.logged).length, 28 - data.length);
  });

  it("the 7-day free view uses the full history for ACWR (display window only)", () => {
    const last = buildSummary(data, END, 7).rows.at(-1)!;
    assert.equal(last.acwr, evaluateDay(data, END).acwr);
    assert.notEqual(last.acwr, null);
    // A 7-day *data* window would have no ACWR at all (needs 7+ days of chronic history beyond it).
    assert.deepEqual(evaluateRange(data, END, 7).map((e) => e.acwr), buildSummary(data, END, 7).rows.map((r) => r.acwr));
  });

  it("CSV: header + one line per day, quotes and neutralises formula injection", () => {
    const s = buildSummary(data, END, 7);
    s.rows[0].flags = '=HYPERLINK("x"), "quoted"';
    const csv = summaryCsv(s);
    const lines = csv.trimEnd().split("\r\n");
    assert.equal(lines.length, 8);
    assert.match(lines[0], /^Date,Status,Readiness score/);
    assert.ok(lines[1].endsWith(`"'=HYPERLINK(""x""), ""quoted"""`));
  });
});

describe("deload planner", () => {
  it("gives 3 days, never prescribes harder training than the engine", () => {
    const red = data.map((c) => evaluateDay(data, c.date)).find((e) => e.status === "red") ?? evaluateDay(data, END);
    const plan = deloadPlan(red, "iron");
    assert.equal(plan.length, 3);
    for (const d of plan) assert.doesNotMatch(`${d.training} ${d.post}`.toLowerCase(), /\bpr\b|max effort attempt|push harder|hit a pr/);
    assert.match(plan[2].post, /No top sets/);
  });

  it("illness means rest, whatever else fired", () => {
    const sick = [...data.slice(0, -1), { ...data.at(-1)!, illness: ["chills" as const] }];
    const plan = deloadPlan(evaluateDay(sick, END), "road");
    assert.match(plan[1].training, /Rest until symptoms clear/);
    assert.ok(plan.some((d) => /rerun|Rest is the plan/.test(`${d.post} ${d.captionStarter}`)));
  });
});
