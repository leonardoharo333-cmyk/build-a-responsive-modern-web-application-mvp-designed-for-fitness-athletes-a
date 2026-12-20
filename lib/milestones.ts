/**
 * Check-in streak milestones: a calm, dismissible "nice work" at 3, 7, 14, 30, 60 and 100 days.
 *
 * Rules (non-punitive by design):
 * - The streak counts check-ins, and rest-day check-ins count the same as training days.
 * - Never shown on a Yellow/Red day or with Rest-Day Permission on: content-safe mode already
 *   pauses every counter, and a celebration there would be pressure to keep going.
 * - Missing a day isn't mentioned anywhere. There's no "streak lost" message.
 */
import { addDays } from "./dates";
import { checkInStreak } from "./readiness";
import type { CheckIn } from "./types";

export const MILESTONES = [3, 7, 14, 30, 60, 100] as const;

export interface Milestone {
  days: (typeof MILESTONES)[number];
  /** Stable id for dismissal: the milestone plus the date the streak started. */
  key: string;
  title: string;
  body: string;
}

const COPY: Record<Milestone["days"], { title: string; body: string }> = {
  3: { title: "Three days of check-ins", body: "A minute a day is enough. Rest days count just as much as training days." },
  7: { title: "A full week of check-ins", body: "Seven honest check-ins, rest days included. That's the habit that keeps the flags useful." },
  14: { title: "Two weeks of check-ins", body: "Your baselines are getting more personal. Easy days and rest days are part of that." },
  30: { title: "30 days of check-ins", body: "A month of honest data. Your load ratio and resting-HR baseline now reflect you." },
  60: { title: "60 days of check-ins", body: "Two months of showing up, on hard days and easy ones." },
  100: { title: "100 days of check-ins", body: "That's a lot of listening to your body. Nothing to chase from here." },
};

/**
 * The milestone to celebrate today, or null. A milestone stays up for the day it's reached and
 * the next one (in case you open the app late), until dismissed.
 */
export function milestoneFor(checkIns: CheckIn[], today: string, contentSafe: boolean, dismissed: ReadonlySet<string>): Milestone | null {
  if (contentSafe || !checkIns.length) return null;
  const streak = checkInStreak(checkIns, today);
  const hit = [...MILESTONES].reverse().find((m) => streak >= m);
  if (!hit || streak - hit > 1) return null;
  const dates = new Set(checkIns.map((c) => c.date));
  const end = dates.has(today) ? today : addDays(today, -1);
  const key = `${hit}:${addDays(end, -(streak - 1))}`;
  if (dismissed.has(key)) return null;
  return { days: hit, key, ...COPY[hit] };
}

const KEY = "steady.milestones.dismissed.v1";

export function readDismissed(): Set<string> {
  try {
    return new Set(JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

export function dismissMilestone(key: string) {
  try {
    const s = readDismissed();
    s.add(key);
    window.localStorage.setItem(KEY, JSON.stringify([...s].slice(-50)));
  } catch {
    /* private mode: it just shows again next visit */
  }
}
