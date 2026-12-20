"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, BedDouble, Bone, Check, Utensils } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { Segmented } from "@/components/ui/Segmented";
import { RangeField } from "@/components/ui/RangeField";
import { Toggle } from "@/components/ui/Toggle";
import { mergeByDate, newId, useCheckIns, useSettings } from "@/lib/storage";
import { setFlash } from "@/lib/flash";
import { PERSONAS, type CheckInSection } from "@/lib/personas";
import { longLabel, todayISO } from "@/lib/dates";
import { SuggestedSession } from "@/components/dashboard/SuggestedSession";
import { evaluateDay, ILLNESS_LABELS, JOINT_LABELS, sessionLoad } from "@/lib/readiness";
import { pickScene, type SceneId } from "@/lib/imagery";
import { useWearableMetrics } from "@/lib/wearables/client";
import { applyPrefill, computePrefill, overrideSource, PROVIDER_LABEL } from "@/lib/wearables/baseline";
import { SceneBanner } from "@/components/dashboard/SceneBanner";
import type { CheckIn, Fueling, IllnessSymptom, JointKey, Modality } from "@/lib/types";

const MODALITIES: { value: Modality; label: string }[] = [
  { value: "strength", label: "Strength" },
  { value: "cardio_plyo", label: "Cardio / Plyo" },
  { value: "mobility", label: "Mobility" },
  { value: "rest", label: "Rest" },
];

const FUELING: { value: Fueling; label: string }[] = [
  { value: "fueled_well", label: "Fueled well" },
  { value: "slightly_under", label: "Slightly under-fueled" },
  { value: "running_on_empty", label: "Running on empty" },
];

const SCALE5 = [1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }));

function blank(date: string): CheckIn {
  return {
    id: newId(),
    date,
    durationMin: 45,
    rpe: 6,
    modality: "strength",
    sleepHours: 7.5,
    sleepQuality: 3,
    restingHr: null,
    mood: 3,
    soreness: { knees: 0, achilles: 0, shins: 0, shoulders: 0, lowerBack: 0 },
    fueling: "fueled_well",
    restDayGuilt: false,
    illness: [],
    createdAt: new Date().toISOString(),
  };
}

export default function CheckInPage() {
  const { checkIns } = useCheckIns();
  if (checkIns === null) return <div className="h-96 animate-pulse rounded-card bg-surface" aria-busy="true" aria-label="Loading" />;
  const date = todayISO();
  const existing = checkIns.find((c) => c.date === date);
  // Scene follows the latest evaluation (today's if already logged), so a Red/ill streak never
  // shows training imagery while you log.
  const latest = checkIns.length ? evaluateDay(checkIns, checkIns[checkIns.length - 1].date) : null;
  return <CheckInForm key={existing?.id ?? "new"} initial={existing ?? blank(date)} isEdit={Boolean(existing)} scene={pickScene(latest, false)} />;
}

