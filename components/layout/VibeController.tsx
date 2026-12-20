"use client";

import { useEffect } from "react";
import { useDashboard } from "@/lib/useDashboard";
import { cacheUiState } from "@/lib/storage";

/** Keeps <html data-vibe / data-soft> in sync with settings and today's status. Renders nothing. */
export function VibeController() {
  const { ready, settings, soft } = useDashboard();
  useEffect(() => {
    if (!ready) return;
    const el = document.documentElement;
    el.setAttribute("data-vibe", settings.vibe);
    if (soft) el.setAttribute("data-soft", "true");
    else el.removeAttribute("data-soft");
    cacheUiState({ soft });
  }, [ready, settings.vibe, soft]);
  return null;
}
