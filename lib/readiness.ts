/**
 * Transparent, rule-based readiness engine.
 *
 * Every number here is a plain rule you can read. Nothing is predicted or learned.
 * The thresholds are reasonable defaults for training-load awareness, NOT clinical
 * cut-offs, and this engine does not diagnose anything.
 */
import { addDays, dateRange, daysBetween } from "./dates";
import type {
  CheckIn,
  DayEvaluation,
  Deduction,
  Flag,
  IllnessSymptom,
  JointKey,
  ReadinessStatus,
  TrainingAdjustment,
} from "./types";

// ---------- Tunable rule thresholds (shown on the /method page) ----------

export const RULES = {
  acuteDays: 7,
  chronicDays: 28,
  minHistoryForAcwr: 7,
  acwrHigh: 1.3,
  acwrVeryHigh: 1.5,
  acwrLoadElevated: 1.2,
  sleepLow: 6.5,
  sleepVeryLow: 6,
  lowMood: 2,
  rhrElevatedBpm: 5,
  rhrStrongBpm: 8,
  rhrConsecutiveDays: 3,
  rhrBaselineMinValues: 3,
  sorenessFlag: 3,
  sorenessFlagDays: 2,
  sorenessWindow: 3,
  underFueledCount: 3,
  hardSessionRpe: 7,
  hardSessionMin: 45,
  hardSessionsHighLoad: 4,
  lookbackDays: 7,
  greenMin: 75,
  yellowMin: 50,
} as const;

export const JOINT_LABELS: Record<JointKey, string> = {
  knees: "Knees",
  achilles: "Achilles / Calves",
  shins: "Shins",
  shoulders: "Shoulders",
  lowerBack: "Lower back",
};

export const ILLNESS_LABELS: Record<IllnessSymptom, string> = {
  sore_throat: "Sore throat",
  congestion: "Congestion",
  chills: "Unusual chills",
  unusual_fatigue: "Unusual fatigue / body aches",
};

const SYSTEMIC: IllnessSymptom[] = ["chills", "unusual_fatigue"];

export const STATUS_META: Record<ReadinessStatus, { label: string; short: string }> = {
  green: { label: "Green: Ready to Push", short: "Ready to Push" },
  yellow: { label: "Yellow: Moderate / Adjust", short: "Moderate / Adjust" },
  red: { label: "Red: Recovery Priority", short: "Recovery Priority" },
};

// ---------- Basic calculations ----------

/** Session Load (arbitrary units) = duration (min) × session RPE. */
export function sessionLoad(ci: CheckIn | null | undefined): number {
  if (!ci || ci.durationMin <= 0) return 0;
  return Math.round(ci.durationMin * ci.rpe);
}

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function indexByDate(checkIns: CheckIn[]): Map<string, CheckIn> {
  return new Map(checkIns.map((c) => [c.date, c]));
}

// ---------- Evaluation ----------

/**
 * Evaluate a single date using only check-ins on or before that date.
 * Days without a check-in count as 0 load (unlogged ≈ untrained) once history has started.
 */
