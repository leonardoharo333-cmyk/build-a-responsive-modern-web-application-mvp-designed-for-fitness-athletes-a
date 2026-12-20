import { Card } from "@/components/ui/Card";
import { RULES } from "@/lib/readiness";

const R = RULES;

const SECTIONS: { title: string; items: string[] }[] = [
  {
    title: "Training load & ACWR",
    items: [
      "Session Load = duration (minutes) × session RPE (1–10), in arbitrary units (AU). Rest days are 0.",
      `Acute load = average daily load over the last ${R.acuteDays} days. Chronic load = average daily load over the last ${R.chronicDays} days, or all history since your first check-in if you have less.`,
      `ACWR = acute ÷ chronic. Shown once you have ${R.minHistoryForAcwr}+ days of history. Days with no check-in count as 0 load.`,
      `Roughly 0.8–${R.acwrHigh} is treated as a steady range; above ${R.acwrHigh} means load is ramping faster than usual.`,
    ],
  },
  {
    title: "Readiness score (100 minus deductions)",
    items: [
      `Sleep under ${R.sleepVeryLow} h −20, under 7 h −10 · Sleep quality ≤ 2 −10`,
      "Mood/motivation ≤ 2 −15, = 3 −5",
      `Resting HR ≥ ${R.rhrStrongBpm} bpm above baseline −15, ≥ ${R.rhrElevatedBpm} bpm −10 (baseline = median of your readings 3–30 days ago; needs ${R.rhrBaselineMinValues}+ readings)`,
      "Highest joint/tendon soreness ≥ 4 −15, = 3 −8",
      "Running on empty −15, slightly under-fueled −5 · Any illness symptom −25",
      `ACWR > ${R.acwrVeryHigh} −20, > ${R.acwrHigh} −10`,
    ],
  },
  {
    title: "Status",
    items: [
      `Green: Ready to Push = score ≥ ${R.greenMin}. Yellow: Moderate / Adjust = ${R.yellowMin}–${R.greenMin - 1}. Red: Recovery Priority = below ${R.yellowMin}.`,
      "Then safety overrides can only make status more cautious, never less:",
      "Chills or unusual fatigue → Red. Any other illness symptom → at least Yellow.",
      "1–2 active flags → at least Yellow. 3+ active flags → Red.",
    ],
  },
  {
    title: "The five early-warning flags",
    items: [
      `Fatigue & Burnout: sleep < ${R.sleepLow} h, OR motivation ≤ ${R.lowMood}, OR resting HR ${R.rhrElevatedBpm}+ bpm above baseline for ${R.rhrConsecutiveDays}+ consecutive days.`,
      `Overuse Injury: ACWR > ${R.acwrHigh}, OR the same joint/tendon rated ≥ ${R.sorenessFlag} on ${R.sorenessFlagDays}+ of the last ${R.sorenessWindow} days.`,
      `Low Energy Availability: under-fueled on ${R.underFueledCount}+ of the last ${R.lookbackDays} check-ins (or 2+ with at least one "running on empty"), AND either high load (ACWR ≥ ${R.acwrLoadElevated} or ${R.hardSessionsHighLoad}+ sessions at RPE ≥ ${R.hardSessionRpe} and ${R.hardSessionMin}+ min) or declining mood (last-3-day mood ≥ 1 point below earlier in the week, or 2+ low-mood days).`,
      `Mental & Aesthetic Strain: low mood (≤ ${R.lowMood}) on 2+ AND rest-day guilt on 2+ of the last ${R.lookbackDays} days.`,
      "Illness / Immune Stress: any illness symptom today, OR resting HR elevated together with sleep quality ≤ 2, motivation ≤ 2 or sleep under 6 h.",
    ],
  },
  {
    title: "Honest limitations",
    items: [
      "These are sensible defaults for awareness, not validated clinical thresholds. Research on ACWR as an injury predictor is mixed; treat it as a \"how fast am I ramping?\" gauge, not a forecast.",
      "With under 28 days of history, chronic load includes this week's training, which mutes the ratio slightly.",
      "Self-reported inputs are only as good as what you enter. A missed check-in looks like a rest day.",
      "\"Declining performance\" isn't measured directly in this version; mood/motivation is used as the proxy.",
      "Nothing here can diagnose overtraining syndrome, RED-S, injury or illness. If something feels off, talk to a professional (see Support).",
    ],
  },
];

export default function MethodPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">How it works</h1>
        <p className="mt-1 text-sm text-muted">Every number in Steady comes from the rules below. No black box, no AI guessing.</p>
      </div>
      {SECTIONS.map((s) => (
        <Card key={s.title}>
          <h2 className="mb-3 text-base font-semibold">{s.title}</h2>
          <ul className="space-y-2 text-sm leading-relaxed text-muted">
            {s.items.map((i) => (
              <li key={i} className="flex gap-2">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-sage" />
                {i}
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}
