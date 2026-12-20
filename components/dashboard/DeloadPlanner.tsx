"use client";

import Link from "next/link";
import { CalendarRange, Copy } from "lucide-react";
import { useState } from "react";
import { Card, CardHeader } from "@/components/ui/Card";
import { deloadPlan } from "@/lib/deload";
import type { PersonaId } from "@/lib/personas";
import type { DayEvaluation } from "@/lib/types";

/**
 * Paid/trial: a 3-day content-safe deload plan. Free users keep the content-safe banner
 * and its ideas (that's safety framing); they see one quiet line about the planner, never a
 * blurred preview.
 */
export function DeloadPlanner({ ev, persona, enabled }: { ev: DayEvaluation; persona: PersonaId; enabled: boolean }) {
  const [copied, setCopied] = useState<number | null>(null);
  if (!enabled) {
    return (
      <p className="text-xs text-faint" data-testid="deload-upsell">
        Planning content around an easier stretch? Plus includes a 3-day deload content planner.{" "}
        <Link href="/pricing" className="underline underline-offset-2 hover:text-muted">
          How Plus works
        </Link>
      </p>
    );
  }
  const plan = deloadPlan(ev, persona);
  return (
    <Card>
      <CardHeader
        title="Deload content plan"
        subtitle="Three days of posts that don't need a hard session on camera. Training follows your check-ins, not this list."
        icon={<CalendarRange className="h-5 w-5" />}
      />
      <ol className="grid gap-3 md:grid-cols-3">
        {plan.map((d, i) => (
          <li key={d.label} className="rounded-xl border border-line bg-surface-2 p-3 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-faint">{d.label}</p>
            <p className="mt-1 text-muted">
              <span className="text-fg">Training:</span> {d.training}
            </p>
            <p className="mt-1 text-muted">
              <span className="text-fg">Post:</span> {d.post}
            </p>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(d.captionStarter).then(() => setCopied(i));
              }}
              className="mt-2 inline-flex items-center gap-1 text-xs text-muted hover:text-fg"
            >
              <Copy className="h-3 w-3" aria-hidden />
              {copied === i ? "Copied" : `Caption: “${d.captionStarter}”`}
            </button>
          </li>
        ))}
      </ol>
    </Card>
  );
}
