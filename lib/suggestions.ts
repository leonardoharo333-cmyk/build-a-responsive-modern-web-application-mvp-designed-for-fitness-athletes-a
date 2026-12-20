/**
 * Suggested Session & Relief. Pure functions over the engine's output (lib/readiness.ts is
 * only read, never changed).
 *
 * Hard rules, enforced in code and by tests/suggestions.test.ts:
 * - Red status, the illness flag, any illness symptom, or Rest-Day Permission means rest,
 *   hydration and gentle mobility only. No intervals, lifting, plyometrics, racing or "easy run".
 * - Yellow, or any active flag, caps the day at easy effort (RPE 5 or lower) and lower volume.
 * - Relief movements are low-impact and pain-free-range only. Every block ships with a
 *   not-medical-advice line, and a "see a clinician" line when soreness is 4 or higher.
 */
import { JOINT_LABELS } from "./readiness";
import type { DayEvaluation, FlagId, JointKey } from "./types";

export type SessionKind = "rest" | "easy" | "as_planned";
/** "hard" exists only so tests can prove it never appears where it mustn't. */
export type Intensity = "none" | "gentle" | "easy" | "planned" | "hard";

export interface SessionSuggestion {
  kind: SessionKind;
  title: string;
  why: string;
  items: { text: string; intensity: Intensity }[];
  /** Upper effort cap in RPE, or null when training as planned. */
  rpeCap: number | null;
}

export interface ReliefMove {
  name: string;
  how: string;
  /** Safe on a rest / Red / illness day. Anything false is left out on those days. */
  restSafe: boolean;
}

export interface ReliefBlock {
  joint: JointKey;
  label: string;
  level: number;
  moves: ReliefMove[];
  swap: string | null;
  seeSomeone: boolean;
}

export const SUGGESTION_DISCLAIMER =
  "General ideas, not medical advice. Move only in a pain-free range and stop if anything feels sharp, hot, swollen or gets worse.";

export const CLINICIAN_LINE =
  "Soreness at 4/5 or higher, pain that changes how you walk or move, or anything that isn't easing after a few days is worth showing to a physio, sports-medicine doctor or GP.";

const RELIEF: Record<JointKey, { moves: ReliefMove[]; swap: string }> = {
  knees: {
    moves: [
      { name: "Heel slides", how: "Lying on your back, slide one heel toward you and back, 10 slow reps a side.", restSafe: true },
      { name: "Quad sets", how: "Leg straight, tighten the thigh to press the knee down, hold 5 s, 10 reps.", restSafe: true },
      { name: "Glute bridges", how: "Feet flat, lift hips to a comfortable height, 2 × 10.", restSafe: true },
      { name: "Easy spin", how: "10–15 min on a bike with almost no resistance, if it's pain-free.", restSafe: false },
    ],
    swap: "Swap jumping, deep squats and downhill running for cycling or swimming today.",
  },
  achilles: {
    moves: [
      { name: "Ankle circles", how: "Seated, 10 slow circles each direction, each foot.", restSafe: true },
      { name: "Seated calf holds", how: "Seated, press the balls of your feet down gently, hold 30 s, 3–4 times. Mild effort only.", restSafe: true },
      { name: "Gentle calf stretch", how: "Hands on a wall, back heel down, ease in for 20–30 s. No bouncing, no hard stretching.", restSafe: true },
    ],
    swap: "Skip hills, sprints, skipping rope and plyometrics. Flat walking, cycling or the pool are kinder.",
  },
  shins: {
    moves: [
      { name: "Ankle alphabet", how: "Seated, trace the alphabet with each foot.", restSafe: true },
      { name: "Seated toe raises", how: "Heels down, lift your toes, 2 × 15 slow reps.", restSafe: true },
      { name: "Pool or bike", how: "20 min of easy no-impact cardio instead of running, only if pain-free.", restSafe: false },
    ],
    swap: "No running or jumping on hard surfaces today. Shin pain that's pinpoint or worse at night needs checking.",
  },
  shoulders: {
    moves: [
      { name: "Pendulum swings", how: "Lean on a table, let the arm hang and draw small circles, 30 s each way.", restSafe: true },
      { name: "Wall slides", how: "Forearms on a wall, slide up to a comfortable height, 10 slow reps.", restSafe: true },
      { name: "Light band pull-aparts", how: "Very light band, 2 × 12, no straining.", restSafe: false },
    ],
    swap: "Leave overhead pressing, dips, kipping and heavy pulling for another day.",
  },
  lowerBack: {
    moves: [
      { name: "Cat–camel", how: "On hands and knees, slowly round and arch your back, 10 reps.", restSafe: true },
      { name: "Knee rocks", how: "Lying on your back, knees bent, rock them side to side, 30–60 s.", restSafe: true },
      { name: "Child's pose", how: "Sit back toward your heels, arms forward, breathe for 30–60 s.", restSafe: true },
      { name: "Short walk", how: "10–20 easy minutes. Walking often eases a stiff back.", restSafe: true },
    ],
    swap: "Avoid heavy deadlifts, loaded spinal flexion and max-effort rowing today.",
  },
};

