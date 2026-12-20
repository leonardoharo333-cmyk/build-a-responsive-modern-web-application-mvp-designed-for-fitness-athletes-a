"use client";

import { LifeBuoy, ShieldAlert } from "lucide-react";
import { openSupport } from "@/lib/ui/support";

/** Shown at the top of every peer thread. Rooms are peers sharing experience, never clinical care. */
export function CrisisBanner() {
  return (
    <aside role="note" data-testid="crisis-banner" className="rounded-card border border-coral/40 bg-surface-2 p-3 text-sm">
      <p className="flex items-start gap-2">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-coral" aria-hidden />
        <span>
          <strong>Peers, not clinicians.</strong> If you&apos;re in crisis, thinking about harming yourself, or have chest pain, fainting or trouble
          breathing, contact your local emergency number or crisis line now. For pain, injury, illness or eating concerns, see a doctor, physio or
          dietitian.
        </span>
      </p>
      <button type="button" onClick={openSupport} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs text-muted hover:text-fg">
        <LifeBuoy className="h-3.5 w-3.5" aria-hidden />
        Support &amp; resources
      </button>
    </aside>
  );
}
