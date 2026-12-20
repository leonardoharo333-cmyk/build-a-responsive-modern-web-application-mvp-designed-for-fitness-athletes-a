# build-a-responsive-modern-web-application-mvp-designed-for-fitness-athletes-a

**Steady** is a readiness and recovery MVP for fitness athletes and creators. A one-minute daily check-in turns training load, sleep, soreness and fueling into a plain-English readiness status. It applies transparent, rule-based flags for fatigue and burnout, overuse injury, low energy availability (RED-S), mental and aesthetic strain, and illness or immune stress.

> Steady provides training-load awareness only. It does **not** diagnose overtraining syndrome, RED-S, injuries, illness or any medical condition.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000 and click **Load Demo Data (14 Days)** to see every flag in action. All data stays in the browser (`localStorage`). There is no database or auth.

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run typecheck` | TypeScript check |
| `npm run check:contrast` | WCAG contrast check of every vibe palette |

## What's inside

- **`/check-in`**: under-60-second form for load (duration × RPE, modality), recovery (sleep, sleep quality, resting HR, mood), joint and tendon soreness, fueling, rest-day guilt, and illness symptoms.
- **`/`**: dashboard with today's status, ACWR, a concrete training adjustment, active flags, content-safe mode, and 14-day trends with a table view.
- **`/method`**: every rule and threshold the engine uses, plus its honest limitations.
- **Support & Resources** drawer pointing to sports medicine physicians, registered dietitians and sports psychologists.

### Readiness engine (`lib/readiness.ts`)

Rule-based and fully explained in the UI:

- Session load = duration × RPE.
- ACWR = 7-day average load ÷ 28-day average, or all history if shorter. It appears once there are 7 days of history.
- Score = 100 minus listed deductions. Green ≥ 75, Yellow ≥ 50, otherwise Red. Safety overrides can only make status more cautious.

### Vibes (`lib/personas.ts`)

Three selectable themes, each with its own layout, card density, copy and check-in order. Switch from the header; the choice is saved in `localStorage`.

- **Iron & Chalk** (default): high-contrast graphite. ACWR is the hero, with a dense metric grid.
- **Editorial Studio**: warm paper and serif type, with a shoot-safe content plan.
- **Road & Miles**: clean daylight. Sleep, resting HR and pacing come first.

**Soften on Red/Yellow** shifts to a calmer palette. Independently of any setting, a Yellow or Red day always turns on content-safe mode and hides every streak counter.

## Accounts, plans and billing

Without any env vars Steady runs in **demo mode** (browser storage only). Add Supabase, Stripe
and Resend to get sign-in, synced history, Plus billing and reminders. See
[docs/SETUP.md](docs/SETUP.md) for setup and the exact free/paid split. The safety core
(check-in, readiness, all flags, Rest-Day Permission, streak pausing, `/method`, Support) is
free and never paywalled.

## Imagery

The dashboard and check-in scenes in `public/images/scenes/` are original illustrations generated
from each vibe's palette (`npm run images`, see `scripts/generate-imagery.ts`). Which scene shows
is decided by `lib/imagery.ts`: training imagery only on a Green day with no flags; illness or Red
shows rest; a low-energy signal shows food and water. To use licensed photography instead, replace
the files keeping the same names and 1600×500 size.

## Stack

Next.js 15 (App Router), React 19, TypeScript 5, Tailwind CSS v4, Recharts, Lucide icons.
