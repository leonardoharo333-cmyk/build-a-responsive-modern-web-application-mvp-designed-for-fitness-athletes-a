/**
 * Pure reminder scheduling. The cron calls this for each opted-in user; it decides
 * whether a reminder is due *now* in that user's own timezone.
 */
import { computeEntitlement, type EntitlementProfile } from "@/lib/entitlement";
import type { ProfileRow } from "@/lib/supabase/database.types";

export type ReminderProfile = EntitlementProfile &
  Pick<
    ProfileRow,
    | "id"
    | "email"
    | "reminder_enabled"
    | "reminder_channel"
    | "reminder_time_local"
    | "reminder_days"
    | "quiet_hours_start"
    | "quiet_hours_end"
    | "timezone"
    | "last_reminded_on"
  >;

export interface LocalParts {
  date: string; // YYYY-MM-DD in the user's timezone
  minutes: number; // minutes since local midnight
  weekday: number; // 0 = Sunday
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function localParts(now: Date, timeZone: string): LocalParts | null {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
      hourCycle: "h23",
    }).formatToParts(now);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    return {
      date: `${get("year")}-${get("month")}-${get("day")}`,
      minutes: Number(get("hour")) * 60 + Number(get("minute")),
      weekday: WEEKDAYS.indexOf(get("weekday")),
    };
  } catch {
    return null; // unknown timezone
  }
}

/** "HH:MM" or "HH:MM:SS" → minutes since midnight. */
export function toMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}

/** Quiet hours may wrap past midnight (e.g. 22:00 → 07:00). Equal start/end = no quiet hours. */
export function inQuietHours(minutes: number, start: string | null, end: string | null): boolean {
  if (!start || !end) return false;
  const s = toMinutes(start);
  const e = toMinutes(end);
  if (s === e) return false;
  return s < e ? minutes >= s && minutes < e : minutes >= s || minutes < e;
}

export type DueResult =
  | { due: true; localDate: string }
  | { due: false; reason: "disabled" | "not-email" | "no-plan" | "bad-timezone" | "day-off" | "not-yet" | "quiet-hours" | "already-sent" | "no-email"; localDate?: string };

/** Hourly trigger + 30 min of slack for late or skipped runs (GitHub/Vercel schedules drift). */
export const REMINDER_WINDOW_MINUTES = 90;

/**
 * A reminder set for 08:00 (user's local time) is sent by the first run in
 * [08:00, 08:00 + window). `last_reminded_on` makes it at most once per local day, so the window
 * can be wider than the trigger interval without double-sending: a run that's late or skipped
 * is caught by the next one instead of silently dropping that day's reminder.
 */
export function reminderDue(p: ReminderProfile, now: Date, windowMinutes = REMINDER_WINDOW_MINUTES): DueResult {
  if (!p.reminder_enabled) return { due: false, reason: "disabled" };
  if (p.reminder_channel !== "email") return { due: false, reason: "not-email" };
  if (!p.email) return { due: false, reason: "no-email" };
  if (!computeEntitlement(p, now).features.reminderSchedules) return { due: false, reason: "no-plan" };
  const local = localParts(now, p.timezone);
  if (!local) return { due: false, reason: "bad-timezone" };
  if (!p.reminder_days.includes(local.weekday)) return { due: false, reason: "day-off", localDate: local.date };
  const at = toMinutes(p.reminder_time_local);
  if (local.minutes < at || local.minutes >= at + windowMinutes) return { due: false, reason: "not-yet", localDate: local.date };
  if (inQuietHours(local.minutes, p.quiet_hours_start, p.quiet_hours_end)) return { due: false, reason: "quiet-hours", localDate: local.date };
  if (p.last_reminded_on === local.date) return { due: false, reason: "already-sent", localDate: local.date };
  return { due: true, localDate: local.date };
}
