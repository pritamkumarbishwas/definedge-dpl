import type { BallEvent } from '@/types/domain'

import type {
  BatsmanState,
  BowlerState,
  FowEntry,
  InningsState,
  ReduceOptions,
} from './types'

const BALLS_PER_OVER = 6

/** Convert a legal-ball count into overs notation, e.g. 98 -> "16.2". */
export function formatOvers(balls: number): string {
  const completed = Math.floor(balls / BALLS_PER_OVER)
  const remaining = balls % BALLS_PER_OVER
  return `${completed}.${remaining}`
}

/** Display token for a delivery, matching the BallChip vocabulary. */
export function ballToken(event: BallEvent): string {
  if (event.isWicket) return 'W'
  switch (event.extraType) {
    case 'wide':
      return 'wd'
    case 'no-ball':
      return 'nb'
    case 'bye':
      return `${event.extraRuns}b`
    case 'leg-bye':
      return `${event.extraRuns}lb`
    case 'penalty':
      return `${event.extraRuns}p`
    default:
      return String(event.runsOffBat)
  }
}

/**
 * Apply cricket strike-rotation rules to a delivery. The batters change ends at
 * the end of an over, and cross when an odd number of runs is completed.
 */
export function rotateStrike(
  strikerId: string,
  nonStrikerId: string,
  opts: { ranOdd: boolean; overEnded: boolean },
): [string, string] {
  let striker = strikerId
  let nonStriker = nonStrikerId
  if (opts.overEnded) {
    const tmp = striker
    striker = nonStriker
    nonStriker = tmp
  }
  if (opts.ranOdd) {
    const tmp = striker
    striker = nonStriker
    nonStriker = tmp
  }
  return [striker, nonStriker]
}

function emptyBatsman(playerId: string): BatsmanState {
  return {
    playerId,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    strikeRate: 0,
    hasBatted: false,
    out: false,
    isStriker: false,
  }
}

function emptyBowler(playerId: string): BowlerState {
  return {
    playerId,
    balls: 0,
    runs: 0,
    maidens: 0,
    wickets: 0,
    dots: 0,
    economy: 0,
  }
}

/**
 * Pure reduction of an innings' ball events into a display-ready state.
 * Voided events (undo) are ignored. Events are expected in chronological order.
 */
