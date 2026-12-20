"use client";

import Link from "next/link";
import { ClipboardCheck, Mountain } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { DemoControls } from "@/components/dashboard/DemoControls";
import { DeloadPlanner } from "@/components/dashboard/DeloadPlanner";
import { PlanBar } from "@/components/dashboard/PlanBar";
import { SceneBanner } from "@/components/dashboard/SceneBanner";
import { StreakMilestone } from "@/components/dashboard/StreakMilestone";
import { SuggestedSession } from "@/components/dashboard/SuggestedSession";
import { pickScene } from "@/lib/imagery";
import { EditorialDashboard } from "@/components/dashboard/vibes/EditorialDashboard";
import { IronDashboard } from "@/components/dashboard/vibes/IronDashboard";
import { RoadDashboard } from "@/components/dashboard/vibes/RoadDashboard";
import type { VibeLayoutProps } from "@/components/dashboard/vibes/types";
import type { PersonaId } from "@/lib/personas";
import { useCheckIns, useSettings } from "@/lib/storage";
import { useDashboard } from "@/lib/useDashboard";

const LAYOUTS: Record<PersonaId, (p: VibeLayoutProps) => React.ReactElement> = {
  editorial: EditorialDashboard,
  iron: IronDashboard,
  road: RoadDashboard,
};

export default function DashboardPage() {
  const model = useDashboard();
  const { checkIns } = useCheckIns();
  const { update } = useSettings();

  // Server render and first client render both show this skeleton (no localStorage yet),
  // so persona-specific markup never has to match server HTML.
  if (!model.ready) {
    return (
      <div className="space-y-5" aria-busy="true" aria-label="Loading">
        <div className="h-64 animate-pulse rounded-card bg-surface" />
        <div className="h-40 animate-pulse rounded-card bg-surface" />
      </div>
    );
  }

  if (!model.data) {
    return (
      <div className="space-y-4">
      <PlanBar model={model} showWindow={false} />
      <Card className="mx-auto max-w-xl py-10 text-center">
        <Mountain className="mx-auto h-10 w-10 text-fg" aria-hidden />
        <h1 className="mt-4 font-display text-3xl tracking-tight">Train hard. Recover on purpose.</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">
          A one-minute daily check-in turns your training load, sleep, soreness and fueling into a plain-English readiness
          status, with the reasoning shown.
        </p>
        <div className="mt-6 flex flex-col items-center gap-3">
          <Link href="/check-in" className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-on-accent hover:opacity-90">
            <ClipboardCheck className="h-4 w-4" aria-hidden />
            Start today&apos;s check-in
          </Link>
          {model.mode === "demo" && <DemoControls hasData={false} />}
        </div>
      </Card>
      </div>
    );
  }

  const Layout = LAYOUTS[model.persona.id];
  return (
    <div className="space-y-4">
      <PlanBar model={model} />
      <div className="flex flex-wrap items-center justify-end gap-2">
        {model.mode === "demo" && <DemoControls hasData />}
        <Link href="/check-in" className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-on-accent hover:opacity-90">
          <ClipboardCheck className="h-4 w-4" aria-hidden />
          {model.data.hasToday ? "Edit check-in" : "Check in"}
        </Link>
      </div>
      {checkIns && <StreakMilestone checkIns={checkIns} contentSafe={model.contentSafe} />}
      <SceneBanner vibe={model.persona.id} scene={pickScene(model.data.current, model.settings.restDayPermission)} priority />
      <Layout model={{ ...model, data: model.data }} onRestDayPermission={(v) => update({ restDayPermission: v })} />
      {model.data.hasToday && <SuggestedSession ev={model.data.current} restDayPermission={model.settings.restDayPermission} />}
      {model.contentSafe && (
        <DeloadPlanner ev={model.data.current} persona={model.persona.id} enabled={model.entitlement.features.contentPlanner} />
      )}
    </div>
  );
}
