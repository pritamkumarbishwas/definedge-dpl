import { describe, expect, it } from 'vitest'

import {
  ballToken,
  buildCommentaryLine,
  computePhaseSplits,
  formatOvers,
  reduce,
} from '@/engine'
import type { BallEvent, MatchEvent } from '@/types/domain'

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

describe('partnerships', () => {
  function stand(
    strikerId: string,
    nonStrikerId: string,
    extra: Partial<BallEvent> = {},
  ): BallEvent {
    return ball({ strikerId, nonStrikerId, bowlerId: 'b1', ...extra })
  }

  it('tracks one stand per pair and closes it on the change', () => {
    const state = reduce(
      [
        stand('p1', 'p2', { runsOffBat: 1, totalRuns: 1 }),
        stand('p2', 'p1', { runsOffBat: 4, totalRuns: 4 }),
        stand('p2', 'p1', {
          isWicket: true,
          wicketKind: 'run-out',
          dismissedPlayerId: 'p1',
        }),
        stand('p3', 'p2', { runsOffBat: 2, totalRuns: 2 }),
      ],
      { oversLimit: 2 },
    )

    expect(state.partnerships).toHaveLength(2)
    expect(state.partnerships[0]).toMatchObject({
      number: 1,
      runs: 5,
      balls: 3,
      startBall: 0,
      endBall: 3,
      unbroken: false,
    })
    expect(state.partnerships[0]?.batter1Id).toBe('p1')
    expect(state.partnerships[0]?.batter2Id).toBe('p2')
    expect(state.partnerships[1]).toMatchObject({
      number: 2,
      runs: 2,
      balls: 1,
      startBall: 3,
      unbroken: true,
    })
    expect(state.partnerships[1]?.endBall).toBeUndefined()
  })

  it('keeps a swap-strike pair in the same stand', () => {
    const state = reduce(
      [
        stand('p1', 'p2', { runsOffBat: 1, totalRuns: 1 }),
        stand('p2', 'p1', { runsOffBat: 1, totalRuns: 1 }),
        stand('p1', 'p2', { runsOffBat: 1, totalRuns: 1 }),
      ],
      { oversLimit: 2 },
    )
    expect(state.partnerships).toHaveLength(1)
    expect(state.partnerships[0]).toMatchObject({ runs: 3, balls: 3 })
  })
})

describe('bowler extra columns', () => {
  it('counts wides and no-balls per bowler', () => {
    const state = reduce(
      [
        ball({
          strikerId: 'p1',
          nonStrikerId: 'p2',
          bowlerId: 'b1',
          extraType: 'wide',
          extraRuns: 1,
          totalRuns: 1,
        }),
        ball({
          strikerId: 'p1',
          nonStrikerId: 'p2',
          bowlerId: 'b1',
          extraType: 'no-ball',
          extraRuns: 1,
          runsOffBat: 4,
          totalRuns: 5,
        }),
        ball({
          strikerId: 'p1',
          nonStrikerId: 'p2',
          bowlerId: 'b1',
          runsOffBat: 2,
          totalRuns: 2,
        }),
      ],
      { oversLimit: 2 },
    )

    const bowler = state.bowling.find((b) => b.playerId === 'b1')
    expect(bowler?.wides).toBe(1)
    expect(bowler?.noBalls).toBe(1)
    // The wide and the no-ball are both charged to the bowler; byes would not
    // be. Only the leg-ball delivery consumes an over slot.
    expect(bowler?.runs).toBe(8)
    expect(bowler?.balls).toBe(1)
    expect(state.balls).toBe(1)
    expect(state.runs).toBe(8)
    expect(state.extras.wides).toBe(1)
    expect(state.extras.noBalls).toBe(1)
  })
})

describe('ballsPerOver', () => {
  it('formats overs and completes innings on the custom quota', () => {
    expect(formatOvers(98, 8)).toBe('12.2')
    expect(formatOvers(7)).toBe('1.1')

    const events = [1, 2, 3, 4, 5].map((n) =>
      ball({
        strikerId: 'p1',
        nonStrikerId: 'p2',
        bowlerId: 'b1',
        over: 1,
        ballInOver: n,
      }),
    )
    const state = reduce(events, { oversLimit: 1, ballsPerOver: 5 })
    expect(state.balls).toBe(5)
    expect(state.overs).toBe('1.0')
    expect(state.isComplete).toBe(true)
    expect(state.completionReason).toBe('overs')
  })
})

describe('wideBallReBowl = false', () => {
  it('lets a wide consume the over slot', () => {
    const events: BallEvent[] = [1, 2, 3, 4, 5].map((n) =>
      ball({
        strikerId: 'p1',
        nonStrikerId: 'p2',
        bowlerId: 'b1',
        over: 1,
        ballInOver: n,
      }),
    )
    events.push(
      ball({
        strikerId: 'p1',
        nonStrikerId: 'p2',
        bowlerId: 'b1',
        over: 1,
        ballInOver: 6,
        extraType: 'wide',
        extraRuns: 1,
        totalRuns: 1,
      }),
    )

    const state = reduce(events, {
      oversLimit: 1,
      wideBallReBowl: false,
    })
    expect(state.balls).toBe(6)
    expect(state.overs).toBe('1.0')
    expect(state.isComplete).toBe(true)
  })
})

