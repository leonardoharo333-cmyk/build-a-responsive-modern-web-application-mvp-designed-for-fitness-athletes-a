import { BatteryLow, Bone, Brain, ChevronRight, Leaf, Moon, Thermometer } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import type { Persona } from "@/lib/personas";
import type { Flag, FlagId } from "@/lib/types";

const ICONS: Record<FlagId, typeof Moon> = {
  fatigue_burnout: Moon,
  overuse_injury: Bone,
  low_energy: BatteryLow,
  mental_strain: Brain,
  illness: Thermometer,
};

/**
 * All five flags render the same engine output in every variant: title, summary,
 * every rule that fired, and the suggestion. Only the presentation changes.
 */
export function FlagList({ flags, persona, variant }: { flags: Flag[]; persona: Persona; variant: "editorial" | "compact" | "cards" }) {
  const { flagsTitle, flagsSubtitle, flagsEmpty } = persona.copy;

  if (!flags.length) {
    return (
      <Card>
        <CardHeader title={flagsTitle} />
        <p className="flex items-center gap-3 rounded-card bg-sage-soft p-4 text-sm">
          <Leaf className="h-5 w-5 shrink-0 text-sage" aria-hidden />
          {flagsEmpty}
        </p>
      </Card>
    );
  }

  if (variant === "editorial") {
    return (
      <Card>
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-faint">{flagsTitle}</p>
        <p className="mt-1 text-sm text-muted">{flagsSubtitle}</p>
        <ol className="mt-4 divide-y divide-line">
          {flags.map((f, i) => (
            <li key={f.id} className="grid gap-x-8 gap-y-2 py-6 first:pt-3 last:pb-0 md:grid-cols-[3rem_1fr_1fr]">
              <span className="font-display text-3xl leading-none text-faint tabular-nums">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <h3 className="font-display text-xl leading-snug">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{f.summary}</p>
                <ul className="mt-2 space-y-0.5 text-sm">
                  {f.reasons.map((r) => (
                    <li key={r}>— {r}</li>
                  ))}
                </ul>
              </div>
              <p className="border-l-2 border-line pl-4 text-sm italic leading-relaxed text-muted md:self-start">{f.suggestion}</p>
            </li>
          ))}
        </ol>
      </Card>
    );
  }

  if (variant === "compact") {
    return (
      <Card>
        <CardHeader title={`${flagsTitle} · ${flags.length}/5`} subtitle={flagsSubtitle} />
        <ul className="divide-y divide-line border-y border-line">
          {flags.map((f) => {
            const Icon = ICONS[f.id];
            return (
              <li key={f.id}>
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-center gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
                    <Icon className="h-4 w-4 shrink-0 text-amber" aria-hidden />
                    <span className="w-48 shrink-0 text-sm font-semibold">{f.title}</span>
                    <span className="hidden min-w-0 flex-1 truncate text-sm text-muted sm:block">{f.reasons[0]}</span>
                    <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-faint transition-transform group-open:rotate-90" aria-hidden />
                  </summary>
                  <div className="pb-3 pl-7 text-sm">
                    <p className="text-muted">{f.summary}</p>
                    <ul className="mt-1.5 space-y-0.5 font-num text-[13px]">
                      {f.reasons.map((r) => (
                        <li key={r}>› {r}</li>
                      ))}
                    </ul>
                    <p className="mt-2 text-muted">
                      <span className="font-semibold text-fg">Try: </span>
                      {f.suggestion}
                    </p>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader title={flagsTitle} subtitle={flagsSubtitle} />
      <ul className="grid gap-3 md:grid-cols-2">
        {flags.map((f) => {
          const Icon = ICONS[f.id];
          return (
            <li key={f.id} className="rounded-card border border-line bg-surface-2 p-4">
              <div className="flex items-center gap-2">
                <Icon className="h-4 w-4 text-amber" aria-hidden />
                <h3 className="text-sm font-semibold">{f.title}</h3>
              </div>
              <p className="mt-1.5 text-sm text-muted">{f.summary}</p>
              <ul className="mt-2 space-y-0.5 text-sm">
                {f.reasons.map((r) => (
                  <li key={r}>· {r}</li>
                ))}
              </ul>
              <p className="mt-2.5 border-t border-line pt-2.5 text-sm text-muted">
                <span className="font-medium text-fg">Try: </span>
                {f.suggestion}
              </p>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
