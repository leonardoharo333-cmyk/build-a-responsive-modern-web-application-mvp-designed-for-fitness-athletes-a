"use client";

export interface SegOption<T extends string | number> {
  value: T;
  label: string;
  hint?: string;
}

export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  columns,
}: {
  label: string;
  options: SegOption<T>[];
  value: T;
  onChange: (v: T) => void;
  columns?: number;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-fg">{label}</legend>
      <div
        className="grid gap-2"
        style={{ gridTemplateColumns: `repeat(${columns ?? options.length}, minmax(0, 1fr))` }}
        role="radiogroup"
      >
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={String(o.value)}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(o.value)}
              title={o.hint}
              className={`rounded-xl border px-2 py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                active ? "border-accent bg-surface text-fg font-medium shadow-sm ring-1 ring-accent" : "border-line bg-surface-2 text-muted hover:text-fg"
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
