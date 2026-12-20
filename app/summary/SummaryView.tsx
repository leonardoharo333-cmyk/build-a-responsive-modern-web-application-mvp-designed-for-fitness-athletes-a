"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Download, Printer } from "lucide-react";
import { FREE_HISTORY_DAYS, PAID_HISTORY_OPTIONS, historyDaysFor } from "@/lib/entitlement";
import { buildSummary, summaryCsv } from "@/lib/summary";
import { longLabel, todayISO } from "@/lib/dates";
import { useStore } from "@/lib/storage";

const btn = "inline-flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-sm font-medium hover:bg-surface-2";

export function SummaryView() {
  const { checkIns, entitlement } = useStore();
  const [requested, setRequested] = useState(28);
  const [athlete, setAthlete] = useState("");
  const days = historyDaysFor(entitlement, requested);
  const full = entitlement.features.fullExport;
  const today = todayISO();
  const s = useMemo(() => (checkIns ? buildSummary(checkIns, today, days) : null), [checkIns, today, days]);

  if (!s) return <div className="h-96 animate-pulse rounded-card bg-surface" aria-busy="true" aria-label="Loading" />;

  const csv = () => {
    const url = URL.createObjectURL(new Blob([summaryCsv(s)], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: `steady-summary-${s.start}-to-${s.end}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <h1 className="font-display text-3xl tracking-tight">Coach / clinician summary</h1>
          <p className="mt-1 text-sm text-muted">A plain record of what you logged and what the rules flagged, ready to print or share.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="radiogroup" aria-label="Summary length" className="flex rounded-lg border border-line bg-surface-2 p-0.5">
            {PAID_HISTORY_OPTIONS.map((d) => {
              const ok = full || d === FREE_HISTORY_DAYS;
              return (
                <button
                  key={d}
                  role="radio"
                  aria-checked={days === d}
                  aria-disabled={!ok}
                  onClick={() => ok && setRequested(d)}
                  className={`rounded-md px-2.5 py-1 text-xs ${days === d ? "bg-surface font-semibold shadow-sm" : ok ? "text-muted" : "cursor-default text-faint"}`}
                >
                  {d} days
                </button>
              );
            })}
          </div>
          <button className={btn} onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden />
            Print / save PDF
          </button>
          {full && (
            <button className={btn} onClick={csv}>
              <Download className="h-4 w-4" aria-hidden />
              CSV
            </button>
          )}
        </div>
      </div>
      {!full && (
        <p className="text-xs text-faint print:hidden" data-testid="summary-note">
          Free includes a {FREE_HISTORY_DAYS}-day summary. 28- and 90-day summaries with CSV export are part of{" "}
          <Link href="/pricing" className="underline underline-offset-2">
            Plus
          </Link>
          .
        </p>
      )}

      <article className="rounded-card border border-line bg-surface p-(--card-pad) print:border-0 print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-faint">Steady · training &amp; recovery summary</p>
            <p className="mt-1 font-display text-xl">
              {longLabel(s.start)} to {longLabel(s.end)}
            </p>
          </div>
          <label className="text-sm">
            <span className="block text-xs text-faint">Athlete</span>
            <input
              value={athlete}
              onChange={(e) => setAthlete(e.target.value)}
              placeholder="Name (optional)"
              className="mt-0.5 w-48 border-b border-line bg-transparent py-1 print:placeholder:text-transparent"
            />
          </label>
        </header>

        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Stat label="Days logged" value={`${s.logged} of ${s.days}`} />
          <Stat label="Green / Yellow / Red" value={`${s.statusCounts.green} / ${s.statusCounts.yellow} / ${s.statusCounts.red}`} />
          <Stat label="Average sleep" value={s.avgSleep == null ? "–" : `${s.avgSleep} h`} />
          <Stat label="Latest ACWR" value={s.latest?.acwr == null ? "Building baseline" : s.latest.acwr.toFixed(2)} />
        </dl>

        <section className="mt-4">
          <h2 className="text-sm font-semibold">Flags raised</h2>
          {s.flagCounts.length ? (
            <ul className="mt-1 text-sm text-muted">
              {s.flagCounts.map((f) => (
                <li key={f.id}>
                  {f.title}: {f.days} day{f.days === 1 ? "" : "s"}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-muted">No flags in this period.</p>
          )}
        </section>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[52rem] text-left text-xs">
            <thead className="text-faint">
              <tr className="border-b border-line">
                {["Date", "Status", "Score", "Load", "ACWR", "Sleep", "RHR", "Mood", "Highest soreness", "Fueling", "Illness", "Flags"].map((h) => (
                  <th key={h} className="py-1.5 pr-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.rows.map((r) => (
                <tr key={r.date} className="border-b border-line/60 align-top">
                  <td className="py-1.5 pr-3 tabular-nums">{r.date}</td>
                  {r.logged ? (
                    <>
                      <td className="py-1.5 pr-3">{r.status.split(":")[0]}</td>
                      <td className="py-1.5 pr-3 tabular-nums">{r.score}</td>
                      <td className="py-1.5 pr-3 tabular-nums">{r.load}</td>
                      <td className="py-1.5 pr-3 tabular-nums">{r.acwr?.toFixed(2) ?? "–"}</td>
                      <td className="py-1.5 pr-3 tabular-nums">
                        {r.sleepHours} h · {r.sleepQuality}/5
                      </td>
                      <td className="py-1.5 pr-3 tabular-nums">{r.restingHr ?? "–"}</td>
                      <td className="py-1.5 pr-3 tabular-nums">{r.mood}/5</td>
                      <td className="py-1.5 pr-3">{r.maxSoreness}</td>
                      <td className="py-1.5 pr-3">{r.fueling}</td>
                      <td className="py-1.5 pr-3">{r.illness || "–"}</td>
                      <td className="py-1.5 pr-3">{r.flags || "–"}</td>
                    </>
                  ) : (
                    <td colSpan={11} className="py-1.5 pr-3 text-faint">
                      No check-in
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-faint">
          Generated {longLabel(today)}. Self-reported data. Flags are simple published rules (see How it works), not a diagnosis of
          overtraining syndrome, RED-S, injury, illness or any medical or mental-health condition. Session load = minutes × RPE; ACWR =
          7-day ÷ 28-day average load.
        </p>
      </article>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-surface-2 p-3 print:border print:border-line">
      <dt className="text-xs text-faint">{label}</dt>
      <dd className="mt-0.5 font-medium tabular-nums">{value}</dd>
    </div>
  );
}
