"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Palette } from "lucide-react";
import { PERSONAS, PERSONA_IDS } from "@/lib/personas";
import { useSettings } from "@/lib/storage";
import { Toggle } from "@/components/ui/Toggle";

export function VibeSwitcher() {
  const { settings, update } = useSettings();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Choose vibe"
        className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-muted hover:text-fg"
      >
        <Palette className="h-4 w-4" aria-hidden />
        <span className="hidden md:inline">{PERSONAS[settings.vibe].name}</span>
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Vibe settings"
          className="absolute right-0 top-full z-50 mt-2 w-[min(21rem,calc(100vw-2rem))] rounded-card border border-line bg-surface p-3 shadow-2xl shadow-black/20"
        >
          <p className="px-1 pb-2 text-xs font-medium uppercase tracking-wider text-faint">Vibe</p>
          <div role="radiogroup" aria-label="Vibe" className="space-y-1.5">
            {PERSONA_IDS.map((id) => {
              const p = PERSONAS[id];
              const active = settings.vibe === id;
              return (
                <button
                  key={id}
                  role="radio"
                  aria-checked={active}
                  onClick={() => update({ vibe: id })}
                  className={`flex w-full items-center gap-3 rounded-lg border p-2.5 text-left transition-colors ${
                    active ? "border-accent bg-surface-2" : "border-transparent hover:bg-surface-2"
                  }`}
                >
                  {/* Swatch previews the vibe's own surface, text and accent. */}
                  <span
                    aria-hidden
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border text-sm font-semibold"
                    style={{ background: p.tokens.surface, color: p.tokens.fg, borderColor: p.tokens.line, fontFamily: p.fonts.display }}
                  >
                    Aa
                    <span className="sr-only">preview</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-fg">{p.name}</span>
                    <span className="block text-xs text-muted">{p.tagline}</span>
                  </span>
                  {active && <Check className="h-4 w-4 shrink-0 text-fg" aria-hidden />}
                </button>
              );
            })}
          </div>
          <div className="mt-3 border-t border-line px-1 pt-3">
            <Toggle
              label="Soften on Red/Yellow"
              description="Shift to a calmer palette on adjust or recovery days. Streak counters stay hidden on those days either way."
              checked={settings.softenOnAlert}
              onChange={(v) => update({ softenOnAlert: v })}
            />
          </div>
        </div>
      )}
    </div>
  );
}
