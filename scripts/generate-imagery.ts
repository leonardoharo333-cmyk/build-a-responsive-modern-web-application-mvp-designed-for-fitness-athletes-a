/**
 * Generates the dashboard / check-in scene images in public/images/scenes/.
 *
 *   npm run images
 *
 * Original illustrations (no stock photos, no licensing questions): each vibe's backdrop
 * (editorial studio, iron gym, road) combined with a foreground for today's state:
 *
 *   push  green, no flags         training kit, ready to go
 *   ease  yellow / rest-day perm.  mobility mat, foam roller, water
 *   rest  red / illness            mug, blanket, evening light
 *   fuel  low-energy (RED-S) flag  a real meal and water
 *
 * Colors come from lib/personas.ts (recovery scenes use the vibe's soft palette), so the
 * images stay in step with the themes. Output is WebP at 1600×500; next/image resizes it.
 * To use real photography instead, drop files with the same names into the folder.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { PERSONAS, type PersonaId, type ThemeTokens } from "../lib/personas";
import { SCENES, type SceneId } from "../lib/imagery";

const W = 1600;
const H = 500;
const OUT = path.join(process.cwd(), "public/images/scenes");

// ------------------------------------------------------------------ color helpers

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hex(a);
  const [r2, g2, b2] = hex(b);
  const m = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, "0");
  return `#${m(r1, r2)}${m(g1, g2)}${m(b1, b2)}`;
}

interface Pal {
  dark: boolean;
  wall: string;
  wall2: string;
  floor: string;
  line: string;
  ink: string; // main object color
  ink2: string; // secondary object color
  accent: string;
  accent2: string;
  water: string;
  light: string;
}

function palette(t: ThemeTokens): Pal {
  const dark = t.scheme === "dark";
  return {
    dark,
    wall: dark ? mix(t.surface, "#000000", 0.15) : mix(t.ink, t.line, 0.35),
    wall2: dark ? mix(t.surface2, t.line, 0.4) : mix(t.ink, "#ffffff", 0.45),
    floor: dark ? mix(t.ink, "#000000", 0.2) : mix(t.line, t.faint, 0.25),
    line: dark ? mix(t.line, t.surface2, 0.3) : mix(t.line, t.faint, 0.45),
    ink: dark ? mix(t.surface2, t.faint, 0.35) : mix(t.fg, t.muted, 0.25),
    ink2: dark ? mix(t.line, t.faint, 0.5) : mix(t.muted, t.line, 0.45),
    accent: mix(t.series[0], dark ? t.surface : t.surface, dark ? 0.25 : 0.2),
    accent2: mix(t.sage, dark ? t.surface : "#ffffff", 0.15),
    water: mix(t.series[0], dark ? t.surface : "#ffffff", dark ? 0.55 : 0.6),
    light: dark ? "#ffffff" : mix(t.surface, "#ffffff", 0.6),
  };
}

// ------------------------------------------------------------------ backdrops

function backdrop(vibe: PersonaId, p: Pal, evening: boolean): string {
  if (vibe === "iron") {
    const seams = Array.from({ length: 11 }, (_, i) => `<line x1="${i * 160}" y1="392" x2="${i * 160 - 60}" y2="${H}" stroke="${p.line}" stroke-width="2"/>`).join("");
    return `
      <defs>
        <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.wall2}"/><stop offset="1" stop-color="${p.wall}"/></linearGradient>
        <radialGradient id="spot" cx="0.7" cy="0.35" r="0.55"><stop offset="0" stop-color="#ffffff" stop-opacity="${evening ? 0.035 : 0.09}"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#wall)"/>
      ${Array.from({ length: 6 }, (_, i) => `<rect x="${80 + i * 270}" y="60" width="230" height="300" rx="6" fill="none" stroke="${p.line}" stroke-opacity="0.45" stroke-width="2"/>`).join("")}
      <rect y="390" width="${W}" height="${H - 390}" fill="${p.floor}"/>
      <line x1="0" y1="391" x2="${W}" y2="391" stroke="${p.line}" stroke-width="3"/>
      ${seams}
      <rect width="${W}" height="${H}" fill="url(#spot)"/>`;
  }
  if (vibe === "road") {
    const sky1 = evening ? mix(p.wall, "#b9c4d6", 0.5) : mix(p.wall2, "#cfe0f2", 0.5);
    const sun = evening
      ? `<circle cx="1180" cy="112" r="34" fill="${p.light}" opacity="0.9"/><circle cx="1196" cy="102" r="30" fill="${sky1}"/>`
      : `<circle cx="1210" cy="150" r="58" fill="${mix(p.light, "#ffe9b8", 0.55)}" opacity="0.95"/>`;
    return `
      <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky1}"/><stop offset="1" stop-color="${p.wall2}"/></linearGradient></defs>
      <rect width="${W}" height="${H}" fill="url(#sky)"/>
      ${sun}
      <path d="M0 300 C 260 240 520 270 760 250 S 1250 210 1600 260 L1600 500 L0 500Z" fill="${mix(p.wall, p.ink2, 0.35)}"/>
      <path d="M0 340 C 300 300 640 330 900 310 S 1380 290 1600 320 L1600 500 L0 500Z" fill="${mix(p.wall, p.ink2, 0.6)}"/>
      <path d="M560 500 C 700 430 860 360 930 300 L948 300 C 900 370 840 440 860 500Z" fill="${mix(p.wall2, p.floor, 0.35)}"/>
      <path d="M700 500 C 790 440 880 370 939 302" stroke="${p.light}" stroke-width="4" stroke-dasharray="22 26" fill="none" opacity="0.85"/>`;
  }
  // editorial: quiet studio wall with window light
  const lightOpacity = evening ? 0.18 : 0.55;
  return `
    <rect width="${W}" height="${H}" fill="${p.wall}"/>
    <polygon points="260,40 520,40 760,500 420,500" fill="${p.light}" opacity="${lightOpacity}"/>
    <polygon points="560,40 700,40 980,500 800,500" fill="${p.light}" opacity="${lightOpacity * 0.7}"/>
    <rect y="400" width="${W}" height="100" fill="${p.floor}" opacity="0.55"/>
    <line x1="0" y1="400" x2="${W}" y2="400" stroke="${p.line}" stroke-width="2"/>
    <g opacity="0.8">
      <path d="M150 400 C 140 330 170 280 150 230" stroke="${p.ink2}" stroke-width="5" fill="none"/>
      <ellipse cx="130" cy="290" rx="34" ry="12" transform="rotate(-35 130 290)" fill="${p.accent2}" opacity="0.7"/>
      <ellipse cx="172" cy="255" rx="34" ry="12" transform="rotate(30 172 255)" fill="${p.accent2}" opacity="0.7"/>
      <ellipse cx="140" cy="226" rx="28" ry="10" transform="rotate(-50 140 226)" fill="${p.accent2}" opacity="0.7"/>
      <path d="M118 400 L128 352 L172 352 L182 400Z" fill="${p.ink2}"/>
    </g>`;
}

const ground = (vibe: PersonaId) => (vibe === "road" ? 470 : vibe === "iron" ? 432 : 438);
const shadow = (cx: number, y: number, rx: number, p: Pal) => `<ellipse cx="${cx}" cy="${y + 4}" rx="${rx}" ry="${rx * 0.09}" fill="#000" opacity="${p.dark ? 0.45 : 0.12}"/>`;

// ------------------------------------------------------------------ foregrounds

function push(vibe: PersonaId, p: Pal): string {
  const g = ground(vibe);
  if (vibe === "iron") {
    const y = g - 105; // bar height (plates resting on floor)
    const plate = (x: number, h: number, w: number, fill: string) => `<rect x="${x}" y="${y - h / 2}" width="${w}" height="${h}" rx="7" fill="${fill}" stroke="${mix(fill, "#000000", 0.4)}" stroke-width="2"/>`;
    return `
      ${shadow(1130, g, 420, p)}
      <rect x="720" y="${y - 6}" width="820" height="12" rx="6" fill="${mix(p.ink, "#ffffff", 0.25)}"/>
      ${plate(808, 210, 40, p.accent)}${plate(852, 210, 40, p.ink)}${plate(896, 150, 26, p.ink2)}
      ${plate(1324, 150, 26, p.ink2)}${plate(1354, 210, 40, p.ink)}${plate(1398, 210, 40, p.accent)}
      <rect x="926" y="${y - 14}" width="20" height="28" rx="4" fill="${mix(p.ink, "#ffffff", 0.4)}"/>
      <rect x="1300" y="${y - 14}" width="20" height="28" rx="4" fill="${mix(p.ink, "#ffffff", 0.4)}"/>`;
  }
  if (vibe === "road") {
    const shoe = (x: number, flip: number) => `
      <g transform="translate(${x} ${g - 12}) scale(${flip} 1)">
        <path d="M0 0 L0 -44 C 10 -64 40 -70 60 -62 L74 -40 C 110 -34 140 -26 150 -10 L150 0Z" fill="${p.accent}"/>
        <path d="M0 0 L150 0 L150 8 L0 8Z" fill="${p.light}"/>
        <path d="M28 -52 L60 -40 M34 -60 L66 -48" stroke="${p.light}" stroke-width="5" stroke-linecap="round"/>
      </g>`;
    return `${shadow(1210, g, 190, p)}${shoe(1060, 1)}${shoe(1230, 1)}
      <g transform="translate(1440 ${g})"><rect x="-6" y="-150" width="12" height="150" fill="${p.ink2}"/><rect x="-34" y="-150" width="68" height="44" rx="6" fill="${p.light}" stroke="${p.ink2}" stroke-width="3"/><rect x="-18" y="-136" width="36" height="16" rx="3" fill="${p.accent}"/></g>`;
  }
  // editorial: two kettlebells and a jump rope
  const kb = (cx: number, r: number, fill: string) => `
    <path d="M${cx - r * 0.55} ${g - r * 1.55} C ${cx - r * 0.6} ${g - r * 2.35}, ${cx + r * 0.6} ${g - r * 2.35}, ${cx + r * 0.55} ${g - r * 1.55}" stroke="${fill}" stroke-width="${r * 0.26}" fill="none" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${g - r * 0.92}" r="${r}" fill="${fill}"/>
    <rect x="${cx - r * 0.55}" y="${g - 10}" width="${r * 1.1}" height="10" rx="4" fill="${mix(fill, "#000000", 0.25)}"/>`;
  return `${shadow(1100, g, 260, p)}${kb(1040, 78, p.ink)}${kb(1210, 58, p.accent)}
    <path d="M1290 ${g - 4} C 1350 ${g - 60} 1420 ${g + 4} 1460 ${g - 30} S 1530 ${g - 10} 1540 ${g - 4}" stroke="${p.ink2}" stroke-width="5" fill="none"/>
    <rect x="1276" y="${g - 18}" width="18" height="40" rx="8" transform="rotate(-60 1285 ${g})" fill="${p.ink}"/>`;
}

function ease(vibe: PersonaId, p: Pal): string {
  const g = ground(vibe);
  return `
    ${shadow(1150, g, 330, p)}
    <rect x="860" y="${g - 70}" width="300" height="70" rx="35" fill="${p.accent2}"/>
    <circle cx="895" cy="${g - 35}" r="35" fill="${mix(p.accent2, "#000000", 0.12)}"/>
    <path d="M895 ${g - 35} m -22 0 a 22 22 0 1 0 44 0 a 14 14 0 1 0 -28 0 a 7 7 0 1 0 14 0" stroke="${p.accent2}" stroke-width="4" fill="none"/>
    <rect x="1190" y="${g - 58}" width="210" height="58" rx="10" fill="${p.ink2}"/>
    <ellipse cx="1190" cy="${g - 29}" rx="14" ry="29" fill="${mix(p.ink2, "#000000", 0.15)}"/>
    ${Array.from({ length: 6 }, (_, i) => `<line x1="${1212 + i * 32}" y1="${g - 54}" x2="${1212 + i * 32}" y2="${g - 4}" stroke="${mix(p.ink2, "#ffffff", 0.2)}" stroke-width="4" stroke-linecap="round"/>`).join("")}
    <rect x="1440" y="${g - 150}" width="54" height="150" rx="14" fill="${p.water}" opacity="0.9"/>
    <rect x="1450" y="${g - 172}" width="34" height="26" rx="6" fill="${p.ink}"/>
    <rect x="1440" y="${g - 90}" width="54" height="90" rx="14" fill="${mix(p.water, p.accent, 0.35)}" opacity="0.8"/>`;
}

function rest(vibe: PersonaId, p: Pal): string {
  const g = ground(vibe);
  const steam = [0, 1, 2]
    .map((i) => `<path d="M${1150 + i * 30} ${g - 150} c -16 -24 16 -38 0 -62 c -12 -18 10 -30 4 -44" stroke="${p.light}" stroke-width="5" fill="none" stroke-linecap="round" opacity="${p.dark ? 0.35 : 0.8}"/>`)
    .join("");
  return `
    <rect width="${W}" height="${H}" fill="${p.dark ? "#000000" : "#3a3f55"}" opacity="${p.dark ? 0.25 : 0.12}"/>
    ${shadow(1130, g, 330, p)}
    <rect x="830" y="${g - 46}" width="250" height="46" rx="16" fill="${p.ink2}"/>
    <rect x="845" y="${g - 88}" width="225" height="46" rx="16" fill="${p.accent2}"/>
    <rect x="860" y="${g - 128}" width="200" height="44" rx="16" fill="${mix(p.ink2, p.light, 0.35)}"/>
    <path d="M1130 ${g - 140} L1250 ${g - 140} L1240 ${g - 20} C 1238 ${g - 6} 1228 ${g} 1214 ${g} L1166 ${g} C 1152 ${g} 1142 ${g - 6} 1140 ${g - 20}Z" fill="${p.ink}"/>
    <path d="M1250 ${g - 118} c 46 0 46 70 -6 70" stroke="${p.ink}" stroke-width="14" fill="none"/>
    <ellipse cx="1190" cy="${g - 140}" rx="60" ry="9" fill="${mix(p.ink, "#000000", 0.3)}"/>
    ${steam}
    <rect x="1340" y="${g - 120}" width="70" height="120" rx="8" fill="${p.water}" opacity="0.55"/>
    <rect x="1340" y="${g - 70}" width="70" height="70" rx="8" fill="${p.water}" opacity="0.9"/>`;
}

function fuel(vibe: PersonaId, p: Pal): string {
  const g = ground(vibe);
  const fruit = [
    [1035, 92, 26, p.accent2],
    [1080, 100, 30, mix(p.accent, "#e07a3c", 0.55)],
    [1125, 92, 24, mix(p.accent2, "#e8c35a", 0.5)],
    [1165, 98, 26, p.accent],
  ] as const;
  return `
    ${shadow(1150, g, 330, p)}
    ${fruit.map(([x, y, r, c]) => `<circle cx="${x}" cy="${g - y}" r="${r}" fill="${c}"/>`).join("")}
    <path d="M960 ${g - 84} L1240 ${g - 84} C 1230 ${g - 20} 1180 ${g} 1100 ${g} C 1020 ${g} 970 ${g - 20} 960 ${g - 84}Z" fill="${p.ink}"/>
    <path d="M960 ${g - 84} L1240 ${g - 84}" stroke="${mix(p.ink, "#ffffff", 0.3)}" stroke-width="6" stroke-linecap="round"/>
    <path d="M1290 ${g - 190} L1380 ${g - 190} L1368 ${g} L1302 ${g}Z" fill="${p.water}" opacity="0.45"/>
    <path d="M1295 ${g - 130} L1375 ${g - 130} L1368 ${g} L1302 ${g}Z" fill="${p.water}" opacity="0.9"/>
    <path d="M1420 ${g - 20} C 1440 ${g - 90} 1500 ${g - 110} 1540 ${g - 96}" stroke="${mix(p.accent2, "#e8c35a", 0.6)}" stroke-width="26" fill="none" stroke-linecap="round"/>`;
}

const FG: Record<SceneId, (v: PersonaId, p: Pal) => string> = { push, ease, rest, fuel };

// ------------------------------------------------------------------ render

async function main() {
  mkdirSync(OUT, { recursive: true });
  for (const persona of Object.values(PERSONAS)) {
    for (const scene of Object.keys(SCENES) as SceneId[]) {
      const tokens = scene === "push" ? persona.tokens : persona.soft;
      const p = palette(tokens);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${backdrop(persona.id, p, scene === "rest")}${FG[scene](persona.id, p)}</svg>`;
      const file = path.join(OUT, `${persona.id}-${scene}.webp`);
      const buf = await sharp(Buffer.from(svg)).webp({ quality: 82, effort: 6 }).toBuffer();
      writeFileSync(file, buf);
      console.log(`${path.relative(process.cwd(), file)}  ${(buf.length / 1024).toFixed(1)} kB`);
    }
  }
}

void main();
