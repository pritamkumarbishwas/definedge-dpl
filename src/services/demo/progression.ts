import { countsTowardOver, formatOvers, rotateStrike } from '@/engine'
import type { NextBallContext } from '@/engine'
import type { BallEvent, MatchEvent } from '@/types/domain'

/** A delivery that does not count as a legal ball faced. */
export function isLegalDelivery(event: Pick<BallEvent, 'extraType'>): boolean {
  return event.extraType !== 'wide' && event.extraType !== 'no-ball'
}

/** Runs physically run by the batters on a delivery (drives strike rotation). */
function runsRun(event: BallEvent): number {
  const ran =
    event.extraType === 'bye' || event.extraType === 'leg-bye'
      ? event.extraRuns
      : 0
  return event.runsOffBat + ran
}

export interface CurrentBatters {
  strikerId: string
  nonStrikerId: string
}

export interface ProgressionOptions {
  /** Deliveries per over; defaults to 6. */
  ballsPerOver?: number
  /** When false a wide consumes an over slot instead of being re-bowled. */
  wideBallReBowl?: boolean
  /**
   * Innings-scoped timeline annotations (swap-strike, retire, retire-return),
   * replayed in timestamp order between deliveries.
   */
  actions?: MatchEvent[]
}

interface TimedEntry {
  at: number
  ball?: BallEvent
  action?: MatchEvent
}

/**
 * Merge deliveries and crease-action annotations into one chronological list.
 * Ties keep insertion order (deliveries first), which matches how a scorer
 * records a ball and then a between-balls action.
 */
function mergeTimeline(
  activeEvents: BallEvent[],
  actions: MatchEvent[],
): TimedEntry[] {
  const entries: TimedEntry[] = []
  for (const ball of activeEvents) {
    entries.push({ at: Date.parse(ball.recordedAt) || 0, ball })
  }
  for (const action of actions) {
    if (
      action.type !== 'swap-strike' &&
      action.type !== 'retire' &&
      action.type !== 'retire-return'
    ) {
      continue
    }
    entries.push({ at: Date.parse(action.createdAt) || 0, action })
  }
  return entries.sort((a, b) => a.at - b.at)
}

/**
 * Replay the progression of an innings' active deliveries — the same rules the
 * seed generator uses — to find who is at the crease now, after the last
 * delivery's rotation or replacement, plus any swap-strike and retire actions
 * recorded between deliveries.
 *
 * Retire rule (demo): a retired batter is replaced by the next batter in
 * order; if the retirement is marked as returning, the batter re-enters at the
 * next wicket in place of the dismissed batter.
 *
 * Wicket rule: a delivery's `nextBatterId`, when it names a batter from the
 * XI who is available, walks out in place of the dismissed batter; otherwise
 * the retire queue is used first, then plain batting order.
 */
