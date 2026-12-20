"use client";

import { HeartHandshake, LifeBuoy, Route } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { CLINICIAN_LINE, SUGGESTION_DISCLAIMER, suggestRelief, suggestSession } from "@/lib/suggestions";
import { openSupport } from "@/lib/ui/support";
import type { DayEvaluation } from "@/lib/types";

/** Suggested Session & Relief: read-only view of lib/suggestions.ts for one evaluated day. */
export function SuggestedSession({ ev, restDayPermission, preview = false }: { ev: DayEvaluation; restDayPermission: boolean; preview?: boolean }) {
  const s = suggestSession(ev, restDayPermission);
  const relief = suggestRelief(ev, restDayPermission);
  const anySevere = relief.some((b) => b.seeSomeone);
  return (
    <Card className="print:break-inside-avoid">
      <div data-testid="suggested-session" data-kind={s.kind}>
        <CardHeader
          title={preview ? "If you saved now: suggested session & relief" : "Suggested session & relief"}
          subtitle={s.why}
          icon={<Route className="h-5 w-5" />}
        />
        <p className="font-display text-lg font-semibold tracking-tight">{s.title}</p>
        {s.rpeCap !== null && s.rpeCap > 0 && <p className="text-xs text-faint">Effort cap today: {s.rpeCap}/10</p>}
        <ul className="mt-2 space-y-1.5 text-sm">
          {s.items.map((i) => (
            <li key={i.text} className="flex gap-2">
              <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-faint" />
              <span>{i.text}</span>
            </li>
          ))}
        </ul>

        {relief.length > 0 && (
          <div className="mt-5 space-y-3" data-testid="relief">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <HeartHandshake className="h-4 w-4 text-sage" aria-hidden />
              Gentle relief for sore areas
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {relief.map((b) => (
                <div key={b.joint} className="rounded-xl border border-line bg-surface-2 p-3" data-testid={`relief-${b.joint}`}>
                  <p className="text-sm font-semibold">
                    {b.label} <span className="font-normal text-faint">· {b.level}/5</span>
                  </p>
                  <ul className="mt-1.5 space-y-1 text-sm">
                    {b.moves.map((m) => (
                      <li key={m.name}>
                        <span className="font-medium">{m.name}.</span> <span className="text-muted">{m.how}</span>
                      </li>
                    ))}
                  </ul>
                  {b.swap && <p className="mt-2 text-xs text-muted">{b.swap}</p>}
                </div>
              ))}
            </div>
            {anySevere && <p className="text-sm text-muted">{CLINICIAN_LINE}</p>}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-faint">
          <p className="max-w-prose">{SUGGESTION_DISCLAIMER}</p>
          <button type="button" onClick={openSupport} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-muted hover:text-fg print:hidden">
            <LifeBuoy className="h-3.5 w-3.5" aria-hidden />
            Support &amp; resources
          </button>
        </div>
      </div>
    </Card>
  );
}
