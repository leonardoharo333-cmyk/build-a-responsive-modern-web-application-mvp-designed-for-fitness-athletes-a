import { StatusPill, STATUS_STYLES } from "@/components/ui/StatusPill";
import { Card } from "@/components/ui/Card";
import { longLabel } from "@/lib/dates";
import { FlagList } from "../FlagList";
import { TrendCharts } from "../TrendCharts";
import { AcwrGauge, AdjustmentDetails, CheckInLink, ContentPlan, Counters, WhyStatus, acwrZone } from "../shared";
import type { VibeLayoutProps } from "./types";

function Cell({ label, value, unit, sub }: { label: string; value: string; unit?: string; sub?: string }) {
  return (
    <div className="bg-surface p-3">
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-faint">{label}</dt>
      <dd className="mt-1 font-num text-2xl font-semibold tabular-nums">
        {value}
        {unit && <span className="ml-1 text-xs font-normal text-faint">{unit}</span>}
      </dd>
      {sub && <dd className="mt-0.5 text-xs text-muted">{sub}</dd>}
    </div>
  );
}

/** Iron & Chalk: dense load report. ACWR is the hero; everything is a tight grid. */
export function IronDashboard({ model, onRestDayPermission }: VibeLayoutProps) {
  const { persona, data, contentSafe, settings } = model;
  const ev = data.current;
  const s = STATUS_STYLES[ev.status];
  return (
    <div className="space-y-(--stack-gap)">
      <Card className="p-0!">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <p className="font-num text-xs uppercase tracking-widest text-faint">
            {persona.copy.kicker} / {longLabel(ev.date)}
          </p>
          <StatusPill status={ev.status} size="sm" />
        </div>

        <div className="grid md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="border-b border-line p-4 md:border-b-0 md:border-r">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-faint">Acute : chronic workload</p>
            <p className="mt-1 font-num text-6xl font-bold tracking-tight tabular-nums sm:text-7xl">{ev.acwr != null ? ev.acwr.toFixed(2) : "—"}</p>
            <p className="mb-4 text-sm text-muted">{acwrZone(ev.acwr)}</p>
            <AcwrGauge acwr={ev.acwr} />
          </div>
          <dl className="grid grid-cols-2 gap-px bg-line">
            <Cell label="Readiness" value={`${ev.score}`} unit="/100" />
            <Cell label="Session load" value={`${ev.sessionLoad}`} unit="AU" />
            <Cell label="7-day avg" value={`${ev.acuteLoad}`} unit="AU/day" />
            <Cell label="Long-term avg" value={`${ev.chronicLoad}`} unit="AU/day" sub={`${Math.min(ev.historyDays, 28)} days of history`} />
            <Cell label="Week load" value={`${data.week.load}`} unit="AU" />
            <Cell label="RHR baseline" value={ev.rhrBaseline != null ? `${ev.rhrBaseline}` : "—"} unit="bpm" />
          </dl>
        </div>

        <div className={`border-t border-line ${s.bg} px-4 py-4`}>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{persona.copy.adjustmentLabel}</p>
          <p className="mt-1 text-2xl font-extrabold uppercase tracking-tight">{persona.copy.hero[ev.status]}</p>
          <p className="mt-1 font-semibold">{ev.adjustment.headline}</p>
          <AdjustmentDetails ev={ev} className="mt-2" />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <WhyStatus ev={ev} />
            <CheckInLink hasToday={data.hasToday} />
          </div>
        </div>
      </Card>

      {contentSafe && <ContentPlan persona={persona} contentSafe manual={settings.restDayPermission && ev.status === "green"} variant="banner" />}

      <div className="grid gap-(--stack-gap) lg:grid-cols-[minmax(0,1fr)_18rem]">
        <FlagList flags={ev.flags} persona={persona} variant="compact" />
        <Counters persona={persona} data={data} contentSafe={contentSafe} restDayPermission={settings.restDayPermission} onToggle={onRestDayPermission} compact />
      </div>

      <TrendCharts days={data.trend} order={persona.chartOrder} featured title={`${data.trend.length}-day log`} />
    </div>
  );
}
