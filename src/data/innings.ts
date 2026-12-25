import { rotateStrike } from '@/engine'
import type { BallEvent, ExtraType, WicketKind } from '@/types/domain'

import { createRng, intBetween, pick, sample, type Rng } from './prng'

export interface InningsSpec {
  inningsId: string
  /** Batting order; index 0 and 1 are the openers. */
  battingOrder: string[]
  /** Bowler pool for the bowling side. */
  bowlers: string[]
  /** Total runs the innings must finish on (extras included). */
  targetRuns: number
  /** Wickets that must fall. */
  wickets: number
  /** Legal deliveries to be bowled. */
  legalBalls: number
  /** Illegal deliveries (wide / no-ball) to sprinkle in; each adds 1 run. */
  extrasCount: number
  maxOversPerBowler: number
  seed: number
  recordedAt: string
  recordedByUserId?: string
}

const WICKET_KINDS: WicketKind[] = [
  'bowled',
  'caught',
  'lbw',
  'stumped',
  'caught-behind',
  'hit-wicket',
  'run-out',
]

const RUN_WEIGHTS: Record<number, number> = {
  0: 3,
  1: 3,
  2: 2,
  3: 1,
  4: 2,
  5: 0.8,
  6: 1.2,
}

function weightedPick(rng: Rng, values: number[]): number {
  const total = values.reduce((sum, v) => sum + (RUN_WEIGHTS[v] ?? 1), 0)
  let roll = rng() * total
  for (const value of values) {
    roll -= RUN_WEIGHTS[value] ?? 1
    if (roll <= 0) return value
  }
  return values[values.length - 1] as number
}

/**
 * Distribute `total` runs across `count` deliveries (each 0-6), biased toward a
 * realistic mix of dots, singles and boundaries. Always sums exactly to total.
 */
function distributeRuns(rng: Rng, count: number, total: number): number[] {
  const runs: number[] = new Array(count).fill(0)
  let remaining = total

  for (let i = 0; i < count; i += 1) {
    const ballsLeftAfter = count - 1 - i
    const maxAfter = ballsLeftAfter * 6
    const maxNow = Math.min(6, remaining)
    const minNow = Math.max(0, remaining - maxAfter)

    let value: number
    if (minNow === maxNow) {
      value = minNow
    } else {
      const feasible: number[] = []
      for (let v = minNow; v <= maxNow; v += 1) feasible.push(v)
      value = weightedPick(rng, feasible)
    }

    runs[i] = value
    remaining -= value
  }

  return runs
}

function chooseWicketIndices(
  rng: Rng,
  legalBalls: number,
  wickets: number,
): Set<number> {
  const indices = new Set<number>()
  for (let k = 0; k < wickets; k += 1) {
    const segStart = Math.floor((k * legalBalls) / wickets)
    const segEnd = Math.max(
      segStart,
      Math.floor(((k + 1) * legalBalls) / wickets) - 1,
    )
    let index = intBetween(rng, segStart, segEnd)
    let guard = 0
    while (indices.has(index) && guard < 40) {
      index = intBetween(rng, 0, legalBalls - 1)
      guard += 1
    }
    indices.add(index)
  }
  return indices
}

function assignBowlers(
  rng: Rng,
  bowlers: string[],
  numOvers: number,
  maxOversPerBowler: number,
): Map<number, string> {
  const overCount = new Map<string, number>()
  const byOver = new Map<number, string>()
  let previous: string | null = null

  for (let over = 1; over <= numOvers; over += 1) {
    const candidates = bowlers.filter(
      (b) => (overCount.get(b) ?? 0) < maxOversPerBowler && b !== previous,
    )
    const chosen =
      candidates.length > 0
        ? pick(rng, candidates)
        : (bowlers[over % bowlers.length] as string)
    byOver.set(over, chosen)
    overCount.set(chosen, (overCount.get(chosen) ?? 0) + 1)
    previous = chosen
  }

  return byOver
}

