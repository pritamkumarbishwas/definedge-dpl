import { describe, expect, it } from 'vitest'

import type { BallEvent, MatchEvent } from '@/types/domain'

import {
  bowlerFigures,
  computeCurrentBatters,
  computeNextBallContext,
  validateBowlerSelection,
} from './progression'

const battingIds = ['b1', 'b2', 'b3', 'b4', 'b5']
const bowlingIds = ['x1', 'x2', 'x3']

let eventCounter = 0
function ball(
  overrides: Partial<BallEvent> & {
    over: number
    ballInOver: number
    strikerId: string
    nonStrikerId: string
    bowlerId: string
  },
): BallEvent {
  eventCounter += 1
  return {
    id: `ball-${eventCounter}`,
    inningsId: 'i1',
    runsOffBat: 0,
    extraRuns: 0,
    totalRuns: 0,
    isWicket: false,
    isFreeHit: false,
    isVoided: false,
    recordedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

function dotBall(
  over: number,
  ballInOver: number,
  strikerId: string,
  nonStrikerId: string,
  bowlerId: string,
): BallEvent {
  return ball({ over, ballInOver, strikerId, nonStrikerId, bowlerId })
}

describe('computeCurrentBatters', () => {
  it('starts with the first two batters when no deliveries exist', () => {
    expect(computeCurrentBatters([], battingIds)).toEqual({
      strikerId: 'b1',
      nonStrikerId: 'b2',
    })
  })

  it('returns null when fewer than two batters are available', () => {
    expect(computeCurrentBatters([], ['b1'])).toBeNull()
  })

  it('keeps the strike together after an even number of runs', () => {
    const current = computeCurrentBatters(
      [
        ball({
          over: 1,
          ballInOver: 1,
          strikerId: 'b1',
          nonStrikerId: 'b2',
          bowlerId: 'x1',
          runsOffBat: 2,
          totalRuns: 2,
        }),
      ],
      battingIds,
    )
    expect(current).toEqual({ strikerId: 'b1', nonStrikerId: 'b2' })
  })

  it('swaps the batters after an odd number of runs', () => {
    const current = computeCurrentBatters(
      [
        ball({
          over: 1,
          ballInOver: 1,
          strikerId: 'b1',
          nonStrikerId: 'b2',
          bowlerId: 'x1',
          runsOffBat: 1,
          totalRuns: 1,
        }),
      ],
      battingIds,
    )
    expect(current).toEqual({ strikerId: 'b2', nonStrikerId: 'b1' })
  })

  it('swaps the batters at the end of the over', () => {
    const events = [1, 2, 3, 4, 5, 6].map((n) =>
      dotBall(1, n, 'b1', 'b2', 'x1'),
    )
    expect(computeCurrentBatters(events, battingIds)).toEqual({
      strikerId: 'b2',
      nonStrikerId: 'b1',
    })
  })

  it('brings the next batter in after a wicket', () => {
    const current = computeCurrentBatters(
      [
        ball({
          over: 1,
          ballInOver: 1,
          strikerId: 'b1',
          nonStrikerId: 'b2',
          bowlerId: 'x1',
          isWicket: true,
          wicketKind: 'bowled',
          dismissedPlayerId: 'b1',
        }),
      ],
      battingIds,
    )
    expect(current).toEqual({ strikerId: 'b3', nonStrikerId: 'b2' })
  })

  it('brings in the new batter and swaps at the end of the over on a wicket', () => {
    const events = [1, 2, 3, 4, 5].map((n) => dotBall(1, n, 'b1', 'b2', 'x1'))
    events.push(
      ball({
        over: 1,
        ballInOver: 6,
        strikerId: 'b1',
        nonStrikerId: 'b2',
        bowlerId: 'x1',
        isWicket: true,
        wicketKind: 'bowled',
        dismissedPlayerId: 'b1',
      }),
    )
    expect(computeCurrentBatters(events, battingIds)).toEqual({
      strikerId: 'b2',
      nonStrikerId: 'b3',
    })
  })

  it('replaces the non-striker when a run out dismisses him', () => {
    const current = computeCurrentBatters(
      [
        ball({
          over: 1,
          ballInOver: 1,
          strikerId: 'b1',
          nonStrikerId: 'b2',
          bowlerId: 'x1',
          isWicket: true,
          wicketKind: 'run-out',
          dismissedPlayerId: 'b2',
        }),
      ],
      battingIds,
    )
    expect(current).toEqual({ strikerId: 'b1', nonStrikerId: 'b3' })
  })

  it('puts the new batter on strike when a run out ends the over', () => {
    const events = [1, 2, 3, 4, 5].map((n) => dotBall(1, n, 'b1', 'b2', 'x1'))
    events.push(
      ball({
        over: 1,
        ballInOver: 6,
        strikerId: 'b1',
        nonStrikerId: 'b2',
        bowlerId: 'x1',
        isWicket: true,
        wicketKind: 'run-out',
        dismissedPlayerId: 'b2',
      }),
    )
    expect(computeCurrentBatters(events, battingIds)).toEqual({
      strikerId: 'b3',
      nonStrikerId: 'b1',
    })
  })

  it('does not advance the batters on a wide', () => {
    const current = computeCurrentBatters(
      [
        ball({
          over: 1,
          ballInOver: 1,
          strikerId: 'b1',
          nonStrikerId: 'b2',
          bowlerId: 'x1',
          extraType: 'wide',
          extraRuns: 1,
          totalRuns: 1,
        }),
      ],
      battingIds,
    )
    expect(current).toEqual({ strikerId: 'b1', nonStrikerId: 'b2' })
  })

  it('rotates the batters on byes', () => {
    const current = computeCurrentBatters(
      [
        ball({
          over: 1,
          ballInOver: 1,
          strikerId: 'b1',
          nonStrikerId: 'b2',
          bowlerId: 'x1',
          extraType: 'bye',
          extraRuns: 1,
          totalRuns: 1,
        }),
      ],
      battingIds,
    )
    expect(current).toEqual({ strikerId: 'b2', nonStrikerId: 'b1' })
  })
})

describe('computeNextBallContext', () => {
  it('opens the innings with the first bowler on the first ball', () => {
    expect(
      computeNextBallContext({
        activeEvents: [],
        battingIds,
        bowlingIds,
        maxBallsPerBowler: 24,
      }),
    ).toEqual({
      over: 1,
      ballInOver: 1,
      strikerId: 'b1',
      nonStrikerId: 'b2',
      bowlerId: 'x1',
      isFreeHit: false,
    })
  })

  it('continues the same over with the same bowler', () => {
    const events = [1, 2, 3].map((n) => dotBall(1, n, 'b1', 'b2', 'x1'))
    const context = computeNextBallContext({
      activeEvents: events,
      battingIds,
      bowlingIds,
      maxBallsPerBowler: 24,
    })
    expect(context).toMatchObject({ over: 1, ballInOver: 4, bowlerId: 'x1' })
  })

  it('rolls over to a new over with a different bowler', () => {
    const events = [1, 2, 3, 4, 5, 6].map((n) =>
      dotBall(1, n, 'b1', 'b2', 'x1'),
    )
    const context = computeNextBallContext({
      activeEvents: events,
      battingIds,
      bowlingIds,
      maxBallsPerBowler: 24,
    })
    expect(context).toMatchObject({ over: 2, ballInOver: 1, bowlerId: 'x2' })
  })

  it('prefers the bowler with the fewest balls in a new over', () => {
    const over1 = [1, 2, 3, 4, 5, 6].map((n) => dotBall(1, n, 'b1', 'b2', 'x1'))
    const over2 = [1, 2, 3, 4, 5, 6].map((n) => dotBall(2, n, 'b3', 'b4', 'x2'))
    const context = computeNextBallContext({
      activeEvents: [...over1, ...over2],
      battingIds,
      bowlingIds,
      maxBallsPerBowler: 24,
    })
    expect(context?.bowlerId).toBe('x3')
  })

  it('falls back when every bowler is at the limit', () => {
    const events = [1, 2, 3, 4, 5, 6].map((n) =>
      dotBall(1, n, 'b1', 'b2', 'x1'),
    )
    const context = computeNextBallContext({
      activeEvents: events,
      battingIds,
      bowlingIds,
      maxBallsPerBowler: 0,
    })
    expect(context?.bowlerId).toBe('x2')
  })

  it('gives an uncounted wide the position of the next legal ball', () => {
    const events = [1, 2, 3].map((n) => dotBall(1, n, 'b1', 'b2', 'x1'))
    events.push(
      ball({
        over: 1,
        ballInOver: 4,
        strikerId: 'b1',
        nonStrikerId: 'b2',
        bowlerId: 'x1',
        extraType: 'wide',
        extraRuns: 1,
        totalRuns: 1,
      }),
    )

    const context = computeNextBallContext({
      activeEvents: events,
      battingIds,
      bowlingIds,
      maxBallsPerBowler: 24,
    })
    expect(context).toMatchObject({ over: 1, ballInOver: 4 })
  })

  it('counts a wide toward the over when wides are not re-bowled', () => {
    const events = [1, 2, 3, 4, 5].map((n) => dotBall(1, n, 'b1', 'b2', 'x1'))
    events.push(
      ball({
        over: 1,
        ballInOver: 6,
        strikerId: 'b1',
        nonStrikerId: 'b2',
        bowlerId: 'x1',
        extraType: 'wide',
        extraRuns: 1,
        totalRuns: 1,
      }),
    )

    const context = computeNextBallContext({
      activeEvents: events,
      battingIds,
      bowlingIds,
      maxBallsPerBowler: 24,
      rules: { wideBallReBowl: false },
    })
    expect(context).toMatchObject({ over: 2, ballInOver: 1 })
  })

  it('flags a free hit after a no-ball', () => {
    const events = [
      ball({
        over: 1,
        ballInOver: 1,
        strikerId: 'b1',
        nonStrikerId: 'b2',
        bowlerId: 'x1',
        extraType: 'no-ball',
        extraRuns: 1,
        totalRuns: 1,
      }),
    ]
    const context = computeNextBallContext({
      activeEvents: events,
      battingIds,
      bowlingIds,
      maxBallsPerBowler: 24,
    })
    expect(context?.isFreeHit).toBe(true)
  })

  it('returns null without bowlers available', () => {
    expect(
      computeNextBallContext({
        activeEvents: [],
        battingIds,
        bowlingIds: [],
        maxBallsPerBowler: 24,
      }),
    ).toBeNull()
  })
})

describe('crease actions', () => {
  function action(
    type: MatchEvent['type'],
    createdAt: string,
    payload?: MatchEvent['payload'],
  ): MatchEvent {
    return {
      id: `action-${type}-${createdAt}`,
      matchId: 'm1',
      inningsId: 'i1',
      type,
      message: type,
      ...(payload ? { payload } : {}),
      createdAt,
    }
  }

  const t = (ms: number) =>
    new Date(Date.parse('2026-01-01T00:00:00.000Z') + ms).toISOString()

  it('swaps the batters on a swap-strike action', () => {
    const current = computeCurrentBatters([], battingIds, {
      actions: [action('swap-strike', t(1))],
    })
    expect(current).toEqual({ strikerId: 'b2', nonStrikerId: 'b1' })
  })

  it('brings the next batter in when the striker retires', () => {
    const current = computeCurrentBatters([], battingIds, {
      actions: [action('retire', t(1), { playerId: 'b1', returns: false })],
    })
    expect(current).toEqual({ strikerId: 'b3', nonStrikerId: 'b2' })
  })

  it('replaces the non-striker when they retire', () => {
    const current = computeCurrentBatters([], battingIds, {
      actions: [action('retire', t(1), { playerId: 'b2', returns: false })],
    })
    expect(current).toEqual({ strikerId: 'b1', nonStrikerId: 'b3' })
  })

  it('brings a returning batter back at the next wicket', () => {
    const events = [
      ball({
        over: 1,
        ballInOver: 1,
        strikerId: 'b1',
        nonStrikerId: 'b2',
        bowlerId: 'x1',
        recordedAt: t(0),
      }),
      ball({
        over: 1,
        ballInOver: 2,
        strikerId: 'b3',
        nonStrikerId: 'b2',
        bowlerId: 'x1',
        isWicket: true,
        wicketKind: 'run-out',
        dismissedPlayerId: 'b2',
        recordedAt: t(2000),
      }),
    ]
    const current = computeCurrentBatters(events, battingIds, {
      actions: [action('retire', t(1000), { playerId: 'b1', returns: true })],
    })
    // b1 retired and is waiting to return; b3 came in on the retirement, then
    // b2 was run out and b1 takes the crease again.
    expect(current).toEqual({ strikerId: 'b3', nonStrikerId: 'b1' })
  })

  it('does not resurrect a batter who retired for good', () => {
    const events = [
      ball({
        over: 1,
        ballInOver: 1,
        strikerId: 'b1',
        nonStrikerId: 'b2',
        bowlerId: 'x1',
        recordedAt: t(0),
      }),
      ball({
        over: 1,
        ballInOver: 2,
        strikerId: 'b3',
        nonStrikerId: 'b2',
        bowlerId: 'x1',
        isWicket: true,
        wicketKind: 'bowled',
        dismissedPlayerId: 'b2',
        recordedAt: t(2000),
      }),
    ]
    const current = computeCurrentBatters(events, battingIds, {
      actions: [action('retire', t(1000), { playerId: 'b1', returns: false })],
    })
    expect(current).toEqual({ strikerId: 'b3', nonStrikerId: 'b4' })
  })

  it('ignores a retire for a batter already off the crease', () => {
    const current = computeCurrentBatters([], battingIds, {
      actions: [action('retire', t(1), { playerId: 'b4', returns: true })],
    })
    expect(current).toEqual({ strikerId: 'b1', nonStrikerId: 'b2' })
  })
})

describe('validateBowlerSelection', () => {
  const over1 = [1, 2, 3, 4, 5, 6].map((n) => dotBall(1, n, 'b1', 'b2', 'x1'))

  it('rejects a bowler outside the XI', () => {
    const result = validateBowlerSelection(bowlingIds, [], null, 24, 'x9')
    expect(result).toEqual({
      eligible: false,
      reason: 'Not in the bowling XI.',
    })
  })

  it('rejects the previous over bowler while others are available', () => {
    const result = validateBowlerSelection(bowlingIds, over1, 'x1', 24, 'x1')
    expect(result).toEqual({
      eligible: false,
      reason: 'Cannot bowl consecutive overs.',
    })
  })

  it('allows any eligible bowler for a new over', () => {
    expect(
      validateBowlerSelection(bowlingIds, over1, 'x1', 24, 'x2').eligible,
    ).toBe(true)
  })

  it('rejects a bowler at the quota', () => {
    const result = validateBowlerSelection(bowlingIds, over1, 'x2', 6, 'x1')
    expect(result).toEqual({
      eligible: false,
      reason: 'Has bowled their full quota.',
    })
  })

  it('lets the previous bowler continue when everyone else is blocked', () => {
    const events = [
      ...over1,
      ...[1, 2, 3, 4, 5, 6].map((n) => dotBall(2, n, 'b1', 'b2', 'x2')),
      ...[1, 2, 3, 4, 5, 6].map((n) => dotBall(3, n, 'b1', 'b2', 'x2')),
    ]
    // x1 bowled 6 of a 12-ball quota; x2 is at the quota, so only x1 remains.
    const result = validateBowlerSelection(['x1', 'x2'], events, 'x1', 12, 'x1')
    expect(result.eligible).toBe(true)
  })
})

describe('bowlerFigures', () => {
  it('sums runs, wickets and overs for one bowler', () => {
    const events = [
      ball({
        over: 1,
        ballInOver: 1,
        strikerId: 'b1',
        nonStrikerId: 'b2',
        bowlerId: 'x1',
        runsOffBat: 4,
        totalRuns: 4,
      }),
      ball({
        over: 1,
        ballInOver: 2,
        strikerId: 'b1',
        nonStrikerId: 'b2',
        bowlerId: 'x1',
        isWicket: true,
        wicketKind: 'bowled',
        dismissedPlayerId: 'b1',
      }),
      ball({
        over: 1,
        ballInOver: 3,
        strikerId: 'b3',
        nonStrikerId: 'b2',
        bowlerId: 'x1',
        extraType: 'wide',
        extraRuns: 1,
        totalRuns: 1,
      }),
    ]
    const figures = bowlerFigures(events, 'x1')
    expect(figures.balls).toBe(2)
    expect(figures.runs).toBe(5)
    expect(figures.wickets).toBe(1)
    expect(figures.overs).toBe('0.2')
    expect(figures.economy).toBe(15)
  })

  it('excludes run-outs from the wicket count', () => {
    const events = [
      ball({
        over: 1,
        ballInOver: 1,
        strikerId: 'b1',
        nonStrikerId: 'b2',
        bowlerId: 'x1',
        isWicket: true,
        wicketKind: 'run-out',
        dismissedPlayerId: 'b1',
      }),
    ]
    expect(bowlerFigures(events, 'x1').wickets).toBe(0)
  })
})
