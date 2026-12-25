import { describe, expect, it } from 'vitest'

import type { BallEvent } from '@/types/domain'

import { computeCurrentBatters, computeNextBallContext } from './progression'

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

  it('counts a wide within the current ball number', () => {
    const events = [1, 2, 3].map((n) => dotBall(1, n, 'b1', 'b2', 'x1'))
    events.push(
      ball({
        over: 1,
        ballInOver: 3,
        strikerId: 'b1',
        nonStrikerId: 'b2',
        bowlerId: 'x1',
        extraType: 'wide',
        extraRuns: 1,
        totalRuns: 1,
      }),
    )

    const wide = computeNextBallContext({
      activeEvents: events,
      battingIds,
      bowlingIds,
      maxBallsPerBowler: 24,
      extraType: 'wide',
    })
    expect(wide).toMatchObject({ over: 1, ballInOver: 3 })

    const legal = computeNextBallContext({
      activeEvents: events,
      battingIds,
      bowlingIds,
      maxBallsPerBowler: 24,
    })
    expect(legal).toMatchObject({ over: 1, ballInOver: 4 })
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
