"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { BellRing } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { Toggle } from "@/components/ui/Toggle";
import { inQuietHours, toMinutes } from "@/lib/reminders/schedule";
import { useAccount } from "@/lib/storage";
import type { ProfilePreferences } from "@/lib/supabase/database.types";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const hhmm = (t: string | null) => (t ? t.slice(0, 5) : "");

function timeZones(current: string): string[] {
  const list = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
  return list.includes(current) ? list : [current, ...list];
}

type Draft = Pick<
  ProfilePreferences,
  "reminder_enabled" | "reminder_time_local" | "reminder_days" | "quiet_hours_start" | "quiet_hours_end" | "follow_device_timezone" | "timezone"
>;

/** Reminder schedule (paid / trial). Turning reminders OFF always works, on every plan. */
export function RemindersSection() {
  const acct = useAccount();
  const p = acct.profile;
  const allowed = acct.entitlement.features.reminderSchedules;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const zones = useMemo(() => timeZones(p?.timezone ?? "UTC"), [p?.timezone]);

  if (!p) return null;
  const d: Draft = draft ?? {
    reminder_enabled: p.reminder_enabled,
    reminder_time_local: hhmm(p.reminder_time_local),
    reminder_days: p.reminder_days,
    quiet_hours_start: hhmm(p.quiet_hours_start) || null,
    quiet_hours_end: hhmm(p.quiet_hours_end) || null,
    follow_device_timezone: p.follow_device_timezone,
    timezone: p.timezone,
  };
  const edit = (patch: Partial<Draft>) => {
    setDraft({ ...d, ...patch });
    setMsg(null);
  };
  const save = async (patch: Partial<Draft> = d) => {
    setSaving(true);
    try {
      await acct.updateProfilePrefs(patch);
      setDraft(null);
      setMsg("Saved.");
    } catch {
      setMsg("Couldn't save. Check the time zone and times, then try again.");
    }
    setSaving(false);
  };

  const clash = d.quiet_hours_start && d.quiet_hours_end && inQuietHours(toMinutes(d.reminder_time_local), d.quiet_hours_start, d.quiet_hours_end);
  const disabledCls = allowed ? "" : "pointer-events-none opacity-50";

  return (
    <Card>
      <div id="reminders" className="scroll-mt-20" />
      <CardHeader
        title="Reminders"
        subtitle="One short, guilt-free email if you haven't checked in by your chosen time. Never about streaks."
        icon={<BellRing className="h-5 w-5" />}
      />
      {!allowed && (
        <p className="mb-4 rounded-xl bg-surface-2 px-3 py-2 text-sm text-muted" data-testid="reminders-note">
          Scheduled reminders are part of Plus.{" "}
          {p.reminder_enabled ? "They're paused on your current plan; you can switch them off completely below." : ""}{" "}
          <Link href="/pricing" className="underline underline-offset-2">
            How Plus works
          </Link>
        </p>
      )}

      {!allowed && p.reminder_enabled ? (
        <button className="rounded-xl border border-line px-3 py-2 text-sm" disabled={saving} onClick={() => save({ reminder_enabled: false })}>
          Turn reminders off
        </button>
      ) : (
        <div className={`space-y-5 ${disabledCls}`} aria-disabled={!allowed}>
          <Toggle checked={d.reminder_enabled} onChange={(v) => edit({ reminder_enabled: v })} label="Email me a check-in reminder" />

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="font-medium">Time</span>
              <input
                type="time"
                value={d.reminder_time_local}
                onChange={(e) => edit({ reminder_time_local: e.target.value })}
                className="mt-1 w-full rounded-xl border border-line bg-surface-2 px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium">Time zone</span>
              <select
                value={d.timezone}
                disabled={d.follow_device_timezone}
                onChange={(e) => edit({ timezone: e.target.value })}
                className="mt-1 w-full rounded-xl border border-line bg-surface-2 px-3 py-2 disabled:opacity-60"
              >
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Toggle
            checked={d.follow_device_timezone}
            onChange={(v) => edit({ follow_device_timezone: v, ...(v ? { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone } : {}) })}
            label="Follow me when I travel"
            description="Uses the time zone of the device you last opened Steady on, so 8:00 stays 8:00 wherever you are."
          />

          <fieldset>
            <legend className="text-sm font-medium">Days</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {DAYS.map((name, i) => {
                const on = d.reminder_days.includes(i);
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={on}
                    onClick={() => edit({ reminder_days: on ? d.reminder_days.filter((x) => x !== i) : [...d.reminder_days, i].sort() })}
                    className={`rounded-lg border px-3 py-1.5 text-sm ${on ? "border-accent bg-surface font-medium text-fg ring-1 ring-accent" : "border-line bg-surface-2 text-muted"}`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-sm font-medium">Quiet hours (optional)</legend>
            <p className="text-xs text-muted">No reminders in this window, e.g. overnight or during early sessions.</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <input
                type="time"
                aria-label="Quiet hours start"
                value={d.quiet_hours_start ?? ""}
                onChange={(e) => edit({ quiet_hours_start: e.target.value || null })}
                className="rounded-xl border border-line bg-surface-2 px-3 py-2"
              />
              <span className="text-muted">to</span>
              <input
                type="time"
                aria-label="Quiet hours end"
                value={d.quiet_hours_end ?? ""}
                onChange={(e) => edit({ quiet_hours_end: e.target.value || null })}
                className="rounded-xl border border-line bg-surface-2 px-3 py-2"
              />
              {(d.quiet_hours_start || d.quiet_hours_end) && (
                <button type="button" className="text-muted underline" onClick={() => edit({ quiet_hours_start: null, quiet_hours_end: null })}>
                  Clear
                </button>
              )}
            </div>
            {clash && <p className="mt-2 text-xs text-fg">Your reminder time falls inside quiet hours, so it won&apos;t be sent.</p>}
          </fieldset>

          <fieldset>
            <legend className="text-sm font-medium">Channel</legend>
            <div className="mt-2 flex gap-2 text-sm">
              <span className="rounded-lg border border-accent bg-surface px-3 py-1.5 font-medium ring-1 ring-accent">Email</span>
              <span className="rounded-lg border border-dashed border-line px-3 py-1.5 text-faint">Push (coming soon)</span>
            </div>
          </fieldset>

          <div className="flex items-center gap-3">
            <button
              className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-on-accent disabled:opacity-60"
              disabled={!draft || saving || d.reminder_days.length === 0}
              onClick={() => save()}
            >
              {saving ? "Saving…" : "Save reminder settings"}
            </button>
            {d.reminder_days.length === 0 && <span className="text-xs text-muted">Pick at least one day, or switch reminders off.</span>}
          </div>
        </div>
      )}
      {msg && (
        <p role="status" className="mt-3 text-sm">
          {msg}
        </p>
      )}
    </Card>
  );
}