describe('retired hurt', () => {
  function action(
    type: MatchEvent['type'],
    playerId: string,
    createdAt: string,
  ): MatchEvent {
    return {
      id: `a-${type}-${playerId}-${createdAt}`,
      matchId: 'm-1',
      inningsId: 'i-1',
      type,
      message: type,
      payload: { playerId },
      createdAt,
    }
  }

  const baseEvents: BallEvent[] = [
    ball({
      strikerId: 'p1',
      nonStrikerId: 'p2',
      bowlerId: 'b1',
      over: 1,
      ballInOver: 1,
      runsOffBat: 3,
      totalRuns: 3,
    }),
    ball({
      strikerId: 'p2',
      nonStrikerId: 'p1',
      bowlerId: 'b1',
      over: 1,
      ballInOver: 2,
      runsOffBat: 1,
      totalRuns: 1,
    }),
  ]

  it('marks a retired batter who has not returned', () => {
    const state = reduce(baseEvents, {
      oversLimit: 2,
      actions: [action('retire', 'p1', '2026-01-01T00:00:01.000Z')],
    })
    const p1 = state.batting.find((b) => b.playerId === 'p1')
    expect(p1?.retiredHurt).toBe(true)
    expect(p1?.out).toBe(false)
  })

  it('clears the mark when the batter returns', () => {
    const state = reduce(baseEvents, {
      oversLimit: 2,
      actions: [
        action('retire', 'p1', '2026-01-01T00:00:01.000Z'),
        action('retire-return', 'p1', '2026-01-01T00:00:02.000Z'),
      ],
    })
    const p1 = state.batting.find((b) => b.playerId === 'p1')
    expect(p1?.retiredHurt).toBeUndefined()
  })
})

describe('computePhaseSplits', () => {
  const overs = Array.from({ length: 20 }, (_, i) => ({
    over: i + 1,
    runs: i < 6 ? 10 : i >= 15 ? 4 : 6,
    wickets: i === 5 ? 2 : i === 17 ? 1 : 0,
  }))

  it('splits powerplay and death windows', () => {
    const splits = computePhaseSplits(overs)
    // Powerplay: overs 1-6 at 10 runs each, 2 wickets.
    expect(splits.powerplay).toMatchObject({
      runs: 60,
      wickets: 2,
      balls: 36,
      overs: 6,
    })
    // Death: overs 16-20 at 4 runs each, 1 wicket.
    expect(splits.death).toMatchObject({
      runs: 20,
      wickets: 1,
      balls: 30,
      overs: 5,
    })
    expect(splits.totalOvers).toBe(20)
  })

  it('uses the quota when given', () => {
    const splits = computePhaseSplits(overs.slice(0, 10), {
      totalOvers: 20,
      deathOvers: 5,
    })
    expect(splits.death.overs).toBe(0)
    expect(splits.powerplay.overs).toBe(6)
  })

  it('handles an empty innings', () => {
    const splits = computePhaseSplits([])
    expect(splits.totalOvers).toBe(0)
    expect(splits.powerplay.runs).toBe(0)
  })
})

describe('buildCommentaryLine', () => {
  const names = (id: string) => `Player ${id.slice(1)}`

  it('describes a caught dismissal with the fielder', () => {
    const line = buildCommentaryLine(
      ball({
        strikerId: 'p1',
        nonStrikerId: 'p2',
        bowlerId: 'b1',
        over: 12,
        ballInOver: 4,
        isWicket: true,
        wicketKind: 'caught',
        dismissedPlayerId: 'p1',
        fielderId: 'p3',
      }),
      names,
    )
    expect(line).toContain('12.4')
    expect(line).toContain('OUT!')
    expect(line).toContain('c Player 3 b Player 1')
  })

  it('describes boundaries and dots', () => {
    expect(
      buildCommentaryLine(
        ball({
          strikerId: 'p1',
          nonStrikerId: 'p2',
          bowlerId: 'b1',
          runsOffBat: 6,
          totalRuns: 6,
        }),
        names,
      ),
    ).toContain('SIX!')
    expect(
      buildCommentaryLine(
        ball({
          strikerId: 'p1',
          nonStrikerId: 'p2',
          bowlerId: 'b1',
        }),
        names,
      ),
    ).toContain('no run')
  })

  it('describes a wide', () => {
    const line = buildCommentaryLine(
      ball({
        strikerId: 'p1',
        nonStrikerId: 'p2',
        bowlerId: 'b1',
        extraType: 'wide',
        extraRuns: 1,
        totalRuns: 1,
      }),
      names,
    )
    expect(line).toContain('wide')
  })
})

describe('ballToken', () => {
  it('maps deliveries to display tokens', () => {
    expect(
      ballToken(
        ball({
          strikerId: 'p1',
          nonStrikerId: 'p2',
          bowlerId: 'b1',
          isWicket: true,
        }),
      ),
    ).toBe('W')
    expect(
      ballToken(
        ball({
          strikerId: 'p1',
          nonStrikerId: 'p2',
          bowlerId: 'b1',
          extraType: 'leg-bye',
          extraRuns: 2,
          totalRuns: 2,
        }),
      ),
    ).toBe('2lb')
  })
})