export function evaluateDay(checkIns: CheckIn[], date: string): DayEvaluation {
  const byDate = indexByDate(checkIns);
  const past = checkIns.filter((c) => c.date <= date).sort((a, b) => a.date.localeCompare(b.date));
  const today = byDate.get(date) ?? null;

  const historyDays = past.length ? daysBetween(past[0].date, date) + 1 : 0;
  const loadOn = (d: string) => sessionLoad(byDate.get(d));

  // --- Load & ACWR ---
  const acuteWindow = dateRange(date, Math.max(1, Math.min(RULES.acuteDays, historyDays)));
  const chronicWindow = dateRange(date, Math.max(1, Math.min(RULES.chronicDays, historyDays)));
  const acuteLoad = mean(acuteWindow.map(loadOn));
  const chronicLoad = mean(chronicWindow.map(loadOn));
  const acwr =
    historyDays >= RULES.minHistoryForAcwr && chronicLoad > 0 ? Math.round((acuteLoad / chronicLoad) * 100) / 100 : null;

  // --- Resting HR baseline: median of readings 3–30 days back (so recent days don't hide a rise) ---
  const baselineVals = past
    .filter((c) => c.restingHr != null && c.date <= addDays(date, -RULES.rhrConsecutiveDays) && c.date >= addDays(date, -30))
    .map((c) => c.restingHr as number);
  const rhrBaseline = baselineVals.length >= RULES.rhrBaselineMinValues ? median(baselineVals) : null;
  const rhrDelta = (c: CheckIn | null | undefined) =>
    c?.restingHr != null && rhrBaseline != null ? c.restingHr - rhrBaseline : null;
  const isElevated = (c: CheckIn | null | undefined) => {
    const d = rhrDelta(c);
    return d != null && d >= RULES.rhrElevatedBpm;
  };
  const rhrElevated = isElevated(today);
  let rhrStreak = 0;
  while (isElevated(byDate.get(addDays(date, -rhrStreak)))) rhrStreak++;

  // --- Recent window helpers ---
  const lookback = dateRange(date, RULES.lookbackDays)
    .map((d) => byDate.get(d))
    .filter((c): c is CheckIn => Boolean(c));
  const lowMoodDays = lookback.filter((c) => c.mood <= RULES.lowMood).length;
  const guiltDays = lookback.filter((c) => c.restDayGuilt).length;
  const underFueled = lookback.filter((c) => c.fueling !== "fueled_well");
  const emptyDays = underFueled.filter((c) => c.fueling === "running_on_empty").length;
  const hardSessions = lookback.filter((c) => c.rpe >= RULES.hardSessionRpe && c.durationMin >= RULES.hardSessionMin).length;

  const flags: Flag[] = [];

  if (today) {
    // 1. Fatigue & Burnout Risk
    const r1: string[] = [];
    if (today.sleepHours < RULES.sleepLow) r1.push(`You slept ${today.sleepHours} h (rule: under ${RULES.sleepLow} h).`);
    if (today.mood <= RULES.lowMood) r1.push(`Motivation was ${today.mood}/5 today (rule: ${RULES.lowMood} or lower).`);
    if (rhrStreak >= RULES.rhrConsecutiveDays)
      r1.push(
        `Morning resting HR has been ${RULES.rhrElevatedBpm}+ bpm above your baseline (${rhrBaseline} bpm) for ${rhrStreak} days in a row.`,
      );
    if (r1.length)
      flags.push({
        id: "fatigue_burnout",
        title: "Fatigue & Burnout Risk",
        summary: "Your body may be asking for more recovery than it's getting right now.",
        reasons: r1,
        suggestion:
          "Protect tonight's sleep window (aim for 7.5–9 h in bed) and keep today's session easy. One lighter day now usually saves several later.",
      });

    // 2. Overuse Injury Risk
    const r2: string[] = [];
    if (acwr != null && acwr > RULES.acwrHigh)
      r2.push(`Your 7-day load is ${acwr}× your longer-term average (rule: above ${RULES.acwrHigh}). Load has ramped up quickly.`);
    const sorenessDays = dateRange(date, RULES.sorenessWindow).map((d) => byDate.get(d));
    (Object.keys(JOINT_LABELS) as JointKey[]).forEach((j) => {
      const n = sorenessDays.filter((c) => (c?.soreness[j] ?? 0) >= RULES.sorenessFlag).length;
      if (n >= RULES.sorenessFlagDays)
        r2.push(`${JOINT_LABELS[j]} rated ${RULES.sorenessFlag}+/5 on ${n} of the last ${RULES.sorenessWindow} days.`);
    });
    if (r2.length)
      flags.push({
        id: "overuse_injury",
        title: "Overuse Injury Risk",
        summary: "Tissues adapt more slowly than fitness does. This pattern often comes before tendon or bone-stress problems.",
        reasons: r2,
        suggestion:
          "Hold or reduce load for a few days, swap impact work for low-impact options, and train around the sore area rather than through it. Pain that gets sharper or lasts more than a week is worth showing a sports-medicine clinician.",
      });

    // 3. Low Energy Availability (RED-S) Signal
    const fuelingRepeated =
      underFueled.length >= RULES.underFueledCount || (underFueled.length >= 2 && emptyDays >= 1);
    const highLoad = (acwr != null && acwr >= RULES.acwrLoadElevated) || hardSessions >= RULES.hardSessionsHighLoad;
    const recentMood = mean(lookback.slice(-3).map((c) => c.mood));
    const earlierMood = mean(lookback.slice(0, -3).map((c) => c.mood));
    const moodDeclining = (lookback.length >= 5 && earlierMood - recentMood >= 1) || lowMoodDays >= 2;
    if (fuelingRepeated && (highLoad || moodDeclining)) {
      const r3 = [
        `You noted feeling under-fueled on ${underFueled.length} of your last ${lookback.length} check-ins${emptyDays ? ` (${emptyDays} "running on empty")` : ""}.`,
      ];
      if (highLoad)
        r3.push(
          acwr != null && acwr >= RULES.acwrLoadElevated
            ? `…while training load is elevated (ACWR ${acwr}).`
            : `…alongside ${hardSessions} hard sessions (RPE ${RULES.hardSessionRpe}+, ${RULES.hardSessionMin}+ min) this week.`,
        );
      if (moodDeclining) r3.push("…and your mood/motivation has been trending down.");
      flags.push({
        id: "low_energy",
        title: "Low Energy Availability Signal",
        summary:
          "When fuel doesn't match training, the body quietly turns down systems it considers non-essential (hormones, bone, immunity, mood). This is a pattern to look at, not a diagnosis.",
        reasons: r3,
        suggestion:
          "Try adding a carb + protein snack before and after training, and avoid training fasted on hard days. If this keeps showing up, a sports dietitian (RD) can help — this is exactly what they do.",
      });
    }

    // 4. Mental / Aesthetic Strain
    if (lowMoodDays >= 2 && guiltDays >= 2)
      flags.push({
        id: "mental_strain",
        title: "Mental & Aesthetic Strain",
        summary: "Low mood plus guilt about resting is a common, very human pattern — especially when your body is also your work.",
        reasons: [
          `Low mood/motivation on ${lowMoodDays} of the last ${lookback.length} check-ins.`,
          `Rest-day guilt noted ${guiltDays} times this week.`,
        ],
        suggestion:
          "Rest is part of the program, not a break from it. Consider a no-posting or no-mirror-check day. If this feels heavy or persistent, a sports psychologist can help.",
      });

    // 5. Illness / Immune Stress Buffer
    const r5: string[] = [];
    if (today.illness.length)
      r5.push(`Symptoms today: ${today.illness.map((s) => ILLNESS_LABELS[s].toLowerCase()).join(", ")}.`);
    const highFatigue = today.sleepQuality <= 2 || today.mood <= RULES.lowMood || today.sleepHours < RULES.sleepVeryLow;
    if (rhrElevated && highFatigue)
      r5.push(
        `Resting HR is ${rhrDelta(today)} bpm above baseline together with poor sleep or low energy — a common early sign your immune system is busy.`,
      );
    if (r5.length)
      flags.push({
        id: "illness",
        title: "Illness / Immune Stress Buffer",
        summary: "Hard training while your immune system is working can prolong illness. A buffer day now protects the weeks ahead.",
        reasons: r5,
        suggestion:
          "Use the \"neck check\": symptoms only above the neck → an easy walk at most. Chills, body aches or fever → full rest. Seek medical care if symptoms worsen or include chest pain or shortness of breath.",
      });
  }

  // --- Readiness score: start at 100, subtract transparent deductions ---
  const deductions: Deduction[] = [];
  if (today) {
    if (today.sleepHours < RULES.sleepVeryLow) deductions.push({ label: `Sleep under ${RULES.sleepVeryLow} h`, points: 20 });
    else if (today.sleepHours < 7) deductions.push({ label: "Sleep under 7 h", points: 10 });
    if (today.sleepQuality <= 2) deductions.push({ label: "Poor sleep quality", points: 10 });
    if (today.mood <= RULES.lowMood) deductions.push({ label: "Low mood / motivation", points: 15 });
    else if (today.mood === 3) deductions.push({ label: "Neutral mood / motivation", points: 5 });
    const d = rhrDelta(today);
    if (d != null && d >= RULES.rhrStrongBpm) deductions.push({ label: `Resting HR +${d} bpm vs baseline`, points: 15 });
    else if (d != null && d >= RULES.rhrElevatedBpm) deductions.push({ label: `Resting HR +${d} bpm vs baseline`, points: 10 });
    const maxSore = Math.max(...Object.values(today.soreness));
    if (maxSore >= 4) deductions.push({ label: `Joint/tendon soreness ${maxSore}/5`, points: 15 });
    else if (maxSore >= 3) deductions.push({ label: `Joint/tendon soreness ${maxSore}/5`, points: 8 });
    if (today.fueling === "running_on_empty") deductions.push({ label: "Running on empty", points: 15 });
    else if (today.fueling === "slightly_under") deductions.push({ label: "Slightly under-fueled", points: 5 });
    if (today.illness.length) deductions.push({ label: "Illness symptoms", points: 25 });
  }
  if (acwr != null && acwr > RULES.acwrVeryHigh) deductions.push({ label: `ACWR ${acwr} (> ${RULES.acwrVeryHigh})`, points: 20 });
  else if (acwr != null && acwr > RULES.acwrHigh) deductions.push({ label: `ACWR ${acwr} (> ${RULES.acwrHigh})`, points: 10 });

  const score = Math.max(0, 100 - deductions.reduce((a, b) => a + b.points, 0));

  // --- Status: score bands, then safety overrides ---
  const order: ReadinessStatus[] = ["green", "yellow", "red"];
  let status: ReadinessStatus = score >= RULES.greenMin ? "green" : score >= RULES.yellowMin ? "yellow" : "red";
  const statusReasons = [`Readiness score ${score}/100 (green ≥ ${RULES.greenMin}, yellow ≥ ${RULES.yellowMin}).`];
  const atLeast = (s: ReadinessStatus, why: string) => {
    if (order.indexOf(s) > order.indexOf(status)) {
      status = s;
      statusReasons.push(why);
    }
  };
  if (today?.illness.some((s) => SYSTEMIC.includes(s))) atLeast("red", "Whole-body symptoms (chills / unusual fatigue) → Recovery Priority.");
  else if (today?.illness.length) atLeast("yellow", "Any illness symptom → at least Moderate.");
  if (flags.length >= 3) atLeast("red", `${flags.length} early-warning flags active → Recovery Priority.`);
  else if (flags.length >= 1) atLeast("yellow", "An early-warning flag is active → at least Moderate.");

  return {
    date,
    checkIn: today,
    sessionLoad: loadOn(date),
    acuteLoad: Math.round(acuteLoad),
    chronicLoad: Math.round(chronicLoad),
    acwr,
    historyDays,
    rhrBaseline: rhrBaseline != null ? round1(rhrBaseline) : null,
    rhrElevated,
    score,
    deductions,
    status,
    statusReasons,
    flags,
    adjustment: buildAdjustment(status, flags),
  };
}

