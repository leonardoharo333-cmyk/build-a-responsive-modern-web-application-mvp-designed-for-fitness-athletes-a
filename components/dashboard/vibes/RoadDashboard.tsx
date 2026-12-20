import { BedDouble, Gauge, HeartPulse, Smile } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatusPill } from "@/components/ui/StatusPill";
import { longLabel } from "@/lib/dates";
import { FlagList } from "../FlagList";
import { TrendCharts } from "../TrendCharts";
import { AdjustmentDetails, CheckInLink, ContentPlan, Counters, WhyStatus, acwrZone } from "../shared";
import type { VibeLayoutProps } from "./types";

function Tile({ icon, label, value, unit, sub }: { icon: React.ReactNode; label: string; value: string; unit?: string; sub: string }) {
  return (
    <div className="rounded-card bg-surface-2 p-4">
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
        {icon}
        {label}
      </p>
      <p className="mt-2 font-num text-3xl font-semibold tabular-nums">
        {value}
        {unit && <span className="ml-1 text-sm font-normal text-faint">{unit}</span>}
      </p>
      <p className="mt-1 text-xs text-muted">{sub}</p>
    </div>
  );
}

const signed = (n: number) => `${n > 0 ? "+" : ""}${Math.round(n * 10) / 10}`;

/** Road & Miles: recovery pacing first: sleep, resting HR and mood lead; load sits underneath. */
export function RoadDashboard({ model, onRestDayPermission }: VibeLayoutProps) {
  const { persona, data, contentSafe, settings } = model;
  const ev = data.current;
  const ci = ev.checkIn;
  const sleeps = data.trend.slice(-8, -1).flatMap((d) => (d.checkIn ? [d.checkIn.sleepHours] : []));
  const sleepAvg = sleeps.length ? sleeps.reduce((a, b) => a + b, 0) / sleeps.length : null;
  const rhrDelta = ci?.restingHr != null && ev.rhrBaseline != null ? ci.restingHr - ev.rhrBaseline : null;

  return (
    <div className="space-y-(--stack-gap)">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-muted">
              {persona.copy.kicker} · {longLabel(ev.date)}
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight">{persona.copy.hero[ev.status]}</h1>
          </div>
          <StatusPill status={ev.status} />
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile
            icon={<BedDouble className="h-3.5 w-3.5" aria-hidden />}
            label="Sleep"
            value={ci ? `${ci.sleepHours}` : "—"}
            unit="h"
            sub={sleepAvg != null && ci ? `${signed(ci.sleepHours - sleepAvg)} h vs 7-day avg · quality ${ci.sleepQuality}/5` : "No 7-day average yet"}
          />
          <Tile
            icon={<HeartPulse className="h-3.5 w-3.5" aria-hidden />}
            label="Resting HR"
            value={ci?.restingHr != null ? `${ci.restingHr}` : "—"}
            unit="bpm"
            sub={rhrDelta != null ? `${signed(rhrDelta)} bpm vs baseline ${ev.rhrBaseline}` : "Baseline needs 3+ readings"}
          />
          <Tile icon={<Smile className="h-3.5 w-3.5" aria-hidden />} label="Mood / motivation" value={ci ? `${ci.mood}` : "—"} unit="/5" sub="Self-reported this morning" />
          <Tile
            icon={<Gauge className="h-3.5 w-3.5" aria-hidden />}
            label="Readiness"
            value={`${ev.score}`}
            unit="/100"
            sub={`ACWR ${ev.acwr != null ? ev.acwr.toFixed(2) : "—"} · ${acwrZone(ev.acwr)}`}
          />
        </div>
        <div className="mt-3">
          <CheckInLink hasToday={data.hasToday} />
        </div>
      </Card>

      {contentSafe && <ContentPlan persona={persona} contentSafe manual={settings.restDayPermission && ev.status === "green"} variant="banner" />}

      <div className="grid gap-(--stack-gap) md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <p className="text-sm font-medium text-muted">{persona.copy.adjustmentLabel}</p>
          <p className="mt-1 text-xl font-semibold leading-snug">{ev.adjustment.headline}</p>
          <AdjustmentDetails ev={ev} className="mt-3" />
          <div className="mt-4">
            <WhyStatus ev={ev} />
          </div>
        </Card>
        <Counters persona={persona} data={data} contentSafe={contentSafe} restDayPermission={settings.restDayPermission} onToggle={onRestDayPermission} />
      </div>

      <FlagList flags={ev.flags} persona={persona} variant="cards" />
      <TrendCharts days={data.trend} order={persona.chartOrder} featured title={`Recovery trends · ${data.trend.length} days`} />
    </div>
  );
}
