"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarCheck, ChevronDown, PauseCircle, Sparkles } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Toggle } from "@/components/ui/Toggle";
import { STATUS_STYLES } from "@/components/ui/StatusPill";
import { RULES } from "@/lib/readiness";
import type { Persona } from "@/lib/personas";
import type { DashboardModel } from "@/lib/useDashboard";
import type { DayEvaluation } from "@/lib/types";

export type Data = NonNullable<DashboardModel["data"]>;

export function acwrZone(acwr: number | null): string {
  if (acwr == null) return `Building baseline (needs ${RULES.minHistoryForAcwr} days)`;
  if (acwr < 0.8) return "Lighter than usual";
  if (acwr <= RULES.acwrHigh) return "Steady range (0.8–1.3)";
  if (acwr <= RULES.acwrVeryHigh) return "Ramping quickly";
  return "Big spike vs. usual";
}

export function CheckInLink({ hasToday }: { hasToday: boolean }) {
  if (hasToday) return null;
  return (
    <Link href="/check-in" className="inline-flex items-center gap-1 text-sm font-medium text-fg underline-offset-4 hover:underline">
      Showing your latest check-in. Check in for today <ArrowRight className="h-4 w-4" aria-hidden />
    </Link>
  );
}

/** Bullet list of the engine's concrete training adjustment details. */
export function AdjustmentDetails({ ev, className = "" }: { ev: DayEvaluation; className?: string }) {
  const s = STATUS_STYLES[ev.status];
  return (
    <ul className={`space-y-1 text-sm text-muted ${className}`}>
      {ev.adjustment.details.map((d) => (
        <li key={d} className="flex gap-2">
          <span className={`mt-2 h-1 w-1 shrink-0 rounded-full bg-current ${s.text}`} aria-hidden />
          {d}
        </li>
      ))}
    </ul>
  );
}

