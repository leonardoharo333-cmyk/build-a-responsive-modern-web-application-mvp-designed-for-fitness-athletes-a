import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { inQuietHours, localParts, reminderDue, type ReminderProfile } from "../lib/reminders/schedule";
import { runDailyReminders, type RunProfile } from "../lib/reminders/run";
import { reminderEmail } from "../lib/reminders/email";
import type { MailMessage, Mailer } from "../lib/mailer";

const paid: ReminderProfile = {
  id: "u1",
  email: "athlete@example.com",
  reminder_enabled: true,
  reminder_channel: "email",
  reminder_time_local: "08:00:00",
  reminder_days: [0, 1, 2, 3, 4, 5, 6],
  quiet_hours_start: null,
  quiet_hours_end: null,
  timezone: "America/New_York",
  last_reminded_on: null,
  subscription_status: "active",
  trial_ends_at: "2026-01-01T00:00:00Z",
  plan_tier: "plus",
  billing_paused: false,
  pause_resumes_at: null,
  cancel_at_period_end: false,
  current_period_end: null,
};

describe("reminder schedule", () => {
  it("localParts converts to the user's wall clock", () => {
    // 2026-12-20 13:10 UTC = 08:10 EST (Sunday)
    assert.deepEqual(localParts(new Date("2026-12-20T13:10:00Z"), "America/New_York"), { date: "2026-12-20", minutes: 490, weekday: 0 });
    // Crossing the date line: 2026-12-20 13:10 UTC = 2026-12-21 02:10 in Auckland (NZDT)
    assert.equal(localParts(new Date("2026-12-20T13:10:00Z"), "Pacific/Auckland")?.date, "2026-12-21");
    assert.equal(localParts(new Date(), "Mars/Olympus"), null);
  });

  it("is due inside the hour after the chosen local time, both sides of DST", () => {
    assert.equal(reminderDue(paid, new Date("2026-12-20T13:05:00Z")).due, true); // 08:05 EST
    assert.equal(reminderDue(paid, new Date("2026-07-20T12:05:00Z")).due, true); // 08:05 EDT
    // A late/skipped hourly run is caught up to 90 min after the chosen time, never later.
    assert.equal(reminderDue(paid, new Date("2026-07-20T13:05:00Z")).due, true); // 09:05 EDT (65 min late)
    assert.equal(reminderDue(paid, new Date("2026-07-20T13:35:00Z")).due, false); // 09:35 EDT (95 min)
    assert.equal(reminderDue(paid, new Date("2026-12-20T12:55:00Z")).due, false); // 07:55
  });

  it("follows the user when they travel (timezone change)", () => {
    const tokyo = { ...paid, timezone: "Asia/Tokyo" };
    assert.equal(reminderDue(tokyo, new Date("2026-12-19T23:15:00Z")).due, true); // 08:15 JST
  });

  it("respects weekdays, quiet hours, opt-out and once-per-day", () => {
    const at = new Date("2026-12-20T13:05:00Z"); // Sunday 08:05 local
    assert.deepEqual(reminderDue({ ...paid, reminder_days: [1, 2, 3, 4, 5] }, at), { due: false, reason: "day-off", localDate: "2026-12-20" });
    assert.equal((reminderDue({ ...paid, quiet_hours_start: "22:00", quiet_hours_end: "09:00" }, at) as { reason: string }).reason, "quiet-hours");
    assert.equal((reminderDue({ ...paid, reminder_enabled: false }, at) as { reason: string }).reason, "disabled");
    assert.equal((reminderDue({ ...paid, last_reminded_on: "2026-12-20" }, at) as { reason: string }).reason, "already-sent");
    assert.equal(reminderDue({ ...paid, last_reminded_on: "2026-12-19" }, at).due, true);
  });

  it("is a paid feature: free / paused accounts get no reminders", () => {
    const at = new Date("2026-12-20T13:05:00Z");
    assert.equal((reminderDue({ ...paid, subscription_status: null }, at) as { reason: string }).reason, "no-plan");
    assert.equal((reminderDue({ ...paid, billing_paused: true }, at) as { reason: string }).reason, "no-plan");
  });

  it("quiet hours wrap past midnight", () => {
    assert.equal(inQuietHours(23 * 60, "22:00", "07:00"), true);
    assert.equal(inQuietHours(6 * 60, "22:00", "07:00"), true);
    assert.equal(inQuietHours(8 * 60, "22:00", "07:00"), false);
    assert.equal(inQuietHours(13 * 60, "12:00", "14:00"), true);
    assert.equal(inQuietHours(13 * 60, null, null), false);
  });
});

describe("reminder job", () => {
  const at = new Date("2026-12-20T13:05:00Z");
  const users: RunProfile[] = [
    { ...paid, id: "due", vibe: "iron" },
    { ...paid, id: "checked-in", vibe: "road" },
    { ...paid, id: "free", vibe: "editorial", subscription_status: null },
  ];

  function deps(dryRun = false) {
    const sent: MailMessage[] = [];
    const marked: string[] = [];
    const mailer: Mailer = { name: "test", send: async (m) => (sent.push(m), { id: "x" }) };
    return {
      sent,
      marked,
      d: {
        now: at,
        dryRun,
        siteUrl: "https://steady.example",
        mailer,
        listOptedIn: async () => users,
        existingCheckIns: async () => new Set(["checked-in|2026-12-20"]),
        markReminded: async (id: string, date: string) => void marked.push(`${id}|${date}`),
      },
    };
  }

  it("emails only due, entitled users who haven't checked in, then marks them", async () => {
    const { d, sent, marked } = deps();
    const s = await runDailyReminders(d);
    assert.deepEqual([s.optedIn, s.due, s.alreadyCheckedIn, s.sent, s.failed], [3, 2, 1, 1, 0]);
    assert.equal(s.skipped["no-plan"], 1);
    assert.deepEqual(marked, ["due|2026-12-20"]);
    assert.equal(sent[0].to, "athlete@example.com");
  });

  it("dry run sends and marks nothing", async () => {
    const { d, sent, marked } = deps(true);
    const s = await runDailyReminders(d);
    assert.deepEqual([s.sent, sent.length, marked.length, s.dryRun], [0, 0, 0, true]);
  });

  it("a failed send is counted and not marked (retried next run)", async () => {
    const { d, marked } = deps();
    d.mailer = { name: "broken", send: async () => Promise.reject(new Error("smtp down")) };
    const s = await runDailyReminders(d);
    assert.deepEqual([s.sent, s.failed, marked.length], [0, 1, 0]);
  });

  it("email copy is calm: no guilt, streak or urgency language; has opt-out", () => {
    const m = reminderEmail({ to: "a@b.c", vibe: "iron", siteUrl: "https://steady.example" });
    const all = `${m.subject} ${m.text}`.toLowerCase();
    for (const bad of ["streak", "don't miss", "missed", "lose", "urgent", "last chance", "!"]) {
      assert.equal(all.includes(bad), false, `contains "${bad}"`);
    }
    assert.match(m.text, /turn them off/);
    assert.equal(m.headers?.["List-Unsubscribe"], "<https://steady.example/settings#reminders>");
    assert.match(m.html, /href="https:\/\/steady\.example\/check-in"/);
  });
});