function buildAdjustment(status: ReadinessStatus, flags: Flag[]): TrainingAdjustment {
  const has = (id: Flag["id"]) => flags.some((f) => f.id === id);
  const details: string[] = [];

  if (status === "red") {
    if (has("illness"))
      return {
        headline: "Rest today — let your immune system have the energy",
        details: [
          "Skip structured training. A gentle 10–20 min walk is fine only if symptoms are above the neck.",
          "Hydrate, eat normally, and prioritise sleep.",
          "Return gradually: one easy day before any hard session once you feel normal.",
        ],
      };
    if (has("overuse_injury")) details.push("Avoid running, jumping and loaded work on the sore area.");
    if (has("low_energy")) details.push("Have a proper meal or snack with carbs and protein — today is about refuelling.");
    if (has("mental_strain")) details.push("Taking a day off is a skill. Nothing is lost by resting today.");
    return {
      headline: "Swap max-effort lifts for 30 min mobility or an easy walk",
      details: [
        "Keep effort conversational (RPE ≤ 3), or take a full rest day.",
        ...details,
        "Re-check in tomorrow — one recovery day often turns status back around.",
      ],
    };
  }

  if (status === "yellow") {
    if (has("overuse_injury"))
      details.push("Swap plyometrics and running for low-impact cardio (bike, swim, incline walk). Train around the sore area.");
    if (has("fatigue_burnout")) details.push("Replace max-effort sets with submaximal technique work.");
    if (has("low_energy")) details.push("Don't train fasted — have carbs + protein within an hour either side of the session.");
    if (has("illness")) details.push("Above-the-neck symptoms only: keep it short and easy, and stop if you feel worse.");
    if (has("mental_strain")) details.push("A lighter day is still a training day. You don't need to earn rest.");
    return {
      headline: "Train, but cap intensity at RPE 6 and trim volume by ~30%",
      details: [...details, "Leave the session feeling like you had more in the tank."],
    };
  }

  return {
    headline: "Train as planned",
    details: [
      "Good day for quality work, if it's on your plan.",
      "Keep week-to-week load increases modest (roughly 10% or less).",
    ],
  };
}

/** Evaluate each of the last `days` dates ending at `end`. */
export function evaluateRange(checkIns: CheckIn[], end: string, days: number): DayEvaluation[] {
  return dateRange(end, days).map((d) => evaluateDay(checkIns, d));
}

/** Consecutive days (ending today or yesterday) with a check-in logged. Rewards showing up, not training. */
export function checkInStreak(checkIns: CheckIn[], today: string): number {
  const dates = new Set(checkIns.map((c) => c.date));
  let cursor = dates.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (dates.has(cursor)) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}
