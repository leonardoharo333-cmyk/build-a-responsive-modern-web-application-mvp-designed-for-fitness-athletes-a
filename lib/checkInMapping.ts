import type { CheckInInsert, CheckInRow } from "./supabase/database.types";
import type { CheckIn, IllnessSymptom, JointKey, Soreness } from "./types";

const JOINTS: JointKey[] = ["knees", "achilles", "shins", "shoulders", "lowerBack"];

export function rowToCheckIn(r: CheckInRow): CheckIn {
  const soreness = Object.fromEntries(JOINTS.map((j) => [j, Number(r.soreness?.[j] ?? 0)])) as Soreness;
  return {
    id: r.id,
    date: r.date,
    durationMin: r.duration_min,
    rpe: r.rpe,
    modality: r.modality,
    sleepHours: Number(r.sleep_hours), // numeric arrives as string from PostgREST in some setups
    sleepQuality: r.sleep_quality,
    restingHr: r.resting_hr,
    mood: r.mood,
    soreness,
    fueling: r.fueling,
    restDayGuilt: r.rest_day_guilt,
    illness: r.illness as IllnessSymptom[],
    createdAt: r.created_at,
  };
}

/** user_id is filled by the database default (auth.uid()); never sent from the client. */
export function checkInToInsert(c: CheckIn): CheckInInsert {
  return {
    date: c.date,
    duration_min: Math.round(c.durationMin),
    rpe: Math.round(c.rpe),
    modality: c.modality,
    sleep_hours: c.sleepHours,
    sleep_quality: c.sleepQuality,
    resting_hr: c.restingHr,
    mood: c.mood,
    soreness: { ...c.soreness },
    fueling: c.fueling,
    rest_day_guilt: c.restDayGuilt,
    illness: [...c.illness],
  };
}
