/**
 * WCAG contrast check for every persona palette (normal + soft).
 * Run: npx tsx scripts/check-contrast.ts   (exits 1 on any failure)
 */
import { PERSONAS } from "../lib/personas";
import type { ThemeTokens } from "../lib/personas";

function hex(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function lum([r, g, b]: [number, number, number]) {
  const f = (c: number) => {
    c /= 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function ratio(a: string | [number, number, number], b: string | [number, number, number]) {
  const la = lum(typeof a === "string" ? hex(a) : a);
  const lb = lum(typeof b === "string" ? hex(b) : b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
/** The "-soft" tint: color at 13% over a background. */
function tint(c: string, bg: string, a = 0.13): [number, number, number] {
  const x = hex(c), y = hex(bg);
  return [0, 1, 2].map((i) => Math.round(x[i] * a + y[i] * (1 - a))) as [number, number, number];
}

let failed = 0;
function check(name: string, t: ThemeTokens) {
  const rows: [string, number, number][] = [];
  for (const bg of ["ink", "surface", "surface2"] as const) {
    for (const fg of ["fg", "muted", "faint"] as const) rows.push([`${fg} on ${bg}`, ratio(t[fg], t[bg]), 4.5]);
    for (const s of ["sage", "amber", "coral"] as const) rows.push([`${s} on ${bg}`, ratio(t[s], t[bg]), 4.5]);
  }
  for (const s of ["sage", "amber", "coral"] as const) {
    rows.push([`${s} on ${s}-soft`, ratio(t[s], tint(t[s], t.surface)), 4.5]);
    rows.push([`fg on ${s}-soft`, ratio(t.fg, tint(t[s], t.surface)), 4.5]);
    rows.push([`muted on ${s}-soft`, ratio(t.muted, tint(t[s], t.surface)), 4.5]);
  }
  rows.push(["onAccent on accent", ratio(t.onAccent, t.accent), 4.5]);
  t.series.forEach((s, i) => rows.push([`series-${i + 1} on surface (graphic)`, ratio(s, t.surface), 3]));
  const bad = rows.filter(([, r, min]) => r < min);
  failed += bad.length;
  const worst = rows.reduce((a, b) => (b[1] / b[2] < a[1] / a[2] ? b : a));
  console.log(`${bad.length ? "FAIL" : "PASS"}  ${name.padEnd(18)} worst: ${worst[0]} ${worst[1].toFixed(2)}:1 (min ${worst[2]})`);
  bad.forEach(([n, r, min]) => console.log(`        ✗ ${n}: ${r.toFixed(2)} < ${min}`));
}

for (const p of Object.values(PERSONAS)) {
  check(p.name, p.tokens);
  check(`${p.name} soft`, p.soft);
}
process.exit(failed ? 1 : 0);
