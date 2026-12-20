import { dateRange, todayISO } from "./dates";
import type { CheckIn, Fueling, IllnessSymptom, Modality, Soreness } from "./types";

type Row = [
  durationMin: number,
  rpe: number,
  modality: Modality,
  sleepHours: number,
  sleepQuality: number,
  restingHr: number | null,
  mood: number,
  knees: number,
  achilles: number,
  fueling: Fueling,
  guilt: boolean,
  illness: IllnessSymptom[],
];

/**
 * A 14-day story: a steady first week, then a fast ramp (new plyo block + content shoots)
 * with shrinking sleep, under-fueling, rising knee soreness and resting HR, ending in a
 * sore throat today. Designed so all five early-warning flags are visible.
 */
const ROWS: Row[] = [
  // Week 1 — steady base
  [50, 6, "strength", 7.8, 4, 52, 4, 1, 1, "fueled_well", false, []],
  [40, 5, "cardio_plyo", 7.5, 4, 51, 4, 1, 1, "fueled_well", false, []],
  [30, 3, "mobility", 8.0, 4, 52, 4, 0, 1, "fueled_well", false, []],
  [55, 6, "strength", 7.4, 4, 53, 4, 1, 1, "fueled_well", false, []],
  [0, 1, "rest", 8.2, 5, 51, 5, 0, 0, "fueled_well", false, []],
  [45, 6, "cardio_plyo", 7.6, 4, 52, 4, 1, 1, "fueled_well", false, []],
  [50, 6, "strength", 7.3, 4, 52, 4, 1, 1, "slightly_under", false, []],
  // Week 2 — ramp
  [75, 8, "cardio_plyo", 7.0, 3, 53, 4, 2, 2, "fueled_well", false, []],
  [80, 8, "strength", 6.6, 3, 53, 3, 2, 2, "slightly_under", false, []],
  [70, 8, "cardio_plyo", 6.4, 3, 54, 3, 3, 2, "slightly_under", true, []],
  [90, 8, "strength", 6.2, 3, 54, 3, 3, 2, "fueled_well", false, []],
  [75, 8, "cardio_plyo", 6.0, 2, 58, 2, 3, 3, "running_on_empty", true, []],
  [85, 9, "strength", 5.9, 2, 59, 2, 4, 3, "slightly_under", true, []],
  [30, 4, "mobility", 5.8, 2, 61, 2, 4, 3, "slightly_under", false, ["sore_throat"]],
];

export function generateDemoData(end: string = todayISO()): CheckIn[] {
  const dates = dateRange(end, ROWS.length);
  return ROWS.map((r, i) => {
    const [durationMin, rpe, modality, sleepHours, sleepQuality, restingHr, mood, knees, achilles, fueling, guilt, illness] = r;
    const soreness: Soreness = {
      knees,
      achilles,
      shins: Math.max(0, achilles - 1),
      shoulders: 1,
      lowerBack: i >= 10 ? 2 : 1,
    };
    return {
      id: `demo-${dates[i]}`,
      date: dates[i],
      durationMin,
      rpe,
      modality,
      sleepHours,
      sleepQuality,
      restingHr,
      mood,
      soreness,
      fueling,
      restDayGuilt: guilt,
      illness,
      createdAt: new Date().toISOString(),
    };
  });
}