export function computeCurrentBatters(
  activeEvents: BallEvent[],
  battingIds: readonly string[],
  options: ProgressionOptions = {},
): CurrentBatters | null {
  const { ballsPerOver = 6, wideBallReBowl = true, actions = [] } = options
  const openerStriker = battingIds[0]
  const openerNonStriker = battingIds[1]
  if (!openerStriker || !openerNonStriker) return null

  let striker = openerStriker
  let nonStriker = openerNonStriker
  let nextBatsmanIndex = 2
  /** Batters who retired hurt and are willing to bat again. */
  const awaitingReturn: string[] = []
  /** Batters already given out during the replay. */
  const outIds = new Set<string>()
  /** Batters retired hurt without returning — unavailable to bat again. */
  const retiredOutIds = new Set<string>()

  // Running count of over-consuming deliveries per over, so the last counted
  // delivery of an over is recognised as the over-ending one.
  const countedInOver = new Map<number, number>()

  const applyAction = (action: MatchEvent) => {
    const playerId = action.payload?.playerId
    if (action.type === 'swap-strike') {
      const tmp = striker
      striker = nonStriker
      nonStriker = tmp
      return
    }
    if (!playerId) return
    if (action.type === 'retire') {
      if (playerId !== striker && playerId !== nonStriker) return
      const replacement = battingIds[nextBatsmanIndex] as string | undefined
      if (replacement) nextBatsmanIndex += 1
      if (playerId === striker) {
        if (replacement) striker = replacement
      } else if (replacement) {
        nonStriker = replacement
      }
      if (action.payload?.returns !== false) {
        awaitingReturn.push(playerId)
      } else {
        retiredOutIds.add(playerId)
      }
      return
    }
    if (action.type === 'retire-return') {
      // The batter re-enters at the next wicket (handled below); idempotent
      // for batters who retired marked as returning.
      retiredOutIds.delete(playerId)
      if (!awaitingReturn.includes(playerId)) {
        awaitingReturn.push(playerId)
      }
    }
  }

  for (const entry of mergeTimeline(activeEvents, actions)) {
    if (entry.action) {
      applyAction(entry.action)
      continue
    }
    const event = entry.ball as BallEvent
    const consumes = countsTowardOver(event.extraType, wideBallReBowl)
    if (consumes) {
      countedInOver.set(event.over, (countedInOver.get(event.over) ?? 0) + 1)
    }
    const overEnded = consumes && countedInOver.get(event.over) === ballsPerOver

    if (event.isWicket) {
      outIds.add(event.dismissedPlayerId ?? event.strikerId)
      let replacement: string | undefined
      const requested = event.nextBatterId
      if (
        requested &&
        battingIds.includes(requested) &&
        !outIds.has(requested) &&
        !retiredOutIds.has(requested) &&
        requested !== striker &&
        requested !== nonStriker
      ) {
        replacement = requested
        const requestedIndex = battingIds.indexOf(requested)
        if (requestedIndex >= nextBatsmanIndex) {
          nextBatsmanIndex = requestedIndex + 1
        }
      } else if (awaitingReturn.length > 0) {
        replacement = awaitingReturn.shift()
      } else {
        replacement = battingIds[nextBatsmanIndex]
        if (replacement) nextBatsmanIndex += 1
      }
      if (replacement) {
        const queueIndex = awaitingReturn.indexOf(replacement)
        if (queueIndex >= 0) awaitingReturn.splice(queueIndex, 1)
        if (event.dismissedPlayerId === nonStriker) {
          nonStriker = replacement
        } else {
          striker = replacement
        }
      }
      if (overEnded) {
        const swap = striker
        striker = nonStriker
        nonStriker = swap
      }
    } else if (event.extraType === 'wide') {
      // A wide leaves the batters where they are, but an unre-bowled wide can
      // still complete the over and swap the ends.
      if (overEnded) {
        const swap = striker
        striker = nonStriker
        nonStriker = swap
      }
    } else {
      ;[striker, nonStriker] = rotateStrike(striker, nonStriker, {
        ranOdd: runsRun(event) % 2 === 1,
        overEnded,
      })
    }
  }

  return { strikerId: striker, nonStrikerId: nonStriker }
}

export interface NextBallRules {
  ballsPerOver?: number
  wideBallReBowl?: boolean
  freeHitOnNoBall?: boolean
}

export interface ExplicitContext {
  strikerId?: string
  nonStrikerId?: string
  bowlerId?: string
}

/** Choose the bowler for a new over: not the previous over's bowler, under the
 * per-bowler ball limit, fewest balls bowled so far (deterministic tie-break). */
function pickBowler(
  bowlingIds: readonly string[],
  activeEvents: BallEvent[],
  previousBowlerId: string | null,
  maxBallsPerBowler: number,
): string {
  const ballsByBowler = bowlerBallCounts(activeEvents)

  const notPrevious = bowlingIds.filter((id) => id !== previousBowlerId)
  const underLimit = notPrevious.filter(
    (id) => (ballsByBowler.get(id) ?? 0) < maxBallsPerBowler,
  )
  const pool =
    underLimit.length > 0
      ? underLimit
      : notPrevious.length > 0
        ? notPrevious
        : [...bowlingIds]

  let best: string | undefined
  let bestBalls = Number.POSITIVE_INFINITY
  for (const id of pool) {
    const balls = ballsByBowler.get(id) ?? 0
    if (balls < bestBalls) {
      best = id
      bestBalls = balls
    }
  }
  return best ?? (bowlingIds[0] as string)
}

/** Legal-delivery count per bowler id across the active events. */
export function bowlerBallCounts(
  activeEvents: BallEvent[],
): Map<string, number> {
  const ballsByBowler = new Map<string, number>()
  for (const event of activeEvents) {
    if (isLegalDelivery(event)) {
      ballsByBowler.set(
        event.bowlerId,
        (ballsByBowler.get(event.bowlerId) ?? 0) + 1,
      )
    }
  }
  return ballsByBowler
}

export interface BowlerFigures {
  playerId: string
  balls: number
  /** Runs conceded, excluding byes and leg-byes. */
  runs: number
  /** Wickets, excluding run-outs. */
  wickets: number
  /** Legal balls bowled, counting unre-bowled wides. */
  countedBalls: number
  overs: string
  economy: number
}

