import { describe, expect, it } from 'vitest'

import { reduce } from '@/engine'
import type { BallEvent } from '@/types/domain'

let sequence = 0

function ball(
  partial: Partial<BallEvent> & {
    strikerId: string
    nonStrikerId: string
    bowlerId: string
  },
): BallEvent {
  sequence += 1
  return {
    id: `b-${sequence}`,
    inningsId: 'i-1',
    over: 1,
    ballInOver: 1,
    runsOffBat: 0,
    extraRuns: 0,
    totalRuns: 0,
    isWicket: false,
    isFreeHit: false,
    isVoided: false,
    recordedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

describe('reduce', () => {
  const events: BallEvent[] = [
    ball({
      strikerId: 'p1',
      nonStrikerId: 'p2',
      bowlerId: 'b1',
      over: 1,
      ballInOver: 1,
      runsOffBat: 1,
      totalRuns: 1,
    }),
    ball({
      strikerId: 'p2',
      nonStrikerId: 'p1',
      bowlerId: 'b1',
      over: 1,
      ballInOver: 2,
      runsOffBat: 4,
      totalRuns: 4,
    }),
    ball({
      strikerId: 'p2',
      nonStrikerId: 'p1',
      bowlerId: 'b1',
      over: 1,
      ballInOver: 2,
      extraType: 'wide',
      extraRuns: 1,
      totalRuns: 1,
    }),
    ball({
      strikerId: 'p2',
      nonStrikerId: 'p1',
      bowlerId: 'b1',
      over: 1,
      ballInOver: 3,
      runsOffBat: 6,
      totalRuns: 6,
    }),
    ball({
      strikerId: 'p2',
      nonStrikerId: 'p1',
      bowlerId: 'b1',
      over: 1,
      ballInOver: 4,
      isWicket: true,
      wicketKind: 'bowled',
      dismissedPlayerId: 'p2',
    }),
    ball({
      strikerId: 'p3',
      nonStrikerId: 'p1',
      bowlerId: 'b1',
      over: 1,
      ballInOver: 5,
      runsOffBat: 2,
      totalRuns: 2,
    }),
    ball({
      strikerId: 'p3',
      nonStrikerId: 'p1',
      bowlerId: 'b1',
      over: 1,
      ballInOver: 6,
      runsOffBat: 0,
      totalRuns: 0,
    }),
  ]

  it('aggregates runs, wickets, legal balls and extras', () => {
    const state = reduce(events, { oversLimit: 2 })

    expect(state.runs).toBe(14)
    expect(state.wickets).toBe(1)
    expect(state.balls).toBe(6)
    expect(state.overs).toBe('1.0')
    expect(state.extras.wides).toBe(1)
    expect(state.extras.total).toBe(1)
    expect(state.isComplete).toBe(false)
  })

  it('records fall of wickets and bowling figures', () => {
    const state = reduce(events, { oversLimit: 2 })

    expect(state.fow).toHaveLength(1)
    expect(state.fow[0]).toMatchObject({
      wicketNumber: 1,
      teamRuns: 12,
      dismissedPlayerId: 'p2',
    })

    const bowler = state.bowling.find((b) => b.playerId === 'b1')
    expect(bowler?.balls).toBe(6)
    expect(bowler?.wickets).toBe(1)
    expect(bowler?.runs).toBe(14)
  })

  it('credits runs to the right batter and marks the dismissed one out', () => {
    const state = reduce(events, { oversLimit: 2 })

    const p1 = state.batting.find((b) => b.playerId === 'p1')
    const p2 = state.batting.find((b) => b.playerId === 'p2')
    const p3 = state.batting.find((b) => b.playerId === 'p3')

    expect(p1?.runs).toBe(1)
    expect(p2?.runs).toBe(10)
    expect(p2?.out).toBe(true)
    expect(p2?.dismissal?.kind).toBe('bowled')
    expect(p3?.runs).toBe(2)
  })

  it('completes the innings when overs are exhausted', () => {
    const state = reduce(events, { oversLimit: 1 })
    expect(state.isComplete).toBe(true)
    expect(state.completionReason).toBe('overs')
  })

  it('ignores voided (undone) events', () => {
    const withVoid = [
      ...events,
      ball({
        strikerId: 'p3',
        nonStrikerId: 'p1',
        bowlerId: 'b1',
        over: 2,
        ballInOver: 1,
        runsOffBat: 4,
        totalRuns: 4,
        isVoided: true,
      }),
    ]
    const state = reduce(withVoid, { oversLimit: 2 })
    expect(state.runs).toBe(14)
    expect(state.balls).toBe(6)
  })

  it('computes chase metrics when a target is supplied', () => {
    const state = reduce(events, { oversLimit: 20, targetRuns: 100 })
    expect(state.target).toBe(100)
    expect(state.runsRequired).toBe(86)
    expect(state.ballsRemaining).toBe(114)
    expect(state.requiredRunRate).toBeCloseTo((86 * 6) / 114, 5)
  })
})

describe('reduce run-out handling', () => {
  it('counts a run-out as a team wicket without crediting the bowler', () => {
    const state = reduce(
      [
        ball({
          strikerId: 'p1',
          nonStrikerId: 'p2',
          bowlerId: 'b1',
          over: 1,
          ballInOver: 1,
          isWicket: true,
          wicketKind: 'run-out',
          dismissedPlayerId: 'p1',
        }),
        ball({
          strikerId: 'p2',
          nonStrikerId: 'p3',
          bowlerId: 'b1',
          over: 1,
          ballInOver: 2,
          runsOffBat: 1,
          totalRuns: 1,
        }),
      ],
      { oversLimit: 2 },
    )

    expect(state.wickets).toBe(1)
    expect(state.batting.find((b) => b.playerId === 'p1')?.out).toBe(true)
    const bowler = state.bowling.find((b) => b.playerId === 'b1')
    expect(bowler?.wickets).toBe(0)
    expect(state.fow[0]).toMatchObject({
      wicketNumber: 1,
      dismissedPlayerId: 'p1',
    })
  })

  it('marks the dismissed non-striker out on a run-out', () => {
    const state = reduce(
      [
        ball({
          strikerId: 'p1',
          nonStrikerId: 'p2',
          bowlerId: 'b1',
          over: 1,
          ballInOver: 1,
        }),
        ball({
          strikerId: 'p1',
          nonStrikerId: 'p2',
          bowlerId: 'b1',
          over: 1,
          ballInOver: 2,
          isWicket: true,
          wicketKind: 'run-out',
          dismissedPlayerId: 'p2',
        }),
      ],
      { oversLimit: 2 },
    )

    expect(state.batting.find((b) => b.playerId === 'p1')?.out).toBe(false)
    const dismissed = state.batting.find((b) => b.playerId === 'p2')
    expect(dismissed?.out).toBe(true)
    expect(dismissed?.dismissal).toMatchObject({ kind: 'run-out' })
    expect(dismissed?.dismissal?.bowlerId).toBeUndefined()
    expect(state.fow[0]).toMatchObject({ dismissedPlayerId: 'p2' })
  })

  it('still credits the bowler for a bowled dismissal', () => {
    const state = reduce(
      [
        ball({
          strikerId: 'p1',
          nonStrikerId: 'p2',
          bowlerId: 'b1',
          over: 1,
          ballInOver: 1,
          isWicket: true,
          wicketKind: 'bowled',
          dismissedPlayerId: 'p1',
        }),
      ],
      { oversLimit: 2 },
    )

    const bowler = state.bowling.find((b) => b.playerId === 'b1')
    expect(bowler?.wickets).toBe(1)
  })
})
