import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { safeNextPath } from "../lib/safeRedirect";
import { checkInToInsert, rowToCheckIn } from "../lib/checkInMapping";
import { generateDemoData } from "../lib/demo";
import type { CheckInRow } from "../lib/supabase/database.types";

describe("safeNextPath (open-redirect guard)", () => {
  it("allows same-site paths", () => {
    assert.equal(safeNextPath("/settings?x=1#reminders"), "/settings?x=1#reminders");
    assert.equal(safeNextPath(null), "/");
  });
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "evil"]) {
    it(`rejects ${bad}`, () => assert.equal(safeNextPath(bad), "/"));
  }
});

describe("check-in ↔ row mapping", () => {
  it("round-trips every field", () => {
    const ci = generateDemoData("2026-12-20").at(-1)!;
    const row = { ...checkInToInsert(ci), id: ci.id, user_id: "u", created_at: ci.createdAt, updated_at: ci.createdAt } as CheckInRow;
    const back = rowToCheckIn(row);
    assert.deepEqual({ ...back }, { ...ci, sleepSource: "manual", restingHrSource: "manual", wearableProvider: null });
  });
  it("coerces numeric strings from PostgREST", () => {
    const ci = generateDemoData("2026-12-20")[0];
    const row = { ...checkInToInsert(ci), sleep_hours: "7.75" as unknown as number, id: "x", user_id: "u", created_at: "", updated_at: "" } as CheckInRow;
    assert.equal(rowToCheckIn(row).sleepHours, 7.75);
  });
  it("never sends user_id from the client", () => {
    assert.equal("user_id" in checkInToInsert(generateDemoData("2026-12-20")[0]), false);
  });
});
