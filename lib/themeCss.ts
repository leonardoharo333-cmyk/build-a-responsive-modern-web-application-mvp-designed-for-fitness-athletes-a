import { DEFAULT_PERSONA, PERSONAS, type Persona, type ThemeTokens } from "./personas";

function vars(t: ThemeTokens): string {
  return [
    `color-scheme:${t.scheme}`,
    `--ink:${t.ink}`,
    `--surface:${t.surface}`,
    `--surface-2:${t.surface2}`,
    `--line:${t.line}`,
    `--fg:${t.fg}`,
    `--muted:${t.muted}`,
    `--faint:${t.faint}`,
    `--sage:${t.sage}`,
    `--amber:${t.amber}`,
    `--coral:${t.coral}`,
    `--accent:${t.accent}`,
    `--on-accent:${t.onAccent}`,
    ...t.series.map((s, i) => `--series-${i + 1}:${s}`),
  ].join(";");
}

function shape(p: Persona): string {
  return [
    `--f-display:${p.fonts.display}`,
    `--f-body:${p.fonts.body}`,
    `--f-num:${p.fonts.numeric}`,
    `--r-card:${p.shape.radius}`,
    `--card-pad:${p.shape.pad}`,
    `--stack-gap:${p.shape.gap}`,
  ].join(";");
}

/**
 * Deterministic CSS for every vibe, rendered once by the (server) root layout.
 * `html` with no data-vibe falls back to the default persona, so no-JS still looks right.
 */
export function buildThemeCss(): string {
  const d = PERSONAS[DEFAULT_PERSONA];
  const blocks = [`:root{${vars(d.tokens)};${shape(d)}}`];
  for (const p of Object.values(PERSONAS)) {
    blocks.push(`html[data-vibe="${p.id}"]{${vars(p.tokens)};${shape(p)}}`);
    blocks.push(`html[data-vibe="${p.id}"][data-soft="true"]{${vars(p.soft)}}`);
  }
  return blocks.join("\n");
}

/**
 * Runs before first paint: applies the saved vibe (and the last known "soft" state) to <html>
 * so there's no flash of the wrong theme. React never renders these attributes, so they can't
 * cause a hydration mismatch.
 */
export const PREPAINT_SCRIPT = `(function(){try{var d=document.documentElement;var s=JSON.parse(localStorage.getItem("steady.settings.v1")||"{}");var u=JSON.parse(localStorage.getItem("steady.ui.v1")||"{}");var ids=${JSON.stringify(
  Object.keys(PERSONAS),
)};d.setAttribute("data-vibe",ids.indexOf(s.vibe)>-1?s.vibe:"${DEFAULT_PERSONA}");if(u.soft&&s.softenOnAlert!==false)d.setAttribute("data-soft","true");}catch(e){}})();`;
