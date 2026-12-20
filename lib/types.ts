// ---------- Check-in schema (persisted) ----------

export type Modality = "strength" | "cardio_plyo" | "mobility" | "rest";

export type Fueling = "fueled_well" | "slightly_under" | "running_on_empty";

export type JointKey = "knees" | "achilles" | "shins" | "shoulders" | "lowerBack";

export type IllnessSymptom = "sore_throat" | "congestion" | "chills" | "unusual_fatigue";

export type Soreness = Record<JointKey, number>; // 0–5 each

export interface CheckIn {
  id: string;
  /** Local calendar date, YYYY-MM-DD. One check-in per date (upserted). */
  date: string;
  durationMin: number;
  /** Session RPE 1–10 (ignored when duration is 0). */
  rpe: number;
  modality: Modality;
  sleepHours: number;
  /** 1–5 */
  sleepQuality: number;
  /** Morning resting heart rate in bpm, optional. */
  restingHr: number | null;
  /** Mood / motivation 1–5 */
  mood: number;
  soreness: Soreness;
  fueling: Fueling;
  restDayGuilt: boolean;
  illness: IllnessSymptom[];
  createdAt: string;
  /** Where sleepHours came from. Missing = typed in by hand. */
  sleepSource?: ValueSource;
  /** Where restingHr came from. Missing = typed in by hand. */
  restingHrSource?: ValueSource;
  /** Wearable that supplied a prefilled value, if any. */
  wearableProvider?: WearableProvider | null;
}

/** "wearable_overridden": prefilled from a wearable, then edited by the user (the user's number wins). */
export type ValueSource = "manual" | "wearable" | "wearable_overridden";
export type WearableProvider = "oura" | "whoop" | "apple_health" | "manual_import";

export interface Settings {
  /** Manually switch on Content-Safe / Rest-Day Permission mode regardless of status. */
  restDayPermission: boolean;
  /** Selected Creator / Athlete vibe (see lib/personas.ts). */
  vibe: "editorial" | "iron" | "road";
  /** Shift to the vibe's calmer palette when today's status is Yellow or Red. */
  softenOnAlert: boolean;
}

// ---------- Engine output ----------

export type ReadinessStatus = "green" | "yellow" | "red";

export type FlagId = "fatigue_burnout" | "overuse_injury" | "low_energy" | "mental_strain" | "illness";

export interface Flag {
  id: FlagId;
  title: string;
  /** Plain-English summary of what we noticed. */
  summary: string;
  /** The exact rule conditions that fired. */
  reasons: string[];
  /** Supportive next step. */
  suggestion: string;
}

export interface Deduction {
  label: string;
  points: number;
}

export interface TrainingAdjustment {
  headline: string;
  details: string[];
}

export interface DayEvaluation {
  date: string;
  checkIn: CheckIn | null;
  sessionLoad: number;
  /** Mean daily load over the last 7 days. */
  acuteLoad: number;
  /** Mean daily load over the last 28 days (or available history). */
  chronicLoad: number;
  /** null until there are at least 7 days of history. */
  acwr: number | null;
  historyDays: number;
  rhrBaseline: number | null;
  rhrElevated: boolean;
  score: number;
  deductions: Deduction[];
  status: ReadinessStatus;
  statusReasons: string[];
  flags: Flag[];
  adjustment: TrainingAdjustment;
}
