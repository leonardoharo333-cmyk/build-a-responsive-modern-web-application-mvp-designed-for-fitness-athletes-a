"use client";

import { useMemo } from "react";
import { addDays, todayISO } from "./dates";
import { PERSONAS, type Persona } from "./personas";
import { checkInStreak, evaluateDay, evaluateRange } from "./readiness";
import { useCheckIns, useSettings } from "./storage";
import type { DayEvaluation, Settings } from "./types";

export interface DashboardModel {
  /** false until hydrated from localStorage. */
  ready: boolean;
  persona: Persona;
  settings: Settings;
  data: null | {
    hasToday: boolean;
    current: DayEvaluation;
    trend: DayEvaluation[];
    streak: number;
    week: { checkIns: number; sessions: number; minutes: number; load: number };
  };
  /**
   * SAFETY LOCKOUT: Yellow/Red (or manual Rest-Day Permission) always turns on content-safe
   * mode and hides every streak/progress counter, whatever the vibe or soften setting.
   */
  contentSafe: boolean;
  /** Calmer palette: "Soften on Red/Yellow" is on and today's status isn't Green. */
  soft: boolean;
}

export function useDashboard(): DashboardModel {
  const { checkIns } = useCheckIns();
  const { settings } = useSettings();

  const data = useMemo(() => {
    if (!checkIns?.length) return null;
    const today = todayISO();
    const hasToday = checkIns.some((c) => c.date === today);
    const focusDate = hasToday ? today : checkIns[checkIns.length - 1].date;
    const weekStart = addDays(today, -6);
    const week = checkIns.filter((c) => c.date >= weekStart && c.date <= today);
    return {
      hasToday,
      current: evaluateDay(checkIns, focusDate),
      trend: evaluateRange(checkIns, today, 14),
      streak: checkInStreak(checkIns, today),
      week: {
        checkIns: week.length,
        sessions: week.filter((c) => c.durationMin > 0).length,
        minutes: week.reduce((a, c) => a + c.durationMin, 0),
        load: week.reduce((a, c) => a + c.durationMin * c.rpe, 0),
      },
    };
  }, [checkIns]);

  const alert = data ? data.current.status !== "green" : false;
  return {
    ready: checkIns !== null,
    persona: PERSONAS[settings.vibe],
    settings,
    data,
    contentSafe: settings.restDayPermission || alert,
    soft: settings.softenOnAlert && alert,
  };
}
