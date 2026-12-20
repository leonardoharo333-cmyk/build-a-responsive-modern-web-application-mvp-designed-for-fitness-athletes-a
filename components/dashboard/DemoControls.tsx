"use client";

import { Database, Trash2 } from "lucide-react";
import { generateDemoData } from "@/lib/demo";
import { useCheckIns } from "@/lib/storage";

export function DemoControls({ hasData }: { hasData: boolean }) {
  const { replaceAll, clear } = useCheckIns();
  const load = () => {
    if (hasData && !window.confirm("Replace your current check-ins with 14 days of demo data?")) return;
    replaceAll(generateDemoData());
  };
  const wipe = () => {
    if (window.confirm("Delete all check-ins stored in this browser? This can't be undone.")) clear();
  };
  return (
    <div className="flex flex-wrap gap-2">
      <button
        onClick={load}
        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm text-muted hover:text-fg"
      >
        <Database className="h-4 w-4" aria-hidden />
        Load Demo Data (14 Days)
      </button>
      {hasData && (
        <button onClick={wipe} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-faint hover:text-muted">
          <Trash2 className="h-4 w-4" aria-hidden />
          Clear data
        </button>
      )}
    </div>
  );
}