/** Figures for one bowler across the innings, for the end-of-over dialog. */
export function bowlerFigures(
  activeEvents: BallEvent[],
  playerId: string,
  ballsPerOver = 6,
  wideBallReBowl = true,
): BowlerFigures {
  let balls = 0
  let countedBalls = 0
  let runs = 0
  let wickets = 0
  for (const event of activeEvents) {
    if (event.bowlerId !== playerId) continue
    if (isLegalDelivery(event)) balls += 1
    if (countsTowardOver(event.extraType, wideBallReBowl)) countedBalls += 1
    const charged =
      event.extraType === 'bye' || event.extraType === 'leg-bye'
        ? 0
        : event.totalRuns
    runs += charged
    if (event.isWicket && event.wicketKind !== 'run-out') wickets += 1
  }
  return {
    playerId,
    balls,
    runs,
    wickets,
    countedBalls,
    overs: formatOvers(countedBalls, ballsPerOver),
    economy: countedBalls > 0 ? (runs * ballsPerOver) / countedBalls : 0,
  }
}

export interface BowlerEligibility {
  eligible: boolean
  reason?: string
}

/**
 * Availability rules for the end-of-over bowler dialog: must be in the
 * bowling XI, under the per-bowler quota, and not bowl consecutive overs
 * (unless every other eligible bowler is blocked).
 */
export function validateBowlerSelection(
  bowlingIds: readonly string[],
  activeEvents: BallEvent[],
  previousBowlerId: string | null,
  maxBallsPerBowler: number,
  candidateId: string,
): BowlerEligibility {
  if (!bowlingIds.includes(candidateId)) {
    return { eligible: false, reason: 'Not in the bowling XI.' }
  }
  const ballsByBowler = bowlerBallCounts(activeEvents)
  const bowled = ballsByBowler.get(candidateId) ?? 0
  if (bowled >= maxBallsPerBowler) {
    return { eligible: false, reason: 'Has bowled their full quota.' }
  }
  if (candidateId === previousBowlerId) {
    const others = bowlingIds.filter(
      (id) =>
        id !== previousBowlerId &&
        (ballsByBowler.get(id) ?? 0) < maxBallsPerBowler,
    )
    if (others.length > 0) {
      return { eligible: false, reason: 'Cannot bowl consecutive overs.' }
    }
  }
  return { eligible: true }
}

/**
 * Resolve where the next delivery belongs: over number, ball number, the
 * batters at the crease, the bowler, and whether it follows a no-ball.
 * Returns null when the line-ups are insufficient to score. Explicit context
 * (chosen bowler, post-swap batters) overrides the derived values.
 */
export function computeNextBallContext(options: {
  activeEvents: BallEvent[]
  battingIds: readonly string[]
  bowlingIds: readonly string[]
  maxBallsPerBowler: number
  rules?: NextBallRules
  actions?: MatchEvent[]
  explicit?: ExplicitContext
}): NextBallContext | null {
  const {
    activeEvents,
    battingIds,
    bowlingIds,
    maxBallsPerBowler,
    rules = {},
    actions = [],
    explicit = {},
  } = options
  const {
    ballsPerOver = 6,
    wideBallReBowl = true,
    freeHitOnNoBall = true,
  } = rules

  const batters = computeCurrentBatters(activeEvents, battingIds, {
    ballsPerOver,
    wideBallReBowl,
    actions,
  })
  const [firstBowler] = bowlingIds
  if (!batters || !firstBowler) return null

  const last = activeEvents[activeEvents.length - 1]
  let over = 1
  let countedInOver = 0
  if (last) {
    over = last.over
    countedInOver = activeEvents.filter(
      (event) =>
        event.over === over &&
        countsTowardOver(event.extraType, wideBallReBowl),
    ).length
    if (countedInOver >= ballsPerOver) {
      over += 1
      countedInOver = 0
    }
  }

  // ballInOver counts only over-consuming deliveries, so a wide or no-ball
  // carries the position number of the next legal ball (matching the seed
  // generator's convention).
  const ballInOver = countedInOver + 1

  const bowlerId =
    explicit.bowlerId ??
    (last && over === last.over
      ? last.bowlerId
      : pickBowler(
          bowlingIds,
          activeEvents,
          last?.bowlerId ?? null,
          maxBallsPerBowler,
        ))

  return {
    over,
    ballInOver,
    strikerId: explicit.strikerId ?? batters.strikerId,
    nonStrikerId: explicit.nonStrikerId ?? batters.nonStrikerId,
    bowlerId,
    isFreeHit: freeHitOnNoBall && last?.extraType === 'no-ball',
  }
}
