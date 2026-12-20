import { StatusPill } from "@/components/ui/StatusPill";
import { longLabel } from "@/lib/dates";
import { FlagList } from "../FlagList";
import { TrendCharts } from "../TrendCharts";
import { AdjustmentDetails, CheckInLink, ContentPlan, Counters, WhyStatus, acwrZone } from "../shared";
import type { VibeLayoutProps } from "./types";

/** Editorial Studio: magazine-style hero, a pull-quote adjustment, the shoot plan always visible, airy spacing. */
export function EditorialDashboard({ model, onRestDayPermission }: VibeLayoutProps) {
  const { persona, data, contentSafe, settings } = model;
  const ev = data.current;
  return (
    <article className="space-y-(--stack-gap)">
      <header className="border-b border-line pb-8 pt-2">
        <p className="text-xs font-medium uppercase tracking-[0.25em] text-faint">
          {persona.copy.kicker} · {longLabel(ev.date)}
        </p>
        <h1 className="mt-4 max-w-3xl font-display text-4xl leading-[1.1] tracking-tight sm:text-5xl">{persona.copy.hero[ev.status]}</h1>
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <StatusPill status={ev.status} />
          <CheckInLink hasToday={data.hasToday} />
        </div>
        <dl className="mt-8 grid grid-cols-3 gap-6 border-t border-line pt-5 sm:max-w-2xl">
          {[
            ["Readiness", `${ev.score}`, "/100"],
            ["ACWR", ev.acwr != null ? ev.acwr.toFixed(2) : "—", acwrZone(ev.acwr)],
            ["Session load", `${ev.sessionLoad}`, "AU"],
          ].map(([k, v, u]) => (
            <div key={k}>
              <dt className="text-xs uppercase tracking-[0.15em] text-faint">{k}</dt>
              <dd className="mt-1 font-num text-3xl tabular-nums">{v}</dd>
              <dd className="text-xs text-muted">{u}</dd>
            </div>
          ))}
        </dl>
      </header>

      <div className="grid gap-(--stack-gap) md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="border-l-2 border-fg pl-6">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-faint">{persona.copy.adjustmentLabel}</p>
          <p className="mt-2 font-display text-2xl leading-snug sm:text-3xl">{ev.adjustment.headline}</p>
          <AdjustmentDetails ev={ev} className="mt-4" />
          <div className="mt-5">
            <WhyStatus ev={ev} />
          </div>
        </section>
        <Counters
          persona={persona}
          data={data}
          contentSafe={contentSafe}
          restDayPermission={settings.restDayPermission}
          onToggle={onRestDayPermission}
        />
      </div>

      <ContentPlan persona={persona} contentSafe={contentSafe} manual={settings.restDayPermission && ev.status === "green"} variant="editorial" />
      <FlagList flags={ev.flags} persona={persona} variant="editorial" />
      <TrendCharts days={data.trend} order={persona.chartOrder} title={data.trend.length === 7 ? "The week in review" : `The last ${data.trend.length} days in review`} />
    </article>
  );
}
