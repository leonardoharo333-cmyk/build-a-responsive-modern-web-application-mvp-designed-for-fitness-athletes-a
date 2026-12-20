import { CircleCheck, CircleAlert, HeartPulse } from "lucide-react";
import { STATUS_META } from "@/lib/readiness";
import type { ReadinessStatus } from "@/lib/types";

export const STATUS_STYLES: Record<ReadinessStatus, { text: string; bg: string; border: string; Icon: typeof CircleCheck }> = {
  green: { text: "text-sage", bg: "bg-sage-soft", border: "border-sage/40", Icon: CircleCheck },
  yellow: { text: "text-amber", bg: "bg-amber-soft", border: "border-amber/40", Icon: CircleAlert },
  red: { text: "text-coral", bg: "bg-coral-soft", border: "border-coral/40", Icon: HeartPulse },
};

/** Status is always icon + label, never color alone. */
export function StatusPill({ status, size = "md" }: { status: ReadinessStatus; size?: "sm" | "md" }) {
  const s = STATUS_STYLES[status];
  const { Icon } = s;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border ${s.border} ${s.bg} ${s.text} ${
        size === "sm" ? "px-2 py-0.5 text-xs" : "px-3 py-1 text-sm"
      } font-medium`}
    >
      <Icon className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} aria-hidden />
      {STATUS_META[status].label}
    </span>
  );
}
