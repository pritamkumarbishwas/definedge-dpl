# CricketHub

Club cricket management with live ball-by-ball scoring. Demo-data-first: every
feature runs against an in-memory service layer persisted to `localStorage`,
seeded with 5 clubs, 60 players, 9 matches (two live, with full ball-by-ball
histories) and a Winter Cup tournament with standings. The service contracts
are built so a real HTTP backend can be swapped in later without touching
feature code.

## Stack

React 19 · TypeScript 5.9 (strict) · Vite 8 · Tailwind CSS v4 · React Router 8 ·
TanStack Query 5 · Zustand 5 · React Hook Form + Zod · Radix UI primitives ·
Vitest + Testing Library · ESLint + Prettier

## Getting started

```bash
npm install
npm run dev        # http://localhost:5173
```

**Demo sign-in:** password `demo1234` with any email. Seeded users are matched
by email (e.g. `priya.nair@crickethub.demo` — admin); an unrecognised email
signs in as the default admin.

## Scripts

| Command              | Purpose                            |
| -------------------- | ---------------------------------- |
| `npm run dev`        | Vite dev server                    |
| `npm run build`      | Type-check + production build      |
| `npm run preview`    | Preview the production build       |
| `npm test`           | Vitest run (`:watch`, `:coverage`) |
| `npm run lint`       | ESLint (`lint:fix` to repair)      |
| `npm run format`     | Prettier (`format:check` to CI)    |
| `npm run type-check` | `tsc -b`                           |

## Architecture

- **Service layer** (`src/services/`) — typed contracts in `types.ts` with a
  single demo implementation in `demo/`, backed by a `localStorage`-persisted
  store. Feature code only calls `getServices()`. Settings exposes developer
  controls (fail ~30% of calls, add ~1.2s latency) and **Reset demo data**.
- **Scoring engine** (`src/engine/`) — a pure reducer over ball events:
  `reduce(events)` derives the full innings state (batting and bowling figures,
  extras, maidens, fall of wickets, chase target and required rate). No React,
  no store; unit-tested.
- **Innings progression** (`src/services/demo/progression.ts`) — replays
  deliveries to work out what happens next: strike rotation on odd runs,
  batters swapping at the end of an over, the new batter arriving after a
  wicket, bowler rotation (never consecutive overs, per-bowler over limits),
  and free hits after a no-ball.
- **Seed data** (`src/data/`) — a deterministic, PRNG-generated season:
  teams, squads, match schedules, innings simulated ball-by-ball, and
  tournament points.
- **Features** (`src/features/`) — one folder per area: `auth`, `dashboard`,
  `matches`, `players`, `public`, `settings`, `teams`, `tournaments`. Pages
  read through TanStack Query and mutate through the services with cache
  invalidation.
- **App shell** (`src/app/`) — router, `RequireAuth` guard, providers (query
  client, toasts, theme).
- **UI kit** (`src/components/ui/`) — custom components built on Radix
  primitives and Tailwind v4 design tokens.

## Routes

Public: `/` (home), `/login`, `/forgot-password`.

Protected app area (`/app`): dashboard, `matches` (+ `:matchId` with the live
scoring panel), `teams` (+ `:teamId`), `players` (+ `:playerId`),
`tournaments` (+ `:tournamentId` with standings and fixtures), `settings`.

## Testing

53 unit tests across four suites (Vitest + Testing Library):

- `engine/reduce.test.ts` — the innings reducer and chase metrics
- `data/seed.test.ts` — seed invariants (counts, minors private, standings)
- `services/demo/services.test.ts` — auth, matches, scoring, tournaments
- `services/demo/progression.test.ts` — strike rotation, new batters, bowler
  rotation, over rolls, free hits

## Notes

- Demo data lives in `localStorage`; **Settings → Reset demo data** restores
  the original seed.
- Themes: light, dark and system, switched from the app header.
