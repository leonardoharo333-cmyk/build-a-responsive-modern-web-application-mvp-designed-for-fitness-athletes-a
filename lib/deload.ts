/**
 * Creator deload planner (paid / trial). Turns today's evaluation into a short, content-safe
 * plan for the next three days: what training looks like, and what to post that doesn't
 * need a hard session on camera.
 *
 * Pure function, no medical claims. Training intent mirrors the engine's own adjustment;
 * it never prescribes more than the engine allows.
 */
import type { DayEvaluation, FlagId } from "./types";
import type { PersonaId } from "./personas";

export interface DeloadDay {
  label: string;
  training: string;
  post: string;
  captionStarter: string;
}

const FLAG_POSTS: Record<FlagId, { post: string; caption: string }> = {
  fatigue_burnout: {
    post: "Behind the scenes: how you plan an easier week, and why it's on the calendar",
    caption: "Easier week on purpose. Here's what it looks like:",
  },
  overuse_injury: {
    post: "Mobility or prehab routine filmed at easy effort, no max attempts",
    caption: "Looking after the joints that do the work:",
  },
  low_energy: {
    post: "What you actually eat on a training day: real portions, no 'what I eat' pressure",
    caption: "Fuel first. A normal training day of food:",
  },
  mental_strain: {
    post: "A low-pressure post: a walk, a favourite old session, or a Q&A from your saved questions",
    caption: "Taking the pressure off this week. Ask me anything:",
  },
  illness: {
    post: "Repost or reshare saved content. Rest is the plan; nothing needs filming",
    caption: "Under the weather, so this is a rerun. Back when I'm well.",
  },
};

const STYLE: Record<PersonaId, string> = {
  editorial: "Shoot it in natural light; stills over sets.",
  iron: "Film technique at working weights only. No top sets for the camera.",
  road: "Easy pace only. Film the warm-up and cool-down.",
};

export function deloadPlan(ev: DayEvaluation, persona: PersonaId): DeloadDay[] {
  const flags = ev.flags.map((f) => f.id);
  const ill = flags.includes("illness");
  // When unwell, nothing should need filming: illness overrides every other idea.
  const ideas = ill ? [FLAG_POSTS.illness] : flags.length ? flags.map((f) => FLAG_POSTS[f]) : [FLAG_POSTS.fatigue_burnout];
  const pick = (i: number) => ideas[i % ideas.length];

  const todayTraining =
    ev.status === "red" ? "Rest or gentle mobility only" : ev.adjustment.headline;
  const nextTraining = ill
    ? "Rest until symptoms clear, then an easy return"
    : ev.status === "red"
      ? "Easy movement; check in again before adding intensity"
      : "Keep it easy to moderate; check in before any hard session";

  return [
    { label: "Today", training: todayTraining, post: pick(0).post, captionStarter: pick(0).caption },
    { label: "Tomorrow", training: nextTraining, post: pick(1).post, captionStarter: pick(1).caption },
    {
      label: "Day 3",
      training: "Let tomorrow's check-in decide. Green means back to normal.",
      post: ill
        ? "Only if you feel well again: one easy clip. Otherwise keep resharing."
        : `${STYLE[persona]} Batch-film 2–3 easy clips you can post later in the week.`,
      captionStarter: "Recovery is part of the programme.",
    },
  ];
}