/**
 * Generate a deterministic, chronological list of ball events that reproduces a
 * target scoreline. Strike rotation, new batsmen and bowler rotation are all
 * tracked so the pure engine can recompute a consistent scorecard.
 */
export function simulateInnings(spec: InningsSpec): BallEvent[] {
  const {
    inningsId,
    battingOrder,
    bowlers,
    targetRuns,
    wickets,
    legalBalls,
    extrasCount,
    maxOversPerBowler,
    seed,
    recordedAt,
    recordedByUserId,
  } = spec

  const rng = createRng(seed)
  const wicketIndices = chooseWicketIndices(rng, legalBalls, wickets)
  const extrasBefore = new Set(
    sample(
      rng,
      Array.from({ length: legalBalls }, (_, i) => i),
      extrasCount,
    ),
  )

  const runsOffBatTarget = Math.max(0, targetRuns - extrasCount)
  const nonWicketIndices: number[] = []
  for (let i = 0; i < legalBalls; i += 1) {
    if (!wicketIndices.has(i)) nonWicketIndices.push(i)
  }
  const distributed = distributeRuns(
    rng,
    nonWicketIndices.length,
    runsOffBatTarget,
  )
  const ballRuns = new Array<number>(legalBalls).fill(0)
  nonWicketIndices.forEach((index, i) => {
    ballRuns[index] = distributed[i] as number
  })

  const numOvers = Math.ceil(legalBalls / 6)
  const bowlerForOver = assignBowlers(rng, bowlers, numOvers, maxOversPerBowler)

  const events: BallEvent[] = []
  let sequence = 0
  const nextId = () => `${inningsId}-b${(sequence += 1)}`

  let striker = battingOrder[0] as string
  let nonStriker = battingOrder[1] as string
  let nextBatsmanIndex = 2
  let previousWasNoBall = false

  for (let i = 0; i < legalBalls; i += 1) {
    const over = Math.floor(i / 6) + 1
    const ballInOver = (i % 6) + 1
    const bowlerId = bowlerForOver.get(over) as string

    if (extrasBefore.has(i)) {
      const extraType: ExtraType = rng() < 0.7 ? 'wide' : 'no-ball'
      events.push({
        id: nextId(),
        inningsId,
        over,
        ballInOver,
        strikerId: striker,
        nonStrikerId: nonStriker,
        bowlerId,
        runsOffBat: 0,
        extraType,
        extraRuns: 1,
        totalRuns: 1,
        isWicket: false,
        isFreeHit: false,
        isVoided: false,
        recordedAt,
        recordedByUserId,
      })
      previousWasNoBall = extraType === 'no-ball'
    }

    const isWicket = wicketIndices.has(i)
    const runs = ballRuns[i] as number

    events.push({
      id: nextId(),
      inningsId,
      over,
      ballInOver,
      strikerId: striker,
      nonStrikerId: nonStriker,
      bowlerId,
      runsOffBat: runs,
      extraRuns: 0,
      totalRuns: runs,
      isWicket,
      wicketKind: isWicket ? pick(rng, WICKET_KINDS) : undefined,
      dismissedPlayerId: isWicket ? striker : undefined,
      isFreeHit: previousWasNoBall,
      isVoided: false,
      recordedAt,
      recordedByUserId,
    })

    const overEnded = ballInOver === 6
    if (isWicket) {
      if (nextBatsmanIndex < battingOrder.length) {
        striker = battingOrder[nextBatsmanIndex] as string
        nextBatsmanIndex += 1
      }
      if (overEnded) {
        const swap = striker
        striker = nonStriker
        nonStriker = swap
      }
    } else {
      ;[striker, nonStriker] = rotateStrike(striker, nonStriker, {
        ranOdd: runs % 2 === 1,
        overEnded,
      })
    }

    previousWasNoBall = false
  }

  return events
}