export function reduce(
  events: BallEvent[],
  options: ReduceOptions = {},
): InningsState {
  const { oversLimit = null, targetRuns = null, allOutWickets = 10 } = options
  const active = events.filter((event) => !event.isVoided)

  let runs = 0
  let wickets = 0
  let balls = 0
  const extras = {
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
    penalties: 0,
    total: 0,
  }

  const batsmen = new Map<string, BatsmanState>()
  const bowlers = new Map<string, BowlerState>()
  const battingOrder: string[] = []
  const bowlingOrder: string[] = []
  const fow: FowEntry[] = []

  let strikerId: string | null = null
  let nonStrikerId: string | null = null
  let currentOverNumber = 0
  let currentOverTokens: string[] = []

  // Maiden-over bookkeeping for the over currently in progress.
  let overRuns = 0
  let overBowlerId: string | null = null

  const getBatsman = (playerId: string): BatsmanState => {
    let batsman = batsmen.get(playerId)
    if (!batsman) {
      batsman = emptyBatsman(playerId)
      batsmen.set(playerId, batsman)
      battingOrder.push(playerId)
    }
    return batsman
  }

  const getBowler = (playerId: string): BowlerState => {
    let bowler = bowlers.get(playerId)
    if (!bowler) {
      bowler = emptyBowler(playerId)
      bowlers.set(playerId, bowler)
      bowlingOrder.push(playerId)
    }
    return bowler
  }

  for (const event of active) {
    const over = event.over

    if (currentOverNumber !== 0 && over !== currentOverNumber) {
      // A new over has begun: settle the previous over for maidens.
      if (overBowlerId && overRuns === 0) {
        const previous = bowlers.get(overBowlerId)
        if (previous) previous.maidens += 1
      }
      currentOverTokens = []
      overRuns = 0
    }
    currentOverNumber = over
    overBowlerId = event.bowlerId

    const isWide = event.extraType === 'wide'
    const isNoBall = event.extraType === 'no-ball'
    const isBye = event.extraType === 'bye'
    const isLegBye = event.extraType === 'leg-bye'
    const isPenalty = event.extraType === 'penalty'
    const isLegal = !isWide && !isNoBall

    const striker = getBatsman(event.strikerId)
    const bowler = getBowler(event.bowlerId)

    runs += event.totalRuns

    if (isWide) {
      extras.wides += event.extraRuns
      extras.total += event.extraRuns
    } else if (isNoBall) {
      extras.noBalls += event.extraRuns
      extras.total += event.extraRuns
    } else if (isBye) {
      extras.byes += event.extraRuns
      extras.total += event.extraRuns
    } else if (isLegBye) {
      extras.legByes += event.extraRuns
      extras.total += event.extraRuns
    } else if (isPenalty) {
      extras.penalties += event.extraRuns
      extras.total += event.extraRuns
    }

    // Batter credit (a wide is not faced and scores no off-bat runs).
    striker.hasBatted = true
    if (!isWide) {
      striker.runs += event.runsOffBat
      striker.balls += 1
      if (event.runsOffBat === 4) striker.fours += 1
      if (event.runsOffBat === 6) striker.sixes += 1
    }

    if (isLegal) {
      balls += 1
      bowler.balls += 1
      if (event.totalRuns === 0) bowler.dots += 1
    }

    // Byes and leg-byes are not charged to the bowler.
    const chargedToBowler = isBye || isLegBye ? 0 : event.totalRuns
    bowler.runs += chargedToBowler
    overRuns += chargedToBowler

    if (event.isWicket) {
      wickets += 1
      const isRunOut = event.wicketKind === 'run-out'
      if (!isRunOut) bowler.wickets += 1
      const dismissedId = event.dismissedPlayerId ?? event.strikerId
      const dismissed = getBatsman(dismissedId)
      dismissed.out = true
      dismissed.dismissal = {
        kind: event.wicketKind ?? 'bowled',
        bowlerId: isRunOut ? undefined : event.bowlerId,
        over: formatOvers(balls),
      }
      fow.push({
        wicketNumber: wickets,
        teamRuns: runs,
        over: formatOvers(balls),
        dismissedPlayerId: dismissedId,
        dismissedRuns: dismissed.runs,
        dismissedBalls: dismissed.balls,
      })
    }

    currentOverTokens.push(ballToken(event))

    strikerId = event.strikerId
    nonStrikerId = event.nonStrikerId
  }

  // Settle a trailing maiden if the final over was completed scoreless.
  if (overBowlerId && overRuns === 0 && balls % BALLS_PER_OVER === 0) {
    const last = bowlers.get(overBowlerId)
    if (last) last.maidens += 1
  }

  let isComplete = false
  let completionReason: InningsState['completionReason']
  if (wickets >= allOutWickets) {
    isComplete = true
    completionReason = 'all-out'
  } else if (targetRuns != null && runs >= targetRuns) {
    isComplete = true
    completionReason = 'target-reached'
  } else if (oversLimit != null && balls >= oversLimit * BALLS_PER_OVER) {
    isComplete = true
    completionReason = 'overs'
  }

  const batting = battingOrder.map((id) => {
    const batsman = batsmen.get(id) as BatsmanState
    batsman.strikeRate =
      batsman.balls > 0 ? (batsman.runs * 100) / batsman.balls : 0
    batsman.isStriker = id === strikerId && !batsman.out
    return batsman
  })

  const bowling = bowlingOrder.map((id) => {
    const bowler = bowlers.get(id) as BowlerState
    bowler.economy =
      bowler.balls > 0 ? (bowler.runs * BALLS_PER_OVER) / bowler.balls : 0
    return bowler
  })

  const state: InningsState = {
    runs,
    wickets,
    balls,
    overs: formatOvers(balls),
    extras,
    batting,
    bowling,
    strikerId,
    nonStrikerId,
    currentOver: currentOverTokens,
    currentOverNumber,
    fow,
    isComplete,
    completionReason,
    runRate: balls > 0 ? (runs * BALLS_PER_OVER) / balls : 0,
    boundaryFours: batting.reduce((sum, b) => sum + b.fours, 0),
    boundarySixes: batting.reduce((sum, b) => sum + b.sixes, 0),
  }

  if (targetRuns != null) {
    const runsRequired = Math.max(0, targetRuns - runs)
    state.target = targetRuns
    state.runsRequired = runsRequired
    if (oversLimit != null) {
      const ballsRemaining = Math.max(0, oversLimit * BALLS_PER_OVER - balls)
      state.ballsRemaining = ballsRemaining
      state.requiredRunRate =
        ballsRemaining > 0
          ? (runsRequired * BALLS_PER_OVER) / ballsRemaining
          : 0
    }
  }

  return state
}