/** "Why this status?": every deduction and override rule, verbatim from the engine. */
export function WhyStatus({ ev }: { ev: DayEvaluation }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button onClick={() => setOpen((o) => !o)} className="inline-flex items-center gap-1 text-sm text-muted hover:text-fg" aria-expanded={open}>
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        Why this status?
      </button>
      {open && (
        <div className="mt-3 grid gap-4 rounded-card border border-line bg-surface-2 p-4 text-sm sm:grid-cols-2">
          <div>
            <p className="mb-1.5 font-medium">Score: 100 minus</p>
            {ev.deductions.length ? (
              <ul className="space-y-1 text-muted">
                {ev.deductions.map((d) => (
                  <li key={d.label} className="flex justify-between gap-3">
                    <span>{d.label}</span>
                    <span className="font-num tabular-nums">−{d.points}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">No deductions today.</p>
            )}
          </div>
          <div>
            <p className="mb-1.5 font-medium">Status rules applied</p>
            <ul className="space-y-1 text-muted">
              {ev.statusReasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
            <Link href="/method" className="mt-2 inline-block font-medium text-fg underline underline-offset-4">
              See every rule
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

/** ACWR on a 0–2 scale with labelled zones. Zones carry text labels, not color alone. */
export function AcwrGauge({ acwr }: { acwr: number | null }) {
  const max = 2;
  const pct = (v: number) => `${(Math.min(v, max) / max) * 100}%`;
  return (
    <div role="img" aria-label={`ACWR ${acwr ?? "not yet available"}: ${acwrZone(acwr)}`}>
      <div className="relative h-3 overflow-hidden rounded-sm bg-surface-2">
        <div className="absolute inset-y-0 bg-sage-soft" style={{ left: pct(0.8), width: `calc(${pct(RULES.acwrHigh)} - ${pct(0.8)})` }} />
        <div className="absolute inset-y-0 bg-amber-soft" style={{ left: pct(RULES.acwrHigh), width: `calc(${pct(RULES.acwrVeryHigh)} - ${pct(RULES.acwrHigh)})` }} />
        <div className="absolute inset-y-0 right-0 bg-coral-soft" style={{ left: pct(RULES.acwrVeryHigh) }} />
        {acwr != null && <div className="absolute inset-y-[-2px] w-1 -translate-x-1/2 rounded-full bg-fg" style={{ left: pct(acwr) }} />}
      </div>
      <div className="relative mt-1 h-4 font-num text-[11px] text-faint">
        {[0, 0.8, RULES.acwrHigh, RULES.acwrVeryHigh, 2].map((t) => (
          <span key={t} className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full" style={{ left: pct(t) }}>
            {t}
          </span>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-faint">
        <span>under</span>
        <span>steady</span>
        <span>ramp</span>
        <span>spike</span>
      </div>
    </div>
  );
}

/**
 * Persona counter + Rest-Day Permission toggle.
 * SAFETY LOCKOUT: when content-safe mode is on, no counter is rendered at all.
 */
export function Counters({
  persona,
  data,
  contentSafe,
  restDayPermission,
  onToggle,
  compact = false,
}: {
  persona: Persona;
  data: Data;
  contentSafe: boolean;
  restDayPermission: boolean;
  onToggle: (v: boolean) => void;
  compact?: boolean;
}) {
  const value = persona.id === "road" ? data.streak : persona.id === "iron" ? data.week.sessions : data.week.checkIns;
  return (
    <Card>
      {contentSafe ? (
        <div className="flex items-start gap-3">
          <PauseCircle className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-hidden />
          <div>
            <p className="text-sm font-semibold">{persona.copy.pausedTitle}</p>
            {!compact && <p className="mt-0.5 text-sm text-muted">{persona.copy.pausedBody}</p>}
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-3">
          <CalendarCheck className="mt-0.5 h-5 w-5 shrink-0 text-muted" aria-hidden />
          <div>
            <p className="text-sm">
              <span className="font-num text-xl font-semibold tabular-nums">{value}</span> {persona.copy.counterLabel}
            </p>
            {!compact && <p className="mt-0.5 text-sm text-muted">Counts honest logging. Rest days count too.</p>}
          </div>
        </div>
      )}
      <div className="mt-4 border-t border-line pt-4">
        <Toggle
          label="Rest-Day Permission"
          description="Turn on content-safe mode and pause counters any day you choose. No reason needed."
          checked={restDayPermission}
          onChange={onToggle}
        />
      </div>
    </Card>
  );
}

/** Content ideas. Safe ideas whenever content-safe mode is on. */
export function ContentPlan({
  persona,
  contentSafe,
  manual,
  variant,
}: {
  persona: Persona;
  contentSafe: boolean;
  /** Rest-Day Permission turned on by the user on a Green day. */
  manual: boolean;
  variant: "editorial" | "banner";
}) {
  const ideas = contentSafe ? persona.copy.contentIdeasSafe : persona.copy.contentIdeasOpen;
  const title = contentSafe ? persona.copy.contentTitleSafe : persona.copy.contentTitleOpen;
  const lede = contentSafe
    ? manual
      ? "Rest-day permission is on. Your audience can wait a day. Counters are paused."
      : "Your body is asking for an easier day. Your content doesn't need to suffer for it. Counters are paused."
    : "A green day. Still keep the camera from adding sets to your plan.";

  if (variant === "editorial") {
    return (
      <Card>
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-faint">{title}</p>
        <p className="mt-2 max-w-2xl font-display text-xl leading-snug">{lede}</p>
        <ol className="mt-5 grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {ideas.map((t, i) => (
            <li key={t} className="flex gap-3 border-t border-line pt-3 text-sm">
              <span className="font-display text-faint tabular-nums">{String(i + 1).padStart(2, "0")}</span>
              {t}
            </li>
          ))}
        </ol>
      </Card>
    );
  }

  return (
    <section className="rounded-card border border-amber/40 bg-amber-soft p-(--card-pad)">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber">
        <Sparkles className="h-3.5 w-3.5" aria-hidden />
        Content-safe mode · {title}
      </p>
      <p className="mt-1 text-sm font-medium text-fg">{lede}</p>
      <ul className="mt-3 flex flex-wrap gap-2">
        {ideas.map((t) => (
          <li key={t} className="rounded-full border border-line bg-surface px-3 py-1 text-sm">
            {t}
          </li>
        ))}
      </ul>
    </section>
  );
}
