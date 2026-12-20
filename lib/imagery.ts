/**
 * Dashboard / check-in imagery: which scene to show for today's state, per vibe.
 *
 * Safety rule: training imagery ("push") only on a Green day with NO flags and Rest-Day
 * Permission off. Illness or Red always shows rest; a low-energy (RED-S) signal shows food and
 * water; anything else that's cautious shows easy mobility. Images are decorative support for
 * the status, never the status itself (that's always in text).
 */
import type { PersonaId } from "./personas";
import type { DayEvaluation } from "./types";

export type SceneId = "push" | "ease" | "rest" | "fuel";

export const SCENES: Record<SceneId, { alt: Record<PersonaId, string>; caption: Record<PersonaId, string> }> = {
  push: {
    alt: {
      editorial: "Two kettlebells and a jump rope in soft window light, ready for a session.",
      iron: "A loaded barbell resting on a gym floor under a single light.",
      road: "Running shoes on a quiet road that curves toward the morning sun.",
    },
    caption: {
      editorial: "A good day to train with intent.",
      iron: "Green light. Do the work you planned.",
      road: "Legs are ready. Run your planned session.",
    },
  },
  ease: {
    alt: {
      editorial: "A rolled mobility mat, a foam roller and a water bottle on a studio floor.",
      iron: "A mat, foam roller and water bottle on a dim gym floor: an easy session setup.",
      road: "A mat, foam roller and water bottle by the roadside: an easy day setup.",
    },
    caption: {
      editorial: "Easier today. Move well, not hard.",
      iron: "Lighter today. Technique, not top sets.",
      road: "Easy miles or mobility. Save the hard stuff.",
    },
  },
  rest: {
    alt: {
      editorial: "A warm mug, a folded blanket and a glass of water in evening light.",
      iron: "A mug, a folded blanket and water in a quiet, unlit gym: a rest day.",
      road: "A mug, a folded blanket and water at dusk: a rest day.",
    },
    caption: {
      editorial: "Rest is the work today.",
      iron: "Rest day. Recovery is part of the programme.",
      road: "No miles today. Rest, hydrate, sleep.",
    },
  },
  fuel: {
    alt: {
      editorial: "A full bowl of fruit and a glass of water on a sunlit table.",
      iron: "A full bowl of food and a glass of water on a gym floor.",
      road: "A full bowl of fruit and a glass of water by the road.",
    },
    caption: {
      editorial: "Fuel first. Eat enough for the training you do.",
      iron: "Fuel before load. Eat enough to recover.",
      road: "Refuel before you add miles.",
    },
  },
};

export function pickScene(ev: DayEvaluation | null, restDayPermission: boolean): SceneId {
  if (!ev) return "ease";
  const flags = new Set(ev.flags.map((f) => f.id));
  if (flags.has("illness") || ev.status === "red") return flags.has("low_energy") && !flags.has("illness") ? "fuel" : "rest";
  if (flags.has("low_energy")) return "fuel";
  if (ev.status === "yellow" || restDayPermission || flags.size > 0) return "ease";
  return "push";
}

export const sceneSrc = (vibe: PersonaId, scene: SceneId) => `/images/scenes/${vibe}-${scene}.webp`;
