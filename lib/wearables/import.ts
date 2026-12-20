/**
 * Manual fallback: import daily sleep / resting HR / HRV from a CSV or JSON export
 * (Apple Health export via a shortcut, Garmin, Polar, a spreadsheet...). Runs in the browser.
 *
 * Accepted columns / keys (case-insensitive, extra columns ignored):
 *   date (YYYY-MM-DD, required), sleep_hours | sleep, resting_hr | rhr, hrv | hrv_rmssd_ms
 * Vendor "scores" are ignored on purpose.
 */
export interface ImportedDay {
  date: string;
  sleep_hours: number | null;
  resting_hr: number | null;
  hrv_rmssd_ms: number | null;
}

export interface ImportParse {
  rows: ImportedDay[];
  errors: string[];
}

const ALIASES: Record<string, keyof Omit<ImportedDay, "date"> | "date"> = {
  date: "date", day: "date",
  sleep_hours: "sleep_hours", sleep: "sleep_hours", sleep_h: "sleep_hours", hours_slept: "sleep_hours",
  resting_hr: "resting_hr", rhr: "resting_hr", resting_heart_rate: "resting_hr",
  hrv: "hrv_rmssd_ms", hrv_rmssd_ms: "hrv_rmssd_ms", hrv_ms: "hrv_rmssd_ms",
};

export const MAX_IMPORT_ROWS = 400;

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') (cur += '"'), i++;
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === "," || ch === ";" || ch === "\t") out.push(cur), (cur = "");
    else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

function toRecords(text: string): Record<string, unknown>[] {
  const t = text.trim().replace(/^\uFEFF/, "");
  if (t.startsWith("[") || t.startsWith("{")) {
    const j = JSON.parse(t) as unknown;
    const arr = Array.isArray(j) ? j : Array.isArray((j as { data?: unknown }).data) ? (j as { data: unknown[] }).data : [];
    return arr.filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null);
  }
  const lines = t.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const head = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[\s()-]+/g, "_").replace(/_+$/, ""));
  return lines.slice(1).map((l) => Object.fromEntries(splitCsvLine(l).map((v, i) => [head[i] ?? `c${i}`, v])));
}

function parseNum(v: unknown, min: number, max: number): number | null | "bad" {
  if (v === undefined || v === null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  if (!Number.isFinite(n)) return "bad";
  return n >= min && n <= max ? n : "bad";
}

export function parseImport(text: string, today: string): ImportParse {
  const errors: string[] = [];
  let records: Record<string, unknown>[];
  try {
    records = toRecords(text);
  } catch {
    return { rows: [], errors: ["That file isn't valid JSON or CSV."] };
  }
  if (!records.length) return { rows: [], errors: ["No rows found. The first line should be a header like: date,sleep_hours,resting_hr,hrv"] };
  if (records.length > MAX_IMPORT_ROWS) errors.push(`Only the last ${MAX_IMPORT_ROWS} rows were read.`);
  const byDate = new Map<string, ImportedDay>();
  records.slice(-MAX_IMPORT_ROWS).forEach((r, i) => {
    const m: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(r)) {
      const key = ALIASES[k.toLowerCase().trim().replace(/[\s-]+/g, "_")];
      if (key) m[key] = v;
    }
    const line = i + 2;
    const date = String(m.date ?? "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return void errors.push(`Row ${line}: missing or invalid date (use YYYY-MM-DD).`);
    if (date > today) return void errors.push(`Row ${line}: ${date} is in the future.`);
    const sleep = parseNum(m.sleep_hours, 0.5, 24);
    const hr = parseNum(m.resting_hr, 25, 220);
    const hrv = parseNum(m.hrv_rmssd_ms, 1, 300);
    if (sleep === "bad") errors.push(`Row ${line}: sleep hours out of range (0.5–24).`);
    if (hr === "bad") errors.push(`Row ${line}: resting HR out of range (25–220).`);
    if (hrv === "bad") errors.push(`Row ${line}: HRV out of range (1–300 ms).`);
    const row = {
      date,
      sleep_hours: sleep === "bad" || sleep === null ? null : Math.round(sleep * 100) / 100,
      resting_hr: hr === "bad" || hr === null ? null : Math.round(hr),
      hrv_rmssd_ms: hrv === "bad" || hrv === null ? null : Math.round(hrv * 10) / 10,
    };
    if (row.sleep_hours === null && row.resting_hr === null && row.hrv_rmssd_ms === null) return;
    byDate.set(date, row);
  });
  return { rows: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)), errors: errors.slice(0, 20) };
}
