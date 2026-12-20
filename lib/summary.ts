/**
 * Coach / clinician summary: plain rows + aggregates + CSV. Pure, so it's unit-tested.
 * Reports what was logged and what the rules flagged; it makes no diagnosis.
 */
import { evaluateRange, ILLNESS_LABELS, JOINT_LABELS, STATUS_META } from "./readiness";
import type { CheckIn, DayEvaluation, FlagId, JointKey } from "./types";

export interface SummaryRow {
  date: string;
  logged: boolean;
  status: string;
  score: number | null;
  load: number;
  acwr: number | null;
  sleepHours: number | null;
  sleepQuality: number | null;
  restingHr: number | null;
  mood: number | null;
  maxSoreness: string;
  fueling: string;
  illness: string;
  flags: string;
}

export interface Summary {
  start: string;
  end: string;
  days: number;
  rows: SummaryRow[];
  logged: number;
  statusCounts: Record<"green" | "yellow" | "red", number>;
  flagCounts: { id: FlagId; title: string; days: number }[];
  avgSleep: number | null;
  totalLoad: number;
  latest: DayEvaluation | null;
}

const FUEL: Record<CheckIn["fueling"], string> = {
  fueled_well: "Fueled well",
  slightly_under: "Slightly under",
  running_on_empty: "Running on empty",
};

const round1 = (n: number) => Math.round(n * 10) / 10;

export function buildSummary(checkIns: CheckIn[], end: string, days: number): Summary {
  const evals = evaluateRange(checkIns, end, days);
  const rows: SummaryRow[] = evals.map((e) => {
    const c = e.checkIn;
    if (!c) {
      return { date: e.date, logged: false, status: "", score: null, load: 0, acwr: e.acwr, sleepHours: null, sleepQuality: null, restingHr: null, mood: null, maxSoreness: "", fueling: "", illness: "", flags: "" };
    }
    const sore = (Object.entries(c.soreness) as [JointKey, number][]).sort((a, b) => b[1] - a[1])[0];
    return {
      date: e.date,
      logged: true,
      status: STATUS_META[e.status].label,
      score: e.score,
      load: e.sessionLoad,
      acwr: e.acwr,
      sleepHours: c.sleepHours,
      sleepQuality: c.sleepQuality,
      restingHr: c.restingHr,
      mood: c.mood,
      maxSoreness: sore && sore[1] > 0 ? `${JOINT_LABELS[sore[0]]} ${sore[1]}/5` : "None",
      fueling: FUEL[c.fueling],
      illness: c.illness.map((i) => ILLNESS_LABELS[i]).join("; "),
      flags: e.flags.map((f) => f.title).join("; "),
    };
  });

  const loggedEvals = evals.filter((e) => e.checkIn);
  const statusCounts = { green: 0, yellow: 0, red: 0 };
  const flagMap = new Map<FlagId, { id: FlagId; title: string; days: number }>();
  for (const e of loggedEvals) {
    statusCounts[e.status]++;
    for (const f of e.flags) {
      const cur = flagMap.get(f.id) ?? { id: f.id, title: f.title, days: 0 };
      cur.days++;
      flagMap.set(f.id, cur);
    }
  }
  const sleeps = loggedEvals.map((e) => e.checkIn!.sleepHours);
  return {
    start: evals[0]?.date ?? end,
    end,
    days,
    rows,
    logged: loggedEvals.length,
    statusCounts,
    flagCounts: [...flagMap.values()].sort((a, b) => b.days - a.days),
    avgSleep: sleeps.length ? round1(sleeps.reduce((a, b) => a + b, 0) / sleeps.length) : null,
    totalLoad: loggedEvals.reduce((a, e) => a + e.sessionLoad, 0),
    latest: loggedEvals.at(-1) ?? null,
  };
}

const COLUMNS: [keyof SummaryRow, string][] = [
  ["date", "Date"],
  ["status", "Status"],
  ["score", "Readiness score"],
  ["load", "Session load (AU)"],
  ["acwr", "ACWR"],
  ["sleepHours", "Sleep (h)"],
  ["sleepQuality", "Sleep quality (1-5)"],
  ["restingHr", "Resting HR"],
  ["mood", "Mood (1-5)"],
  ["maxSoreness", "Highest soreness"],
  ["fueling", "Fueling"],
  ["illness", "Illness symptoms"],
  ["flags", "Flags"],
];

/** RFC 4180 CSV; cells starting with = + - @ are prefixed so spreadsheets don't run them as formulas. */
export function summaryCsv(s: Summary): string {
  const cell = (v: unknown) => {
    let t = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
    return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const lines = [COLUMNS.map(([, h]) => h).join(",")];
  for (const r of s.rows) lines.push(COLUMNS.map(([k]) => cell(r.logged || k === "date" ? r[k] : "")).join(","));
  return lines.join("\r\n") + "\r\n";
}
