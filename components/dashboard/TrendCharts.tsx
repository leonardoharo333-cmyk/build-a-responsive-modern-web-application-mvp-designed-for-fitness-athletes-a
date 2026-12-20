"use client";

import { useEffect, useState, type ReactElement } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { LineChart as LineIcon, Table2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { StatusPill } from "@/components/ui/StatusPill";
import { JOINT_LABELS, RULES, STATUS_META } from "@/lib/readiness";
import { shortLabel } from "@/lib/dates";
import type { ChartId } from "@/lib/personas";
import type { DayEvaluation, JointKey } from "@/lib/types";

// All colors are CSS variables from the active vibe (validated per surface in lib/personas.ts).
const C = { grid: "var(--line)", axis: "var(--faint)", text: "var(--muted)", ring: "var(--surface)" };
const SERIES: Record<"load" | "readiness" | "sleep" | "rhr", string> = {
  load: "var(--series-1)",
  rhr: "var(--series-2)",
  readiness: "var(--series-3)",
  sleep: "var(--series-5)",
};
const JOINTS = Object.keys(JOINT_LABELS) as JointKey[];
const JOINT_COLORS: Record<JointKey, string> = {
  knees: "var(--series-1)",
  achilles: "var(--series-2)",
  shins: "var(--series-3)",
  shoulders: "var(--series-4)",
  lowerBack: "var(--series-5)",
};

type Row = {
  date: string;
  label: string;
  load: number;
  readiness: number | null;
  status: string | null;
  sleep: number | null;
  rhr: number | null;
} & Record<JointKey, number | null>;

const axisProps = { stroke: C.axis, tick: { fill: C.text, fontSize: 11 }, tickLine: false, axisLine: false } as const;
const margin = { top: 8, right: 12, bottom: 0, left: -12 };

interface TipProps {
  active?: boolean;
  payload?: { name?: string; value?: number | string | null; color?: string; payload?: Row }[];
  label?: string;
  unit?: string;
}

function ChartTip({ active, payload, label, unit }: TipProps) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-xl">
      <p className="mb-1 font-medium text-fg">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-muted">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span>{p.name}</span>
          <span className="ml-auto pl-3 font-num tabular-nums text-fg">
            {p.value ?? "—"}
            {unit ? ` ${unit}` : ""}
          </span>
        </p>
      ))}
      {row?.status && unit === "/100" && <p className="mt-1 text-muted">{row.status}</p>}
    </div>
  );
}

const lineProps = (color: string, animate: boolean) => ({
  isAnimationActive: animate,
  stroke: color,
  strokeWidth: 2,
  dot: { r: 3, strokeWidth: 0, fill: color },
  activeDot: { r: 5, stroke: C.ring, strokeWidth: 2 },
  connectNulls: true,
});

const META: Record<ChartId, { title: string; note: (d: DayEvaluation[]) => string }> = {
  load: { title: "Daily training load", note: () => "duration × RPE (AU)" },
  readiness: { title: "Readiness score", note: () => `dashed: green ≥ ${RULES.greenMin}, yellow ≥ ${RULES.yellowMin}` },
  sleep: { title: "Sleep", note: () => `dashed: ${RULES.sleepLow} h flag line` },
  rhr: {
    title: "Morning resting HR",
    note: (d) => {
      const b = d[d.length - 1]?.rhrBaseline;
      return b != null ? `dashed: baseline ${b} bpm` : "baseline needs 3+ readings";
    },
  },
  soreness: { title: "Joint & tendon soreness", note: () => `0–5 · dashed: flag level (${RULES.sorenessFlag})` },
};

function renderChart(id: ChartId, rows: Row[], days: DayEvaluation[], animate: boolean): ReactElement {
  const x = <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" minTickGap={16} />;
  const grid = <CartesianGrid stroke={C.grid} vertical={false} />;
  switch (id) {
    case "load":
      return (
        <BarChart data={rows} margin={margin} barCategoryGap="25%">
          {grid}
          {x}
          <YAxis {...axisProps} width={44} />
          <Tooltip content={<ChartTip unit="AU" />} cursor={{ fill: "color-mix(in srgb, var(--fg) 6%, transparent)" }} />
          <Bar isAnimationActive={animate} dataKey="load" name="Load" fill={SERIES.load} radius={[4, 4, 0, 0]} maxBarSize={24} />
        </BarChart>
      );
    case "readiness":
      return (
        <LineChart data={rows} margin={margin}>
          {grid}
          {x}
          <YAxis {...axisProps} width={44} domain={[0, 100]} ticks={[0, 50, 75, 100]} />
          <ReferenceLine y={RULES.greenMin} stroke={C.axis} strokeDasharray="4 4" />
          <ReferenceLine y={RULES.yellowMin} stroke={C.axis} strokeDasharray="4 4" />
          <Tooltip content={<ChartTip unit="/100" />} />
          <Line dataKey="readiness" name="Readiness" {...lineProps(SERIES.readiness, animate)} />
        </LineChart>
      );
    case "sleep":
      return (
        <LineChart data={rows} margin={margin}>
          {grid}
          {x}
          <YAxis {...axisProps} width={44} domain={[4, 10]} ticks={[4, 6, 8, 10]} />
          <ReferenceLine y={RULES.sleepLow} stroke={C.axis} strokeDasharray="4 4" />
          <Tooltip content={<ChartTip unit="h" />} />
          <Line dataKey="sleep" name="Sleep" {...lineProps(SERIES.sleep, animate)} />
        </LineChart>
      );
    case "rhr": {
      const baseline = days[days.length - 1]?.rhrBaseline;
      return (
        <LineChart data={rows} margin={margin}>
          {grid}
          {x}
          <YAxis {...axisProps} width={44} domain={["dataMin - 3", "dataMax + 3"]} allowDecimals={false} />
          {baseline != null && <ReferenceLine y={baseline} stroke={C.axis} strokeDasharray="4 4" />}
          <Tooltip content={<ChartTip unit="bpm" />} />
          <Line dataKey="rhr" name="Resting HR" {...lineProps(SERIES.rhr, animate)} />
        </LineChart>
      );
    }
    case "soreness":
      return (
        <LineChart data={rows} margin={margin}>
          {grid}
          {x}
          <YAxis {...axisProps} width={44} domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} />
          <ReferenceLine y={RULES.sorenessFlag} stroke={C.axis} strokeDasharray="4 4" />
          <Tooltip content={<ChartTip />} />
          <Legend verticalAlign="top" height={36} iconType="circle" iconSize={8} itemSorter={null} wrapperStyle={{ fontSize: 12, color: C.text }} />
          {JOINTS.map((j) => (
            <Line key={j} dataKey={j} name={JOINT_LABELS[j]} {...lineProps(JOINT_COLORS[j], animate)} />
          ))}
        </LineChart>
      );
  }
}

