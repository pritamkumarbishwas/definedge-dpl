import type { BallEvent, MatchEvent } from '@/types/domain'

import type {
  BatsmanState,
  BowlerState,
  FowEntry,
  InningsState,
  OverAggregate,
  PartnershipEntry,
  PhaseSplit,
  PhaseSplits,
  ReduceOptions,
} from './types'

const DEFAULT_BALLS_PER_OVER = 6

/**
 * Convert a counted-delivery total into overs notation, e.g. 98 -> "16.2" at
 * six balls per over. `ballsPerOver` defaults to 6 for historical callers.
 */
export function formatOvers(
  balls: number,
  ballsPerOver = DEFAULT_BALLS_PER_OVER,
): string {
  const perOver = ballsPerOver > 0 ? ballsPerOver : DEFAULT_BALLS_PER_OVER
  const completed = Math.floor(balls / perOver)
  const remaining = balls % perOver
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

/**
 * Whether a delivery counts toward the over's ball count. No-balls are always
 * re-bowled; wides only consume a slot when the match rules disable re-bowling.
 */
export function countsTowardOver(
  extraType: BallEvent['extraType'],
  wideBallReBowl = true,
): boolean {
  if (extraType === 'no-ball') return false
  if (extraType === 'wide') return !wideBallReBowl
  return true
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
    wides: 0,
    noBalls: 0,
  }
}

interface OpenPartnership {
  key: string
  batter1Id: string
  batter2Id: string
  runs: number
  balls: number
  startBall: number
}

/** Resolve which batters retired hurt and never returned, from timeline events. */
function retiredHurtIds(actions: MatchEvent[] | undefined): Set<string> {
  const retired = new Set<string>()
  if (!actions || actions.length === 0) return retired
  const ordered = [...actions].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  )
  for (const action of ordered) {
    const playerId = action.payload?.playerId
    if (!playerId) continue
    if (action.type === 'retire') {
      retired.add(playerId)
    } else if (action.type === 'retire-return') {
      retired.delete(playerId)
    }
  }
  return retired
}

/**
 * Pure reduction of an innings' ball events into a display-ready state.
 * Voided events (undo) are ignored. Events are expected in chronological order.
 */
