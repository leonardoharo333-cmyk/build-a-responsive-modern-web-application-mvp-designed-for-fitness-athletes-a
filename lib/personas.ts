/**
 * Creator / Athlete "Vibes".
 *
 * Single source of truth for each vibe's palette, type, shape, copy tone and layout
 * priorities. The CSS custom properties are generated from this file (lib/themeCss.ts),
 * so colors here are what ships. Every palette is contrast-checked by
 * scripts/check-contrast.ts; the chart series are CVD-validated per surface.
 *
 * Vibes change presentation only. They never alter readiness rules, flags, or the
 * safety lockouts (Yellow/Red always pauses streaks and shows content-safe mode).
 */
import type { ReadinessStatus } from "./types";

export type PersonaId = "editorial" | "iron" | "road";
export type CheckInSection = "load" | "recovery" | "soreness" | "fueling";
export type ChartId = "load" | "readiness" | "sleep" | "rhr" | "soreness";

export interface ThemeTokens {
  scheme: "light" | "dark";
  ink: string; // page background
  surface: string; // cards
  surface2: string; // insets / inputs
  line: string;
  fg: string;
  muted: string;
  faint: string;
  sage: string; // status: ready
  amber: string; // status: adjust
  coral: string; // status: recovery priority
  accent: string; // primary actions
  onAccent: string;
  /** Chart series 1–5, validated against `surface`. */
  series: [string, string, string, string, string];
}

export interface Persona {
  id: PersonaId;
  name: string;
  tagline: string;
  tokens: ThemeTokens;
  /** Calmer variant used when "Soften on Red/Yellow" is on and status isn't Green. */
  soft: ThemeTokens;
  fonts: { display: string; body: string; numeric: string };
  shape: { radius: string; pad: string; gap: string };
  checkInOrder: CheckInSection[];
  chartOrder: ChartId[];
  copy: {
    kicker: string;
    hero: Record<ReadinessStatus, string>;
    adjustmentLabel: string;
    flagsTitle: string;
    flagsSubtitle: string;
    flagsEmpty: string;
    counterLabel: string;
    pausedTitle: string;
    pausedBody: string;
    contentTitleSafe: string;
    contentTitleOpen: string;
    contentIdeasSafe: string[];
    contentIdeasOpen: string[];
    checkInTitle: string;
    checkInIntro: string;
  };
}

const SERIF = 'ui-serif, "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, Cambria, "Times New Roman", serif';
const SANS = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const MONO = 'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, "Liberation Mono", monospace';

// Light-surface chart series: darker steps of the reference hues so all clear 3:1 on paper/white.
const LIGHT_SERIES: ThemeTokens["series"] = ["#1f6fcf", "#c4561d", "#00846a", "#996a00", "#c03a76"];
const DARK_SERIES: ThemeTokens["series"] = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b"];

