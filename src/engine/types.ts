import type { MatchEvent, WicketKind } from '@/types/domain'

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
  /** Fielder credited on catches, stumpings and run-outs. */
  fielderId?: string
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
  /**
   * Batter left the crease retired (hurt) and has not returned, so the
   * scorecard shows "retired hurt" instead of "not out".
   */
  retiredHurt?: boolean
}

export interface BowlerState {
  playerId: string
  /** Legal balls bowled (wides only count when a wide is not re-bowled). */
  balls: number
  /** Runs conceded (excludes byes and leg-byes). */
  runs: number
  maidens: number
  wickets: number
  dots: number
  economy: number
  /** Wide deliveries bowled, for the scorecard's Wd column. */
  wides: number
  /** No-ball deliveries bowled, for the scorecard's Nb column. */
  noBalls: number
}

export interface FowEntry {
  wicketNumber: number
  teamRuns: number
  over: string
  dismissedPlayerId: string
  dismissedRuns: number
  dismissedBalls: number
}

/**
 * One uninterrupted stand between two batters. A partnership closes when the
 * pair at the crease changes (wicket or retirement) and the trailing one is
 * marked unbroken when the innings ended with that pair still together.
 */
export interface PartnershipEntry {
  /** 1-based ordinal of the stand within the innings. */
  number: number
  /** First batter of the stand, in the order they were together. */
  batter1Id: string
  batter2Id: string
  /** Team runs scored while this pair was together, extras included. */
  runs: number
  /** Deliveries counted toward the over while this pair was together. */
  balls: number
  /** Legal-ball count when the stand began. */
  startBall: number
  /** Legal-ball count when the stand ended; absent when still at the crease. */
  endBall?: number
  unbroken: boolean
}

export interface InningsState {
  runs: number
  wickets: number
  /** Deliveries counted toward overs (legal balls, plus wides when not re-bowled). */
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
  partnerships: PartnershipEntry[]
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
  /** Deliveries per over; defaults to 6. Drives overs notation and quotas. */
  ballsPerOver?: number
  /**
   * When false a wide consumes an over slot instead of being re-bowled.
   * Defaults to true (standard re-bowl).
   */
  wideBallReBowl?: boolean
  /**
   * Timeline annotations for the innings. retire / retire-return events mark
   * batters "retired hurt" in the scorecard.
   */
  actions?: MatchEvent[]
}

/** Per-over aggregates feeding the phase (powerplay/death) splits. */
export interface OverAggregate {
  over: number
  runs: number
  wickets: number
}

export interface PhaseSplit {
  runs: number
  wickets: number
  balls: number
  /** Number of overs actually included in the window. */
  overs: number
}

export interface PhaseSplits {
  powerplay: PhaseSplit
  death: PhaseSplit
  totalOvers: number
}

/** Where the next delivery of an innings belongs. */
export interface NextBallContext {
  /** 1-indexed over number. */
  over: number
  /** Position within the over counting only over-consuming deliveries. */
  ballInOver: number
  strikerId: string
  nonStrikerId: string
  bowlerId: string
  /** True when the previous delivery was a no-ball and free hits are on. */
  isFreeHit: boolean
}
