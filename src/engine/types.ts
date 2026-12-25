import type { WicketKind } from '@/types/domain'

/** Aggregated extra runs for one innings. */
export interface ExtrasSummary {
  wides: number
  noBalls: number
  byes: number
  legByes: number
  penalties: number
  total: number
}

export interface Dismissal {
  kind: WicketKind
  bowlerId?: string
  /** Over at which the wicket fell, e.g. "12.4". */
  over: string
}

export interface BatsmanState {
  playerId: string
  runs: number
  balls: number
  fours: number
  sixes: number
  strikeRate: number
  hasBatted: boolean
  out: boolean
  isStriker: boolean
  dismissal?: Dismissal
}

export interface BowlerState {
  playerId: string
  /** Legal balls bowled. */
  balls: number
  /** Runs conceded (excludes byes and leg-byes). */
  runs: number
  maidens: number
  wickets: number
  dots: number
  economy: number
}

export interface FowEntry {
  wicketNumber: number
  teamRuns: number
  over: string
  dismissedPlayerId: string
  dismissedRuns: number
  dismissedBalls: number
}

export interface InningsState {
  runs: number
  wickets: number
  /** Legal balls faced. */
  balls: number
  /** Completed overs + balls, e.g. "16.2". */
  overs: string
  extras: ExtrasSummary
  batting: BatsmanState[]
  bowling: BowlerState[]
  strikerId: string | null
  nonStrikerId: string | null
  /** Display tokens for the most recent over. */
  currentOver: string[]
  currentOverNumber: number
  fow: FowEntry[]
  isComplete: boolean
  completionReason?: 'overs' | 'all-out' | 'target-reached' | 'declared'
  runRate: number
  boundaryFours: number
  boundarySixes: number
  /** Chase context, present only when a target is supplied. */
  target?: number
  runsRequired?: number
  ballsRemaining?: number
  requiredRunRate?: number
}

export interface ReduceOptions {
  /** Maximum overs for the innings; enables completion by overs. */
  oversLimit?: number | null
  /** Target to chase; enables completion by target and chase metrics. */
  targetRuns?: number | null
  /** Wickets that end the innings. Defaults to 10. */
  allOutWickets?: number
}