/**
 * 14-day trends, ordered by the vibe. Each metric gets its own chart (never a dual y-axis).
 * `featured` makes the first chart full-width and taller.
 */
/** Respect reduced-motion: skip Recharts' draw-in animation. */
function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

export function TrendCharts({ days, order, featured = false, title = "Last 14 days" }: { days: DayEvaluation[]; order: ChartId[]; featured?: boolean; title?: string }) {
  const [table, setTable] = useState(false);
  const reduced = useReducedMotion();
  const rows: Row[] = days.map((d) => ({
    date: d.date,
    label: shortLabel(d.date),
    load: d.sessionLoad,
    readiness: d.checkIn ? d.score : null,
    status: d.checkIn ? STATUS_META[d.status].label : null,
    sleep: d.checkIn?.sleepHours ?? null,
    rhr: d.checkIn?.restingHr ?? null,
    ...(Object.fromEntries(JOINTS.map((j) => [j, d.checkIn ? d.checkIn.soreness[j] : null])) as Record<JointKey, number | null>),
  }));

  return (
    <section aria-label="Trends" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
        <button
          onClick={() => setTable((t) => !t)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1 text-xs text-muted hover:text-fg"
          aria-pressed={table}
        >
          {table ? <LineIcon className="h-3.5 w-3.5" aria-hidden /> : <Table2 className="h-3.5 w-3.5" aria-hidden />}
          {table ? "Show charts" : "Show as table"}
        </button>
      </div>
      {table ? (
        <Card>
          <TrendTable days={days} />
        </Card>
      ) : (
        <div className="grid gap-(--stack-gap) md:grid-cols-[repeat(2,minmax(0,1fr))]">
          {order.map((id, i) => {
            const big = featured && i === 0;
            const rest = featured ? order.length - 1 : order.length;
            const oddLast = rest % 2 === 1 && i === order.length - 1;
            const height = id === "soreness" ? 300 : big ? 260 : 190;
            return (
              <Card key={id} className={big || oddLast ? "md:col-span-2" : ""}>
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
                  <h3 className="text-sm font-semibold">{META[id].title}</h3>
                  <span className="text-xs text-faint">{META[id].note(days)}</span>
                </div>
                <div style={{ height }}>
                  <ResponsiveContainer width="100%" height="100%">
                    {renderChart(id, rows, days, !reduced)}
                  </ResponsiveContainer>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}

function TrendTable({ days }: { days: DayEvaluation[] }) {
  const th = "py-2 pr-3 font-medium whitespace-nowrap";
  return (
    <div className="max-h-[520px] overflow-auto">
      <table className="w-full text-left text-sm">
        <thead className="sticky top-0 bg-surface text-xs text-muted">
          <tr>
            <th className={th}>Date</th>
            <th className={`${th} text-right`}>Load</th>
            <th className={`${th} text-right`}>ACWR</th>
            <th className={`${th} text-right`}>Sleep</th>
            <th className={`${th} text-right`}>RHR</th>
            {JOINTS.map((j) => (
              <th key={j} className={`${th} text-right`}>
                {JOINT_LABELS[j]}
              </th>
            ))}
            <th className={th}>Status</th>
          </tr>
        </thead>
        <tbody className="font-num tabular-nums">
          {[...days].reverse().map((d) => (
            <tr key={d.date} className="border-t border-line">
              <td className="py-2 pr-3 whitespace-nowrap font-sans">{shortLabel(d.date)}</td>
              <td className="py-2 pr-3 text-right">{d.sessionLoad}</td>
              <td className="py-2 pr-3 text-right">{d.acwr?.toFixed(2) ?? "—"}</td>
              <td className="py-2 pr-3 text-right">{d.checkIn ? `${d.checkIn.sleepHours} h` : "—"}</td>
              <td className="py-2 pr-3 text-right">{d.checkIn?.restingHr ?? "—"}</td>
              {JOINTS.map((j) => (
                <td key={j} className="py-2 pr-3 text-right">
                  {d.checkIn ? d.checkIn.soreness[j] : "—"}
                </td>
              ))}
              <td className="py-2 font-sans">{d.checkIn ? <StatusPill status={d.status} size="sm" /> : <span className="text-faint">No check-in</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