function CheckInForm({ initial, isEdit, scene }: { initial: CheckIn; isEdit: boolean; scene: SceneId }) {
  const router = useRouter();
  const { upsert, mode, checkIns } = useCheckIns();
  const [saving, setSaving] = useState(false);
  const { settings } = useSettings();
  const persona = PERSONAS[settings.vibe];
  const [ci, setCi] = useState<CheckIn>(initial);
  const [showSoreness, setShowSoreness] = useState(Object.values(initial.soreness).some((v) => v > 0));

  // Live preview: the same engine, run on your history plus this unsaved draft.
  const preview = useMemo(() => evaluateDay(mergeByDate(checkIns ?? [], [ci]), ci.date), [checkIns, ci]);

  // Wearable / import prefill: only on a new check-in, never over a value you've typed.
  const { rows: metrics } = useWearableMetrics();
  const prefill = useMemo(() => (metrics ? computePrefill(metrics, checkIns ?? [], ci.date) : null), [metrics, checkIns, ci.date]);
  const touched = useRef({ sleep: isEdit, hr: isEdit });
  const applied = useRef(false);
  useEffect(() => {
    if (!prefill || applied.current || isEdit) return;
    applied.current = true;
    setCi((p) => applyPrefill(p, prefill, touched.current));
  }, [prefill, isEdit]);

  const set = <K extends keyof CheckIn>(k: K, v: CheckIn[K]) =>
    setCi((p) => {
      if (k === "sleepHours") (touched.current.sleep = true), (p = { ...p, sleepSource: overrideSource(p.sleepSource) });
      if (k === "restingHr") (touched.current.hr = true), (p = { ...p, restingHrSource: overrideSource(p.restingHrSource) });
      return { ...p, [k]: v };
    });
  const isRest = ci.modality === "rest";

  const setModality = (m: Modality) =>
    setCi((p) => ({
      ...p,
      modality: m,
      durationMin: m === "rest" ? 0 : p.durationMin || 45,
      rpe: m === "rest" ? 1 : p.rpe,
    }));

  const toggleIllness = (s: IllnessSymptom) =>
    set("illness", ci.illness.includes(s) ? ci.illness.filter((x) => x !== s) : [...ci.illness, s]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    // Never blocked by billing: a refused or failed cloud write lands on this device instead.
    const result = await upsert({ ...ci, createdAt: new Date().toISOString() });
    setFlash(result.note);
    router.push("/");
  };

  const sections: Record<CheckInSection, React.ReactNode> = {
    load: (
        <Card>
          <CardHeader title="Training load" subtitle="Today's main session (or yesterday's, if you check in mornings)." icon={<Activity className="h-5 w-5" />} />
          <div className="space-y-5">
            <Segmented label="Primary modality" options={MODALITIES} value={ci.modality} onChange={setModality} columns={4} />
            {!isRest && (
              <>
                <RangeField label="Duration" min={5} max={180} step={5} value={ci.durationMin} onChange={(v) => set("durationMin", v)} format={(v) => `${v} min`} />
                <RangeField
                  label="Session RPE"
                  min={1}
                  max={10}
                  value={ci.rpe}
                  onChange={(v) => set("rpe", v)}
                  format={(v) => `${v} / 10`}
                  ends={["Very easy", "Max effort"]}
                />
              </>
            )}
            <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted">
              Session load = {ci.durationMin} min × RPE {isRest ? 0 : ci.rpe} ={" "}
              <span className="font-semibold text-fg tabular-nums">{sessionLoad(ci)} AU</span>
            </p>
          </div>
        </Card>
    ),
    recovery: (
        <Card>
          <CardHeader title="Recovery & fatigue" icon={<BedDouble className="h-5 w-5" />} />
          {prefill && ci.wearableProvider && (
            <p className="-mt-2 mb-4 rounded-xl border border-line bg-surface-2 px-3 py-2 text-xs text-muted" data-testid="wearable-prefill">
              Prefilled from {PROVIDER_LABEL[prefill.provider]}
              {ci.sleepSource === "wearable" && prefill.sleepDelta !== null && ` · sleep ${prefill.sleepDelta >= 0 ? "+" : "−"}${Math.abs(prefill.sleepDelta)} h vs your usual`}
              {ci.restingHrSource === "wearable" && prefill.rhrDelta !== null && ` · resting HR ${prefill.rhrDelta >= 0 ? "+" : "−"}${Math.abs(prefill.rhrDelta)} bpm vs your usual`}
              {ci.restingHrSource === "wearable" && prefill.rhrMapped && " (shown on your morning-check scale)"}
              {(ci.sleepSource === "wearable_overridden" || ci.restingHrSource === "wearable_overridden") && " · you edited a value, so yours is used"}
              . Edit anything that looks wrong.
            </p>
          )}
          <div className="space-y-5">
            <RangeField label="Sleep" min={3} max={11} step={0.25} value={ci.sleepHours} onChange={(v) => set("sleepHours", v)} format={(v) => `${v} h`} />
            <Segmented label="Sleep quality (1 = restless, 5 = deep)" options={SCALE5} value={ci.sleepQuality} onChange={(v) => set("sleepQuality", v)} />
            <Segmented label="Mood / motivation (1 = flat, 5 = keen)" options={SCALE5} value={ci.mood} onChange={(v) => set("mood", v)} />
            <div>
              <label htmlFor="rhr" className="mb-1.5 block text-sm font-medium">
                Morning resting HR <span className="font-normal text-faint">(optional, bpm)</span>
              </label>
              <input
                id="rhr"
                type="number"
                inputMode="numeric"
                min={30}
                max={120}
                placeholder="e.g. 54"
                value={ci.restingHr ?? ""}
                onChange={(e) => set("restingHr", e.target.value === "" ? null : Number(e.target.value))}
                className="w-36 rounded-xl border border-line bg-surface-2 px-3 py-2 text-sm placeholder:text-faint focus:border-accent focus:outline-none"
              />
            </div>
          </div>
        </Card>
    ),
    soreness: (
        <Card>
          <CardHeader
            title="Joint & tendon soreness"
            subtitle="Optional. Localised soreness, not general muscle fatigue."
            icon={<Bone className="h-5 w-5" />}
            action={
              <button type="button" onClick={() => setShowSoreness((s) => !s)} className="text-sm font-medium text-fg underline-offset-4 hover:underline">
                {showSoreness ? "Hide" : "Add"}
              </button>
            }
          />
          {showSoreness ? (
            <div className="grid gap-5 sm:grid-cols-2">
              {(Object.keys(JOINT_LABELS) as JointKey[]).map((j) => (
                <RangeField
                  key={j}
                  label={JOINT_LABELS[j]}
                  min={0}
                  max={5}
                  value={ci.soreness[j]}
                  onChange={(v) => set("soreness", { ...ci.soreness, [j]: v })}
                  format={(v) => `${v} / 5`}
                  ends={["None", "Severe"]}
                />
              ))}
            </div>
          ) : (
            <p className="text-sm text-faint">Nothing notable — skip.</p>
          )}
        </Card>
    ),
    fueling: (
        <Card>
          <CardHeader title="Fueling & strain" subtitle="No numbers, no calorie counting — just how it felt." icon={<Utensils className="h-5 w-5" />} />
          <div className="space-y-5">
            <Segmented label="Energy / fueling" options={FUELING} value={ci.fueling} onChange={(v) => set("fueling", v)} columns={3} />
            <Toggle
              label="I felt guilty about resting or easing off"
              description="Totally normal to notice. Tracked privately to spot patterns, never to judge."
              checked={ci.restDayGuilt}
              onChange={(v) => set("restDayGuilt", v)}
            />
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Any illness symptoms?</legend>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(ILLNESS_LABELS) as IllnessSymptom[]).map((s) => {
                  const on = ci.illness.includes(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleIllness(s)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors ${
                        on ? "border-coral/50 bg-coral-soft text-fg" : "border-line bg-surface-2 text-muted hover:text-fg"
                      }`}
                    >
                      {on && <Check className="h-3.5 w-3.5" aria-hidden />}
                      {ILLNESS_LABELS[s]}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>
        </Card>
    ),
  };

  return (
    <form onSubmit={submit} className="mx-auto max-w-2xl space-y-(--stack-gap)">
      <SceneBanner vibe={persona.id} scene={scene} compact />
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-faint">{longLabel(ci.date)}</p>
        <h1 className="mt-1 font-display text-3xl tracking-tight">{isEdit ? `Update: ${persona.copy.checkInTitle.toLowerCase()}` : persona.copy.checkInTitle}</h1>
        <p className="mt-1 text-sm text-muted">{persona.copy.checkInIntro} Honest answers beat good-looking ones.</p>
      </div>

      {persona.checkInOrder.map((k) => (
        <Fragment key={k}>{sections[k]}</Fragment>
      ))}

      <SuggestedSession ev={preview} restDayPermission={settings.restDayPermission} preview />

      <div className="sticky bottom-0 -mx-4 flex items-center justify-between gap-3 border-t border-line bg-ink/90 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-card sm:border">
        <span className="text-xs text-faint">
          {mode === "cloud" ? "Syncs to your account." : mode === "cloud-readonly" ? "Saves on this device (free plan)." : "Saved to this browser only."}
        </span>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex disabled:opacity-60 items-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-on-accent hover:opacity-90"
        >
          <Check className="h-4 w-4" aria-hidden />
          {isEdit ? "Update check-in" : "Save check-in"}
        </button>
      </div>
    </form>
  );
}
