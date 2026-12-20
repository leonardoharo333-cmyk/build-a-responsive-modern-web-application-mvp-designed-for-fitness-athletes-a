"use client";

import { useEffect, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { dismissMilestone, milestoneFor, readDismissed, type Milestone } from "@/lib/milestones";
import { todayISO } from "@/lib/dates";
import type { CheckIn } from "@/lib/types";
import { useCheckIns } from "@/lib/storage";
import { useDashboard } from "@/lib/useDashboard";

/** Calm, dismissible milestone note. Renders nothing in content-safe mode (Yellow/Red/Rest-Day Permission). */
export function StreakMilestone({ checkIns, contentSafe, compact = false }: { checkIns: CheckIn[]; contentSafe: boolean; compact?: boolean }) {
  const [m, setM] = useState<Milestone | null>(null);
  useEffect(() => setM(milestoneFor(checkIns, todayISO(), contentSafe, readDismissed())), [checkIns, contentSafe]);
  if (!m) return null;
  return (
    <aside
      role="status"
      aria-label="Check-in milestone"
      data-testid="streak-milestone"
      className={`flex items-start gap-3 rounded-card border border-sage/40 bg-surface ${compact ? "px-3 py-2" : "p-(--card-pad)"} print:hidden`}
    >
      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-sage" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{m.title}</p>
        {!compact && <p className="mt-0.5 text-sm text-muted">{m.body}</p>}
      </div>
      <button
        onClick={() => {
          dismissMilestone(m.key);
          setM(null);
        }}
        aria-label="Dismiss milestone"
        className="rounded-lg p-1 text-faint hover:text-fg"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </aside>
  );
}

/** For pages outside the dashboard (/login): reads the same device/guest store and content-safe rule. */
export function StreakMilestoneFromStore({ compact = true }: { compact?: boolean }) {
  const model = useDashboard();
  const { checkIns } = useCheckIns();
  if (!model.ready || !model.data || !checkIns) return null;
  return <StreakMilestone checkIns={checkIns} contentSafe={model.contentSafe} compact={compact} />;
}