export function isRestDay(ev: DayEvaluation, restDayPermission: boolean): boolean {
  const has = (id: FlagId) => ev.flags.some((f) => f.id === id);
  return ev.status === "red" || has("illness") || (ev.checkIn?.illness.length ?? 0) > 0 || restDayPermission;
}

export function suggestSession(ev: DayEvaluation, restDayPermission = false): SessionSuggestion {
  const has = (id: FlagId) => ev.flags.some((f) => f.id === id);
  if (isRestDay(ev, restDayPermission)) {
    const ill = has("illness") || (ev.checkIn?.illness.length ?? 0) > 0;
    return {
      kind: "rest",
      title: ill ? "Rest and recover" : ev.status === "red" ? "Rest day" : "Rest day (your call)",
      why: ill
        ? "You logged signs of illness. Training through them tends to make them last longer."
        : ev.status === "red"
          ? "Today's readiness is Red. Rest is the session today."
          : "You turned on Rest-Day Permission. That counts as a full day of training.",
      items: [
        { text: "No structured training today.", intensity: "none" },
        { text: "Drink regularly through the day; add electrolytes if you're sweating or unwell.", intensity: "none" },
        { text: "Eat normal meals. Recovery needs fuel even on days off.", intensity: "none" },
        ...(ill ? [] : [{ text: "Optional: 10 minutes of gentle mobility or an easy walk, if it feels good.", intensity: "gentle" as const }]),
        { text: "Aim for an early night.", intensity: "none" },
      ],
      rpeCap: 0,
    };
  }
  const cautious = ev.status === "yellow" || ev.flags.length > 0;
  if (cautious) {
    const items: SessionSuggestion["items"] = [
      { text: "Easy aerobic work, technique or mobility. Effort 5/10 or lower, conversational pace.", intensity: "easy" },
      { text: "Cut planned volume by about a third, and skip max-effort sets and intervals.", intensity: "easy" },
    ];
    if (has("low_energy")) items.push({ text: "Eat a real meal or snack before and after. Fueling comes before training today.", intensity: "none" });
    if (has("mental_strain")) items.push({ text: "Moving is optional. A walk outside counts.", intensity: "gentle" });
    if (has("overuse_injury")) items.push({ text: "Keep impact off the sore areas below; pick a no-impact option.", intensity: "easy" });
    return {
      kind: "easy",
      title: "Keep it easy",
      why: ev.status === "yellow" ? "Today's readiness is Yellow." : "A pattern flag is active, so today stays easy.",
      items,
      rpeCap: 5,
    };
  }
  return {
    kind: "as_planned",
    title: "Train as planned",
    why: "Green with no flags. Your plan is fine as written.",
    items: [
      { text: "Warm up for 10 minutes and train as planned.", intensity: "planned" },
      ...(Object.values(ev.checkIn?.soreness ?? {}).some((v) => v >= 3)
        ? [{ text: "Work around the sore areas below: swap high-impact or heavy work for those spots.", intensity: "none" as const }]
        : []),
      { text: "If something feels off mid-session, stopping early is a good call.", intensity: "none" },
    ],
    rpeCap: null,
  };
}

/** Relief movements for every area rated 2/5 or higher, worst first. */
export function suggestRelief(ev: DayEvaluation, restDayPermission = false): ReliefBlock[] {
  const s = ev.checkIn?.soreness;
  if (!s) return [];
  const rest = isRestDay(ev, restDayPermission);
  return (Object.keys(JOINT_LABELS) as JointKey[])
    .filter((j) => (s[j] ?? 0) >= 2)
    .sort((a, b) => s[b] - s[a])
    .map((j) => ({
      joint: j,
      label: JOINT_LABELS[j],
      level: s[j],
      moves: RELIEF[j].moves.filter((m) => !rest || m.restSafe),
      swap: rest ? null : RELIEF[j].swap,
      seeSomeone: s[j] >= 4,
    }));
}