export const PERSONAS: Record<PersonaId, Persona> = {
  editorial: {
    id: "editorial",
    name: "Editorial Studio",
    tagline: "Warm paper, refined type, shoot-safe planning.",
    tokens: {
      scheme: "light",
      ink: "#f4efe6",
      surface: "#fbf8f2",
      surface2: "#f1ebe1",
      line: "#e1d7c7",
      fg: "#2b241c",
      muted: "#5f554a",
      faint: "#6e6357",
      sage: "#3b6e4c",
      amber: "#85600f",
      coral: "#a3482f",
      accent: "#2b241c",
      onAccent: "#fbf8f2",
      series: LIGHT_SERIES,
    },
    soft: {
      scheme: "light",
      ink: "#f2efea",
      surface: "#f9f7f3",
      surface2: "#efebe4",
      line: "#e0d9ce",
      fg: "#38322b",
      muted: "#5f5850",
      faint: "#6c655c",
      sage: "#3f6952",
      amber: "#7a6230",
      coral: "#8e5646",
      accent: "#3f6952",
      onAccent: "#f9f7f3",
      series: LIGHT_SERIES,
    },
    fonts: { display: SERIF, body: SANS, numeric: SERIF },
    shape: { radius: "6px", pad: "2rem", gap: "1.75rem" },
    checkInOrder: ["recovery", "fueling", "load", "soreness"],
    chartOrder: ["readiness", "sleep", "soreness", "load"],
    copy: {
      kicker: "The daily edit",
      hero: {
        green: "You're well rested. Today can carry a full session.",
        yellow: "A softer frame today. Keep the work, lower the volume.",
        red: "Today is a recovery story. Let the body lead.",
      },
      adjustmentLabel: "Today's direction",
      flagsTitle: "Notes from your check-ins",
      flagsSubtitle: "Patterns worth reading slowly. Signals, never diagnoses.",
      flagsEmpty: "Nothing to note. The story is steady.",
      counterLabel: "check-ins this week",
      pausedTitle: "Counters off",
      pausedBody: "Nothing to keep up with today. Restraint is part of the work.",
      contentTitleSafe: "Shoot-safe plan",
      contentTitleOpen: "Shoot-day plan",
      contentIdeasSafe: [
        "Flat-lay of your recovery kit in window light",
        "A slow mobility sequence. No max lifts on camera",
        "Voice-over on archive footage. No new shoot needed",
        "Kitchen story: fueling for a demanding week",
        "Seated Q&A with your audience's real questions",
      ],
      contentIdeasOpen: [
        "Film after your working sets, not during them",
        "Batch-shoot B-roll at warm-up intensity",
        "Cap the shoot to your planned session, no extra 'takes' sets",
      ],
      checkInTitle: "Today's check-in",
      checkInIntro: "Start with how you slept and how you feel. About 45 seconds.",
    },
  },

  iron: {
    id: "iron",
    name: "Iron & Chalk",
    tagline: "High-contrast graphite. Load and ACWR up front.",
    tokens: {
      scheme: "dark",
      ink: "#0a0a0b",
      surface: "#141416",
      surface2: "#1d1d20",
      line: "#2e2e33",
      fg: "#f5f5f4",
      muted: "#b0b0aa",
      faint: "#94948e",
      sage: "#93d3a6",
      amber: "#f2c46d",
      coral: "#f3a08a",
      accent: "#f5f5f4",
      onAccent: "#0a0a0b",
      series: DARK_SERIES,
    },
    soft: {
      scheme: "dark",
      ink: "#101214",
      surface: "#171a1d",
      surface2: "#1f2327",
      line: "#2c3237",
      fg: "#e6e8e9",
      muted: "#a9b0b4",
      faint: "#929a9f",
      sage: "#a7c7b0",
      amber: "#d8c193",
      coral: "#d6ab9e",
      accent: "#a7c7b0",
      onAccent: "#101214",
      series: DARK_SERIES,
    },
    fonts: { display: SANS, body: SANS, numeric: MONO },
    shape: { radius: "4px", pad: "1rem", gap: "0.75rem" },
    checkInOrder: ["load", "soreness", "recovery", "fueling"],
    chartOrder: ["load", "readiness", "soreness", "sleep"],
    copy: {
      kicker: "Load report",
      hero: {
        green: "Cleared for heavy work.",
        yellow: "Submaximal day. Cap at RPE 6.",
        red: "Deload today.",
      },
      adjustmentLabel: "Today's call",
      flagsTitle: "Flags",
      flagsSubtitle: "Rule hits from your logs. Open one for the reasoning.",
      flagsEmpty: "No flags. Load and recovery are in balance.",
      counterLabel: "sessions logged this week",
      pausedTitle: "Counters paused",
      pausedBody: "A deload is programmed work. Nothing to chase today.",
      contentTitleSafe: "Content without max effort",
      contentTitleOpen: "Content today",
      contentIdeasSafe: [
        "Technique breakdown filmed at RPE ≤ 6",
        "Programming explainer: why deloads build strength",
        "Form-check Q&A from your followers' clips",
        "Warm-up and mobility routine walkthrough",
      ],
      contentIdeasOpen: ["Film top sets only after the session's main work is done"],
      checkInTitle: "Log today",
      checkInIntro: "Session first, then tissues and recovery. Under a minute.",
    },
  },

  road: {
    id: "road",
    name: "Road & Miles",
    tagline: "Clean daylight. Sleep, resting HR and pacing first.",
    tokens: {
      scheme: "light",
      ink: "#edf1f5",
      surface: "#ffffff",
      surface2: "#f4f7fa",
      line: "#d9e1e9",
      fg: "#0f1c2b",
      muted: "#475669",
      faint: "#56657a",
      sage: "#2c7049",
      amber: "#845600",
      coral: "#ae412b",
      accent: "#1d5fa8",
      onAccent: "#ffffff",
      series: LIGHT_SERIES,
    },
    soft: {
      scheme: "light",
      ink: "#eef2f0",
      surface: "#fbfcfb",
      surface2: "#f1f5f2",
      line: "#d8e0db",
      fg: "#1d2a33",
      muted: "#4b5a62",
      faint: "#56646b",
      sage: "#3f6f55",
      amber: "#735f2e",
      coral: "#8d5848",
      accent: "#3f6f55",
      onAccent: "#fbfcfb",
      series: LIGHT_SERIES,
    },
    fonts: { display: SANS, body: SANS, numeric: SANS },
    shape: { radius: "16px", pad: "1.25rem", gap: "1.25rem" },
    checkInOrder: ["recovery", "load", "soreness", "fueling"],
    chartOrder: ["sleep", "rhr", "readiness", "load", "soreness"],
    copy: {
      kicker: "Pacing check",
      hero: {
        green: "Recovered. Run your plan.",
        yellow: "Ease the pace. Keep it conversational.",
        red: "Recovery miles only, or a full rest day.",
      },
      adjustmentLabel: "Pace today",
      flagsTitle: "Early-warning flags",
      flagsSubtitle: "Patterns from your sleep, HR and load. Signals, not diagnoses.",
      flagsEmpty: "No early-warning patterns. Steady as she goes.",
      counterLabel: "check-ins in a row",
      pausedTitle: "Streak paused",
      pausedBody: "Recovery days are part of the training block. Nothing to keep alive today.",
      contentTitleSafe: "Easy-day content",
      contentTitleOpen: "Content today",
      contentIdeasSafe: [
        "Easy walk with an audio diary",
        "Gear or shoe-rotation review",
        "Your sleep and recovery routine",
        "Training-block recap from your log",
      ],
      contentIdeasOpen: ["Film the warm-up and cool-down, then run the session for yourself"],
      checkInTitle: "Morning check-in",
      checkInIntro: "Sleep and resting HR first, while they're fresh. About 45 seconds.",
    },
  },
};

export const PERSONA_IDS = Object.keys(PERSONAS) as PersonaId[];
export const DEFAULT_PERSONA: PersonaId = "iron";

export function isPersonaId(v: unknown): v is PersonaId {
  return typeof v === "string" && v in PERSONAS;
}