export function reduce(
  events: BallEvent[],
  options: ReduceOptions = {},
): InningsState {
  const {
    oversLimit = null,
    targetRuns = null,
    allOutWickets = 10,
    ballsPerOver = DEFAULT_BALLS_PER_OVER,
    wideBallReBowl = true,
  } = options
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
  const partnerships: PartnershipEntry[] = []
  const retired = retiredHurtIds(options.actions)

  let strikerId: string | null = null
  let nonStrikerId: string | null = null
  let currentOverNumber = 0
  let currentOverTokens: string[] = []

  // Maiden-over bookkeeping for the over currently in progress.
  let overRuns = 0
  let overBowlerId: string | null = null

  // Partnership bookkeeping: a stand runs while the same pair is at the crease.
  let open: OpenPartnership | null = null
  const closePartnership = (endBall: number | undefined, unbroken: boolean) => {
    if (!open) return
    partnerships.push({
      number: partnerships.length + 1,
      batter1Id: open.batter1Id,
      batter2Id: open.batter2Id,
      runs: open.runs,
      balls: open.balls,
      startBall: open.startBall,
      ...(endBall !== undefined ? { endBall } : {}),
      unbroken,
    })
    open = null
  }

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
    const consumesOverSlot = countsTowardOver(event.extraType, wideBallReBowl)

    const striker = getBatsman(event.strikerId)
    const bowler = getBowler(event.bowlerId)

    runs += event.totalRuns

    if (isWide) {
      extras.wides += event.extraRuns
      extras.total += event.extraRuns
      bowler.wides += 1
    } else if (isNoBall) {
      extras.noBalls += event.extraRuns
      extras.total += event.extraRuns
      bowler.noBalls += 1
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

    // The stand in progress, if the pair at the crease changed, has ended.
    // Recorded before the ball count advances so start/end ball numbers refer
    // to deliveries already completed.
    const pairKey = [event.strikerId, event.nonStrikerId].sort().join('|')
    if (open && open.key !== pairKey) closePartnership(balls, false)
    if (!open) {
      open = {
        key: pairKey,
        batter1Id: event.strikerId,
        batter2Id: event.nonStrikerId,
        runs: 0,
        balls: 0,
        startBall: balls,
      }
    }
    open.runs += event.totalRuns
    if (consumesOverSlot) open.balls += 1

    if (consumesOverSlot) {
      balls += 1
      bowler.balls += 1
      if (event.totalRuns === 0 && !isWide && !isNoBall) bowler.dots += 1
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
        ...(event.fielderId ? { fielderId: event.fielderId } : {}),
        over: formatOvers(balls, ballsPerOver),
      }
      fow.push({
        wicketNumber: wickets,
        teamRuns: runs,
        over: formatOvers(balls, ballsPerOver),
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
  if (
    overBowlerId &&
    overRuns === 0 &&
    balls > 0 &&
    balls % ballsPerOver === 0
  ) {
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
  } else if (oversLimit != null && balls >= oversLimit * ballsPerOver) {
    isComplete = true
    completionReason = 'overs'
  }

  // The trailing stand is unbroken when the innings did not end all out.
  closePartnership(undefined, completionReason !== 'all-out')

  const batting = battingOrder.map((id) => {
    const batsman = batsmen.get(id) as BatsmanState
    batsman.strikeRate =
      batsman.balls > 0 ? (batsman.runs * 100) / batsman.balls : 0
    batsman.isStriker = id === strikerId && !batsman.out
    if (retired.has(id) && !batsman.out) batsman.retiredHurt = true
    return batsman
  })

  const bowling = bowlingOrder.map((id) => {
    const bowler = bowlers.get(id) as BowlerState
    bowler.economy =
      bowler.balls > 0 ? (bowler.runs * ballsPerOver) / bowler.balls : 0
    return bowler
  })

  const state: InningsState = {
    runs,
    wickets,
    balls,
    overs: formatOvers(balls, ballsPerOver),
    extras,
    batting,
    bowling,
    strikerId,
    nonStrikerId,
    currentOver: currentOverTokens,
    currentOverNumber,
    fow,
    partnerships,
    isComplete,
    completionReason,
    runRate: balls > 0 ? (runs * ballsPerOver) / balls : 0,
    boundaryFours: batting.reduce((sum, b) => sum + b.fours, 0),
    boundarySixes: batting.reduce((sum, b) => sum + b.sixes, 0),
  }

  if (targetRuns != null) {
    const runsRequired = Math.max(0, targetRuns - runs)
    state.target = targetRuns
    state.runsRequired = runsRequired
    if (oversLimit != null) {
      const ballsRemaining = Math.max(0, oversLimit * ballsPerOver - balls)
      state.ballsRemaining = ballsRemaining
      state.requiredRunRate =
        ballsRemaining > 0 ? (runsRequired * ballsPerOver) / ballsRemaining : 0
    }
  }

  return state
}

/**
 * Split per-over aggregates into the powerplay window and the death-overs
 * window. The powerplay defaults to the first 6 overs; death overs default to
 * the last 5 overs of the match's quota (or of the innings bowled so far).
 */
export function computePhaseSplits(
  overSummary: OverAggregate[],
  options: {
    powerplayOvers?: number
    deathOvers?: number
    totalOvers?: number | null
    ballsPerOver?: number
  } = {},
): PhaseSplits {
  const {
    powerplayOvers = 6,
    deathOvers = 5,
    totalOvers = null,
    ballsPerOver = DEFAULT_BALLS_PER_OVER,
  } = options

  const empty = (): PhaseSplit => ({ runs: 0, wickets: 0, balls: 0, overs: 0 })
  const powerplay = empty()
  const death = empty()
  if (overSummary.length === 0) {
    return { powerplay, death, totalOvers: 0 }
  }

  const highestOver = overSummary.reduce((max, o) => Math.max(max, o.over), 0)
  const quota = totalOvers ?? highestOver
  const deathStart = Math.max(1, quota - deathOvers + 1)

  for (const over of overSummary) {
    const balls = ballsPerOver
    if (over.over <= powerplayOvers) {
      powerplay.runs += over.runs
      powerplay.wickets += over.wickets
      powerplay.balls += balls
      powerplay.overs += 1
    }
    if (over.over >= deathStart) {
      death.runs += over.runs
      death.wickets += over.wickets
      death.balls += balls
      death.overs += 1
    }
  }

  return { powerplay, death, totalOvers: quota }
}

/** Human-readable default commentary line for one delivery. */
export function buildCommentaryLine(
  event: BallEvent,
  nameOf: (playerId: string) => string,
): string {
  const prefix = `${event.over}.${event.ballInOver}`
  const bowler = nameOf(event.bowlerId)
  const striker = nameOf(event.strikerId)

  if (event.isWicket) {
    const dismissed = nameOf(event.dismissedPlayerId ?? event.strikerId)
    const kind = event.wicketKind ?? 'bowled'
    let dismissalText: string
    switch (kind) {
      case 'caught':
      case 'caught-behind':
        dismissalText = event.fielderId
          ? `c ${nameOf(event.fielderId)} b ${bowler}`
          : `c b ${bowler}`
        break
      case 'run-out':
        dismissalText = event.fielderId
          ? `run out (${nameOf(event.fielderId)})`
          : 'run out'
        break
      case 'stumped':
        dismissalText = event.fielderId
          ? `st ${nameOf(event.fielderId)} b ${bowler}`
          : `st b ${bowler}`
        break
      case 'lbw':
        dismissalText = `lbw b ${bowler}`
        break
      case 'hit-wicket':
        dismissalText = `hit wicket b ${bowler}`
        break
      case 'bowled':
      default:
        dismissalText = `b ${bowler}`
    }
    const freeHit = event.isFreeHit ? ' (free hit)' : ''
    return `${prefix} ${bowler} to ${striker} — OUT! ${dismissed} ${dismissalText}${freeHit}`
  }

  if (event.extraType === 'wide') {
    return `${prefix} ${bowler} to ${striker} — wide, ${event.extraRuns} run${event.extraRuns === 1 ? '' : 's'}`
  }
  if (event.extraType === 'no-ball') {
    const off = event.runsOffBat > 0 ? `, ${event.runsOffBat} off the bat` : ''
    return `${prefix} ${bowler} to ${striker} — no ball${off}`
  }
  if (event.extraType === 'bye') {
    return `${prefix} ${bowler} to ${striker} — ${event.extraRuns} bye${event.extraRuns === 1 ? '' : 's'}`
  }
  if (event.extraType === 'leg-bye') {
    return `${prefix} ${bowler} to ${striker} — ${event.extraRuns} leg bye${event.extraRuns === 1 ? '' : 's'}`
  }
  if (event.extraType === 'penalty') {
    return `${prefix} — penalty runs, ${event.extraRuns}`
  }

  const tail =
    event.runsOffBat === 4
      ? 'FOUR!'
      : event.runsOffBat === 6
        ? 'SIX!'
        : event.runsOffBat === 0
          ? 'no run'
          : `${event.runsOffBat} run${event.runsOffBat === 1 ? '' : 's'}`
  return `${prefix} ${bowler} to ${striker}, ${tail}`
}
