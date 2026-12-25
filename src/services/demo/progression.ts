import { rotateStrike } from '@/engine'
import type { BallEvent, ExtraType } from '@/types/domain'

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

/**
 * Replay the progression of an innings' active deliveries — the same rules the
 * seed generator uses — to find who is at the crease now, after the last
 * ball's rotation or replacement.
 */
export function computeCurrentBatters(
  activeEvents: BallEvent[],
  battingIds: readonly string[],
): CurrentBatters | null {
  const openerStriker = battingIds[0]
  const openerNonStriker = battingIds[1]
  if (!openerStriker || !openerNonStriker) return null

  let striker = openerStriker
  let nonStriker = openerNonStriker
  let nextBatsmanIndex = 2

  // Running count of legal deliveries per over, so the 6th legal ball of an
  // over is recognised as the over-ending delivery.
  const legalInOver = new Map<number, number>()

  for (const event of activeEvents) {
    const legal = isLegalDelivery(event)
    if (legal) {
      legalInOver.set(event.over, (legalInOver.get(event.over) ?? 0) + 1)
    }
    const overEnded = legal && legalInOver.get(event.over) === 6

    if (event.isWicket) {
      const nextBatsman = battingIds[nextBatsmanIndex]
      if (nextBatsman) {
        if (event.dismissedPlayerId === nonStriker) {
          nonStriker = nextBatsman
        } else {
          striker = nextBatsman
        }
        nextBatsmanIndex += 1
      }
      if (overEnded) {
        const swap = striker
        striker = nonStriker
        nonStriker = swap
      }
    } else if (legal) {
      ;[striker, nonStriker] = rotateStrike(striker, nonStriker, {
        ranOdd: runsRun(event) % 2 === 1,
        overEnded,
      })
    }
    // Wide and no-ball deliveries do not advance the batters.
  }

  return { strikerId: striker, nonStrikerId: nonStriker }
}

export interface NextBallContext {
  over: number
  ballInOver: number
  strikerId: string
  nonStrikerId: string
  bowlerId: string
  isFreeHit: boolean
}

/** Choose the bowler for a new over: not the previous over's bowler, under the
 * per-bowler ball limit, fewest balls bowled so far (deterministic tie-break). */
function pickBowler(
  bowlingIds: readonly string[],
  activeEvents: BallEvent[],
  previousBowlerId: string | null,
  maxBallsPerBowler: number,
): string {
  const ballsByBowler = new Map<string, number>()
  for (const event of activeEvents) {
    if (isLegalDelivery(event)) {
      ballsByBowler.set(
        event.bowlerId,
        (ballsByBowler.get(event.bowlerId) ?? 0) + 1,
      )
    }
  }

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

/**
 * Resolve where the next delivery belongs: over number, ball number, the
 * batters at the crease, the bowler, and whether it follows a no-ball.
 * Returns null when the line-ups are insufficient to score.
 */
export function computeNextBallContext(options: {
  activeEvents: BallEvent[]
  battingIds: readonly string[]
  bowlingIds: readonly string[]
  maxBallsPerBowler: number
  extraType?: ExtraType
}): NextBallContext | null {
  const { activeEvents, battingIds, bowlingIds, maxBallsPerBowler, extraType } =
    options

  const batters = computeCurrentBatters(activeEvents, battingIds)
  const [firstBowler] = bowlingIds
  if (!batters || !firstBowler) return null

  const last = activeEvents[activeEvents.length - 1]
  let over = 1
  let legalInOver = 0
  if (last) {
    over = last.over
    legalInOver = activeEvents.filter(
      (event) => event.over === over && isLegalDelivery(event),
    ).length
    if (legalInOver >= 6) {
      over += 1
      legalInOver = 0
    }
  }

  const newBallLegal = extraType !== 'wide' && extraType !== 'no-ball'
  const ballInOver = Math.max(1, legalInOver + (newBallLegal ? 1 : 0))

  const bowlerId =
    last && over === last.over
      ? last.bowlerId
      : pickBowler(
          bowlingIds,
          activeEvents,
          last?.bowlerId ?? null,
          maxBallsPerBowler,
        )

  return {
    over,
    ballInOver,
    strikerId: batters.strikerId,
    nonStrikerId: batters.nonStrikerId,
    bowlerId,
    isFreeHit: last?.extraType === 'no-ball',
  }
}
