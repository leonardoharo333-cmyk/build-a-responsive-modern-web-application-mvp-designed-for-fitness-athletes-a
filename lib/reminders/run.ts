/** Daily reminder job, with I/O injected so it is testable without a database or mail provider. */
import type { Mailer } from "@/lib/mailer";
import { reminderEmail } from "./email";
import { REMINDER_WINDOW_MINUTES, reminderDue, type ReminderProfile } from "./schedule";

export type RunProfile = ReminderProfile & { vibe: string };

export interface ReminderDeps {
  /** Users with reminders switched on (any page size; the job filters further). */
  listOptedIn(): Promise<RunProfile[]>;
  /** Which (user, local date) pairs already have a check-in. Keys are `${userId}|${date}`. */
  existingCheckIns(pairs: { userId: string; date: string }[]): Promise<Set<string>>;
  markReminded(userId: string, localDate: string): Promise<void>;
  mailer: Mailer;
  siteUrl: string;
  now: Date;
  windowMinutes?: number;
  dryRun?: boolean;
}

export interface RunSummary {
  optedIn: number;
  due: number;
  alreadyCheckedIn: number;
  sent: number;
  failed: number;
  dryRun: boolean;
  skipped: Record<string, number>;
}

export async function runDailyReminders(deps: ReminderDeps): Promise<RunSummary> {
  const profiles = await deps.listOptedIn();
  const skipped: Record<string, number> = {};
  const due: { p: RunProfile; date: string }[] = [];
  for (const p of profiles) {
    const r = reminderDue(p, deps.now, deps.windowMinutes ?? REMINDER_WINDOW_MINUTES);
    if (r.due) due.push({ p, date: r.localDate });
    else skipped[r.reason] = (skipped[r.reason] ?? 0) + 1;
  }

  const done = due.length ? await deps.existingCheckIns(due.map(({ p, date }) => ({ userId: p.id, date }))) : new Set<string>();
  const toSend = due.filter(({ p, date }) => !done.has(`${p.id}|${date}`));

  let sent = 0;
  let failed = 0;
  for (const { p, date } of toSend) {
    if (deps.dryRun) continue;
    try {
      await deps.mailer.send(reminderEmail({ to: p.email!, vibe: p.vibe, siteUrl: deps.siteUrl }));
      await deps.markReminded(p.id, date);
      sent++;
    } catch (e) {
      failed++;
      console.error(`[reminders] send failed for user ${p.id}`, e instanceof Error ? e.message : e);
    }
  }

  return {
    optedIn: profiles.length,
    due: due.length,
    alreadyCheckedIn: due.length - toSend.length,
    sent,
    failed,
    dryRun: Boolean(deps.dryRun),
    skipped,
  };
}
