import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { zonedWallTimeToIso } from '@/lib/date'

import { devControls } from '../dev-controls'
import {
  ServiceError,
  type MatchDraftInput,
  type RecordBallInput,
} from '../types'
import { createDemoServices } from './services'
import { store } from './store'

/**
 * The demo services add 300-600ms of simulated latency per call. Fake timers
 * let the suite run instantly while still exercising the real code path.
 */
async function call<T>(fn: () => Promise<T>): Promise<T> {
  const promise = fn()
  // Attach a handler immediately so a rejection during timer advancement is
  // not reported as unhandled before the test gets a chance to await it.
  void promise.catch(() => {})
  await vi.advanceTimersByTimeAsync(1000)
  return promise
}

type Services = ReturnType<typeof createDemoServices>

/** A valid draft payload; venue id varies per test, the rest is fixed. */
function draftInput(
  venueId: string,
  overrides: Partial<MatchDraftInput> = {},
): MatchDraftInput {
  return {
    teamAId: 'team-falcons',
    teamBId: 'team-titans',
    venueId,
    date: '2027-02-01',
    startTime: '09:30',
    timezone: 'Asia/Kolkata',
    format: 'T20',
    oversPerInnings: 20,
    ballsPerOver: 6,
    inningsPerSide: 2,
    dlsEnabled: false,
    superOverEnabled: true,
    freeHitOnNoBall: true,
    wideBallReBowl: true,
    scorerUserIds: ['user-meera'],
    visibility: 'public',
    notifyFollowers: true,
    ...overrides,
  }
}

/**
 * Record one delivery with the bowler, striker and non-striker the engine
 * expects next — the same resolution the scoring console performs.
 */
async function recordNextBall(
  services: Services,
  matchId: string,
  ball: Omit<RecordBallInput, 'matchId' | 'bowlerId'>,
) {
  const ctx = await call(() => services.scoring.getContext(matchId))
  const bowlerId = ctx.nextBall?.bowlerId
  if (!bowlerId) throw new Error(`No next-ball context for ${matchId}`)
  return call(() => services.scoring.recordBall({ matchId, bowlerId, ...ball }))
}

beforeEach(() => {
  vi.useFakeTimers()
  window.localStorage.clear()
  store.reset()
  devControls.reset()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('matches service', () => {
  const services = createDemoServices()

  it('lists non-draft matches with live matches first', async () => {
    const matches = await call(() => services.matches.list())
    expect(matches.map((entry) => entry.match.id)).toEqual([
      'match-m1',
      'match-m2',
      'match-u1',
      'match-u2',
      'match-u3',
      'match-c3',
      'match-c1',
      'match-c4',
      'match-c2',
    ])
    expect(matches[0].match.status).toBe('live')
  })

  it('scopes the list by tab', async () => {
    const drafts = await call(() => services.matches.list({ tab: 'drafts' }))
    expect(drafts.map((entry) => entry.match.id)).toEqual([
      'match-d1',
      'match-d2',
    ])

    const live = await call(() => services.matches.list({ tab: 'live' }))
    expect(live.map((entry) => entry.match.id)).toEqual([
      'match-m1',
      'match-m2',
    ])

    const upcoming = await call(() =>
      services.matches.list({ tab: 'upcoming' }),
    )
    expect(upcoming.map((entry) => entry.match.id)).toEqual([
      'match-u2',
      'match-u1',
      'match-u3',
    ])

    const completed = await call(() =>
      services.matches.list({ tab: 'completed' }),
    )
    expect(completed.map((entry) => entry.match.id)).toEqual([
      'match-c4',
      'match-c2',
      'match-c1',
      'match-c3',
    ])
  })

  it('filters by status, team, tournament, month and search', async () => {
    const abandoned = await call(() =>
      services.matches.list({ status: 'abandoned' }),
    )
    expect(abandoned.map((entry) => entry.match.id)).toEqual(['match-c2'])

    const falcons = await call(() =>
      services.matches.list({ teamId: 'team-falcons' }),
    )
    expect(falcons.some((entry) => entry.match.id === 'match-m1')).toBe(true)
    for (const entry of falcons) {
      expect(
        entry.match.teamAId === 'team-falcons' ||
          entry.match.teamBId === 'team-falcons',
      ).toBe(true)
    }

    const winter = await call(() =>
      services.matches.list({ tournamentId: 'tournament-winter-cup' }),
    )
    expect(winter.map((entry) => entry.match.id).sort()).toEqual([
      'match-c3',
      'match-m1',
      'match-u1',
    ])

    const january = await call(() =>
      services.matches.list({ month: '2027-01' }),
    )
    expect(january.map((entry) => entry.match.id)).toEqual(['match-u3'])
    const draftJanuary = await call(() =>
      services.matches.list({ tab: 'drafts', month: '2027-01' }),
    )
    expect(draftJanuary.map((entry) => entry.match.id)).toEqual([
      'match-d1',
      'match-d2',
    ])

    const titans = await call(() => services.matches.list({ search: 'Titans' }))
    expect(titans.some((entry) => entry.match.id === 'match-m1')).toBe(true)
    const none = await call(() =>
      services.matches.list({ search: 'no-such-team' }),
    )
    expect(none).toHaveLength(0)
  })

  it('exposes the M1 scoreline in the list', async () => {
    const matches = await call(() => services.matches.list())
    const m1 = matches.find((entry) => entry.match.id === 'match-m1')
    expect(m1?.scores).toHaveLength(2)

    const titans = m1?.scores?.find((score) => score.teamId === 'team-titans')
    expect(titans?.runs).toBe(168)
    expect(titans?.wickets).toBe(7)
    expect(titans?.overs).toBe('20.0')

    const falcons = m1?.scores?.find((score) => score.teamId === 'team-falcons')
    expect(falcons?.runs).toBe(142)
    expect(falcons?.wickets).toBe(4)
    expect(falcons?.overs).toBe('16.2')
  })

  it('returns a match detail with reduced chase metrics', async () => {
    const detail = await call(() => services.matches.get('match-m1'))
    expect(detail.innings).toHaveLength(2)
    expect(detail.venue).toBeTruthy()
    expect(detail.squad).toHaveLength(24)

    const chase = detail.innings[1]
    expect(chase.state.runs).toBe(142)
    expect(chase.state.runsRequired).toBe(27)
    expect(chase.state.ballsRemaining).toBe(22)
  })

  it('throws a not-found ServiceError for an unknown match', async () => {
    await expect(
      call(() => services.matches.get('does-not-exist')),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('derives the result for a completed match', async () => {
    const detail = await call(() => services.matches.get('match-c3'))
    expect(detail.result?.winnerTeamId).toBe('team-titans')
    expect(detail.result?.isTie).toBe(false)
    expect(detail.result?.description).toBe('Titans CC won by 15 runs')
  })

  it('returns the super-over detail for match-c1', async () => {
    const detail = await call(() => services.matches.get('match-c1'))
    expect(detail.innings).toHaveLength(4)
    expect(detail.innings.map((entry) => entry.innings.kind)).toEqual([
      'innings',
      'innings',
      'super-over',
      'super-over',
    ])
    expect(detail.result?.winnerTeamId).toBe('team-eagles')
    expect(detail.result?.isTie).toBe(false)
    expect(detail.result?.description).toContain('Super Over')
    expect(detail.audit.length).toBeGreaterThan(0)
  })

  it('derives an abandoned result for match-c2', async () => {
    const detail = await call(() => services.matches.get('match-c2'))
    expect(detail.match.status).toBe('abandoned')
    expect(detail.result?.winnerTeamId).toBeNull()
    expect(detail.result?.isTie).toBe(true)
    expect(detail.result?.description).toContain('Abandoned')
  })

  it('leaves the result unset before the match is decided', async () => {
    const live = await call(() => services.matches.get('match-m1'))
    expect(live.result).toBeUndefined()

    const tossed = await call(() => services.matches.get('match-u1'))
    expect(tossed.result).toBeUndefined()
    expect(tossed.events.some((event) => event.type === 'toss')).toBe(true)
  })

  it('filters by venue, scorer and date range', async () => {
    const all = await call(() => services.matches.list())

    const greenfield = await call(() =>
      services.matches.list({ venueId: 'venue-greenfield' }),
    )
    expect(greenfield.length).toBeGreaterThan(0)
    for (const entry of greenfield) {
      expect(entry.match.venueId).toBe('venue-greenfield')
    }

    const scored = all.find((entry) => entry.match.scorerUserIds.length > 0)
    if (!scored) throw new Error('expected a seeded match with a scorer')
    const [scorerId] = scored.match.scorerUserIds
    const byScorer = await call(() =>
      services.matches.list({ scorerUserId: scorerId }),
    )
    expect(byScorer.some((entry) => entry.match.id === scored.match.id)).toBe(
      true,
    )
    for (const entry of byScorer) {
      expect(entry.match.scorerUserIds).toContain(scorerId)
    }

    const window = await call(() =>
      services.matches.list({ dateFrom: '2026-12-24', dateTo: '2026-12-24' }),
    )
    const expected = all
      .filter((entry) => entry.match.date === '2026-12-24')
      .map((entry) => entry.match.id)
      .sort()
    expect(window.map((entry) => entry.match.id).sort()).toEqual(expected)
  })

  it('resolves scorer display names on list rows', async () => {
    const matches = await call(() => services.matches.list())
    const m1 = matches.find((entry) => entry.match.id === 'match-m1')
    expect(m1?.scorerNames).toEqual(['Meera Joshi'])

    const c3 = matches.find((entry) => entry.match.id === 'match-c3')
    expect(c3?.scorerNames).toEqual(['Kabir Singh'])
  })

  it('exposes every delivery sorted by innings, over and ball', async () => {
    const detail = await call(() => services.matches.get('match-m1'))
    const events = detail.ballEvents
    expect(events.length).toBeGreaterThan(0)

    const inningsRank = new Map(
      detail.innings.map((entry, index) => [entry.innings.id, index]),
    )
    let previous: [number, number, number] | null = null
    for (const event of events) {
      const rank: [number, number, number] = [
        inningsRank.get(event.inningsId) ?? Number.MAX_SAFE_INTEGER,
        event.over,
        event.ballInOver,
      ]
      if (previous) {
        const ordered =
          rank[0] > previous[0] ||
          (rank[0] === previous[0] &&
            (rank[1] > previous[1] ||
              (rank[1] === previous[1] && rank[2] >= previous[2])))
        expect(ordered).toBe(true)
      }
      previous = rank
    }
  })

  it('keeps scorecard totals in step with the scoring context', async () => {
    const detail = await call(() => services.matches.get('match-m1'))
    const ctx = await call(() => services.scoring.getContext('match-m1'))

    const active = detail.innings.find(
      (entry) => entry.innings.id === ctx.inningsId,
    )
    if (!active) throw new Error('expected the active innings in the detail')
    expect(active.state.runs).toBe(ctx.state.runs)
    expect(active.state.wickets).toBe(ctx.state.wickets)
    expect(active.state.balls).toBe(ctx.state.balls)
    expect(active.state.overs).toBe(ctx.state.overs)
    expect(active.state.extras.total).toBe(ctx.state.extras.total)
    expect(active.state.batting).toEqual(ctx.state.batting)
    expect(active.state.bowling).toEqual(ctx.state.bowling)
  })
})

describe('teams, players and tournaments', () => {
  const services = createDemoServices()

  it('lists five teams and sixty players', async () => {
    const teams = await call(() => services.teams.list())
    const players = await call(() => services.players.list())
    expect(teams).toHaveLength(5)
    expect(players).toHaveLength(60)
  })

  it('returns a team detail with its squad', async () => {
    const team = await call(() => services.teams.get('team-falcons'))
    expect(team.players).toHaveLength(12)
  })

  it('returns a player detail with its squads', async () => {
    const players = await call(() => services.players.list())
    const detail = await call(() => services.players.get(players[0].id))
    expect(detail.name).toBe(players[0].name)
    expect(detail.squads.length).toBeGreaterThan(0)
    for (let i = 1; i < detail.squads.length; i += 1) {
      expect(
        detail.squads[i - 1].team.name.localeCompare(
          detail.squads[i].team.name,
        ),
      ).toBeLessThanOrEqual(0)
    }
  })

  it('throws a not-found ServiceError for an unknown player', async () => {
    await expect(
      call(() => services.players.get('does-not-exist')),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('orders tournament standings by points', async () => {
    const detail = await call(() =>
      services.tournaments.get('tournament-winter-cup'),
    )
    expect(detail.standings.length).toBeGreaterThan(1)
    for (let i = 1; i < detail.standings.length; i += 1) {
      expect(detail.standings[i - 1].points.points).toBeGreaterThanOrEqual(
        detail.standings[i].points.points,
      )
    }
  })
})

describe('scoring service', () => {
  const services = createDemoServices()

  it('reproduces the live chase state', async () => {
    const ctx = await call(() => services.scoring.getContext('match-m1'))
    expect(ctx.inningsId).toBe('match-m1-innings-2')
    expect(ctx.inningsKind).toBe('innings')
    expect(ctx.state.runs).toBe(142)
    expect(ctx.state.runsRequired).toBe(27)
    expect(ctx.state.ballsRemaining).toBe(22)
    expect(ctx.state.isComplete).toBe(false)
    expect(ctx.target).toEqual({ teamId: 'team-titans', runs: 169 })
    expect(ctx.unsyncedBalls).toBe(3)
    expect(ctx.overs.length).toBeGreaterThan(0)
  })

  it('records a boundary then undoes it', async () => {
    const before = await call(() => services.scoring.getContext('match-m1'))
    expect(before.state.runs).toBe(142)

    const after = await recordNextBall(services, 'match-m1', { runsOffBat: 4 })
    expect(after.state.runs).toBe(146)

    const undone = await call(() => services.scoring.undoLastBall('match-m1'))
    expect(undone.state.runs).toBe(142)
  })

  it('refuses to score matches that are not live', async () => {
    for (const matchId of ['match-c3', 'match-c2', 'match-u1', 'match-u3']) {
      await expect(
        call(() =>
          services.scoring.recordBall({
            matchId,
            bowlerId: 'player-falcons-1',
            runsOffBat: 1,
          }),
        ),
      ).rejects.toBeInstanceOf(ServiceError)
    }
  })

  it('rejects runs off the bat on a wide', async () => {
    const ctx = await call(() => services.scoring.getContext('match-m1'))
    await expect(
      call(() =>
        services.scoring.recordBall({
          matchId: 'match-m1',
          bowlerId: ctx.nextBall!.bowlerId,
          runsOffBat: 4,
          extraType: 'wide',
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('rotates the strike when a single is recorded', async () => {
    const before = await call(() => services.scoring.getContext('match-m1'))
    const striker = before.nextBall!.strikerId
    const nonStriker = before.nextBall!.nonStrikerId

    await recordNextBall(services, 'match-m1', { runsOffBat: 1 })

    const after = await call(() => services.scoring.getContext('match-m1'))
    expect(after.nextBall!.strikerId).toBe(nonStriker)
    expect(after.nextBall!.nonStrikerId).toBe(striker)
  })

  it('sends a new batter in after a wicket', async () => {
    const before = await call(() => services.scoring.getContext('match-m1'))
    const outStriker = before.nextBall!.strikerId
    expect(outStriker).toBeTruthy()

    await recordNextBall(services, 'match-m1', {
      runsOffBat: 0,
      isWicket: true,
      wicketKind: 'bowled',
    })

    const after = await call(() => services.scoring.getContext('match-m1'))
    expect(after.state.wickets).toBe(5)
    expect(
      after.state.batting.find((b) => b.playerId === outStriker)?.out,
    ).toBe(true)
    expect(after.nextBall!.strikerId).not.toBe(outStriker)
  })

  it('sends in the right batter when the non-striker is run out', async () => {
    const before = await call(() => services.scoring.getContext('match-m1'))
    const striker = before.nextBall!.strikerId
    const nonStriker = before.nextBall!.nonStrikerId
    expect(striker).toBeTruthy()
    expect(nonStriker).toBeTruthy()

    await recordNextBall(services, 'match-m1', {
      runsOffBat: 0,
      isWicket: true,
      wicketKind: 'run-out',
      dismissedPlayerId: nonStriker,
    })

    const after = await call(() => services.scoring.getContext('match-m1'))
    expect(
      after.state.batting.find((b) => b.playerId === nonStriker)?.out,
    ).toBe(true)
    expect(after.nextBall!.strikerId).toBe(striker)
    expect(after.nextBall!.nonStrikerId).not.toBe(striker)
    expect(after.nextBall!.nonStrikerId).not.toBe(nonStriker)
  })

  it('honours an explicit next batter on a wicket', async () => {
    const before = await call(() => services.scoring.getContext('match-m1'))
    const outStriker = before.nextBall!.strikerId
    const chosen = before.nextBatterOptions[0]
    expect(chosen).toBeTruthy()

    await recordNextBall(services, 'match-m1', {
      runsOffBat: 0,
      isWicket: true,
      wicketKind: 'bowled',
      nextBatterId: chosen,
    })

    const after = await call(() => services.scoring.getContext('match-m1'))
    expect(after.nextBall!.strikerId).toBe(chosen)
    expect(
      after.state.batting.find((b) => b.playerId === outStriker)?.out,
    ).toBe(true)
  })

  it('rejects a next-batter choice on a non-wicket delivery', async () => {
    const ctx = await call(() => services.scoring.getContext('match-m1'))
    await expect(
      call(() =>
        services.scoring.recordBall({
          matchId: 'match-m1',
          bowlerId: ctx.nextBall!.bowlerId,
          runsOffBat: 1,
          nextBatterId: ctx.nextBatterOptions[0],
        }),
      ),
    ).rejects.toThrow(/Only a wicket delivery can name the next batter/)
  })

  it('rejects a next batter outside the batting XI', async () => {
    const ctx = await call(() => services.scoring.getContext('match-m1'))
    const opposition = ctx.bowlerOptions[0].playerId
    await expect(
      call(() =>
        services.scoring.recordBall({
          matchId: 'match-m1',
          bowlerId: ctx.nextBall!.bowlerId,
          runsOffBat: 0,
          isWicket: true,
          wicketKind: 'bowled',
          nextBatterId: opposition,
        }),
      ),
    ).rejects.toThrow(/must be in the batting XI/)
  })

  it('rejects an already-dismissed next batter', async () => {
    const before = await call(() => services.scoring.getContext('match-m1'))
    const outStriker = before.nextBall!.strikerId
    expect(outStriker).toBeTruthy()
    await recordNextBall(services, 'match-m1', {
      runsOffBat: 0,
      isWicket: true,
      wicketKind: 'bowled',
    })

    const ctx = await call(() => services.scoring.getContext('match-m1'))
    await expect(
      call(() =>
        services.scoring.recordBall({
          matchId: 'match-m1',
          bowlerId: ctx.nextBall!.bowlerId,
          runsOffBat: 0,
          isWicket: true,
          wicketKind: 'bowled',
          nextBatterId: outStriker,
        }),
      ),
    ).rejects.toThrow(/already been dismissed/)
  })

  it('rejects a next batter already at the crease', async () => {
    const ctx = await call(() => services.scoring.getContext('match-m1'))
    const striker = ctx.nextBall!.strikerId
    if (!striker) throw new Error('Expected a striker in the live context')
    await expect(
      call(() =>
        services.scoring.recordBall({
          matchId: 'match-m1',
          bowlerId: ctx.nextBall!.bowlerId,
          runsOffBat: 0,
          isWicket: true,
          wicketKind: 'bowled',
          nextBatterId: striker,
        }),
      ),
    ).rejects.toThrow(/already at the crease/)
  })

  it('lists only available next-batter options', async () => {
    const before = await call(() => services.scoring.getContext('match-m1'))
    const atCrease = [before.nextBall?.strikerId, before.nextBall?.nonStrikerId]
    for (const id of atCrease) {
      if (id) expect(before.nextBatterOptions).not.toContain(id)
    }

    const outStriker = before.nextBall!.strikerId
    await recordNextBall(services, 'match-m1', {
      runsOffBat: 0,
      isWicket: true,
      wicketKind: 'bowled',
    })

    const after = await call(() => services.scoring.getContext('match-m1'))
    if (outStriker) {
      expect(after.nextBatterOptions).not.toContain(outStriker)
    }
  })

  it('rejects a negative runs-off-bat value', async () => {
    const ctx = await call(() => services.scoring.getContext('match-m1'))
    await expect(
      call(() =>
        services.scoring.recordBall({
          matchId: 'match-m1',
          bowlerId: ctx.nextBall!.bowlerId,
          runsOffBat: -1,
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('rejects a fractional extra-runs value', async () => {
    const ctx = await call(() => services.scoring.getContext('match-m1'))
    await expect(
      call(() =>
        services.scoring.recordBall({
          matchId: 'match-m1',
          bowlerId: ctx.nextBall!.bowlerId,
          runsOffBat: 0,
          extraType: 'bye',
          extraRuns: 1.5,
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('rejects a non-run-out dismissal on a free hit', async () => {
    const ctx = await call(() => services.scoring.getContext('match-m1'))
    await recordNextBall(services, 'match-m1', {
      runsOffBat: 0,
      extraType: 'no-ball',
    })

    await expect(
      call(() =>
        services.scoring.recordBall({
          matchId: 'match-m1',
          bowlerId: ctx.nextBall!.bowlerId,
          runsOffBat: 0,
          isWicket: true,
          wicketKind: 'bowled',
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('keeps the same bowler until the over ends', async () => {
    const ctx = await call(() => services.scoring.getContext('match-m1'))
    const currentBowler = ctx.nextBall!.bowlerId
    const other = ctx.bowlerOptions.find(
      (option) => option.playerId !== currentBowler,
    )
    expect(other).toBeTruthy()

    await expect(
      call(() =>
        services.scoring.recordBall({
          matchId: 'match-m1',
          bowlerId: other!.playerId,
          runsOffBat: 1,
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('rotates the bowler at the end of the over', async () => {
    const before = await call(() => services.scoring.getContext('match-m1'))
    const previousBowler = before.nextBall!.bowlerId
    expect(previousBowler).toBeTruthy()

    // The chase is 2 legal balls into over 17; four dots end the over.
    for (let i = 0; i < 4; i += 1) {
      await recordNextBall(services, 'match-m1', { runsOffBat: 0 })
    }

    const atBoundary = await call(() => services.scoring.getContext('match-m1'))
    expect(atBoundary.state.overs).toBe('17.0')
    expect(atBoundary.nextBall!.over).toBe(18)
    const newBowler = atBoundary.nextBall!.bowlerId
    expect(newBowler).not.toBe(previousBowler)

    await recordNextBall(services, 'match-m1', { runsOffBat: 0 })

    const after = await call(() => services.scoring.getContext('match-m1'))
    expect(after.state.overs).toBe('17.1')
    expect(after.nextBall!.bowlerId).toBe(newBowler)
  })

  it('completes the match when the chase is won and reverts on undo', async () => {
    // The chase needs 27 off 22: four sixes and a three win it with five balls.
    for (const runs of [6, 6, 6, 6, 3]) {
      await recordNextBall(services, 'match-m1', { runsOffBat: runs })
    }

    const won = await call(() => services.matches.get('match-m1'))
    expect(won.innings[1].state.isComplete).toBe(true)
    expect(won.match.status).toBe('completed')
    expect(won.result?.winnerTeamId).toBe(won.innings[1].innings.teamId)
    expect(won.result?.description).toContain('won by 6 wickets')

    // The status flip must be persisted too, or a fresh page load resurrects
    // the stale "live" badge (regression: save ran before the sync).
    const persisted = JSON.parse(
      window.localStorage.getItem('crickethub.demo.data.v4') ?? '{}',
    ) as { matches: { id: string; status: string }[] }
    expect(persisted.matches.find((m) => m.id === 'match-m1')?.status).toBe(
      'completed',
    )

    await call(() => services.scoring.undoLastBall('match-m1'))
    const reverted = await call(() => services.matches.get('match-m1'))
    expect(reverted.innings[1].state.isComplete).toBe(false)
    expect(reverted.innings[1].state.runs).toBe(166)
    expect(reverted.match.status).toBe('live')
    // Reopening drops the derived result block.
    expect(reverted.result).toBeUndefined()
  })

  it('records a strike swap between deliveries', async () => {
    const before = await call(() => services.scoring.getContext('match-m1'))
    const striker = before.nextBall!.strikerId
    const nonStriker = before.nextBall!.nonStrikerId

    const after = await call(() => services.scoring.swapStrike('match-m1'))
    expect(after.nextBall!.strikerId).toBe(nonStriker)
    expect(after.nextBall!.nonStrikerId).toBe(striker)
    expect(after.actions.some((action) => action.type === 'swap-strike')).toBe(
      true,
    )
  })

  it('retires a batter and queues their return', async () => {
    const before = await call(() => services.scoring.getContext('match-m1'))
    const striker = before.nextBall!.strikerId
    const nonStriker = before.nextBall!.nonStrikerId

    const after = await call(() =>
      services.scoring.retireBatter({
        matchId: 'match-m1',
        playerId: striker,
        returns: true,
        reason: 'Heat exhaustion',
      }),
    )
    expect(after.nextBall!.strikerId).not.toBe(striker)
    expect(after.nextBall!.strikerId).not.toBe(nonStriker)
    expect(after.nextBall!.nonStrikerId).toBe(nonStriker)
    expect(after.actions.some((action) => action.type === 'retire')).toBe(true)

    // Returning a batter who never retired is rejected.
    await expect(
      call(() =>
        services.scoring.retireReturn({
          matchId: 'match-m1',
          playerId: nonStriker,
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)

    const returned = await call(() =>
      services.scoring.retireReturn({ matchId: 'match-m1', playerId: striker }),
    )
    // The retired batter re-enters at the next wicket, not immediately.
    expect(returned.nextBall!.strikerId).toBe(after.nextBall!.strikerId)
  })

  it('records an interruption with a revised chase target', async () => {
    const after = await call(() =>
      services.scoring.recordInterruption({
        matchId: 'match-m1',
        reason: 'Rain delay',
        revisedTargetRuns: 150,
      }),
    )
    expect(after.target?.runs).toBe(150)
    expect(after.state.runsRequired).toBe(8)
    expect(after.actions.some((action) => action.type === 'interruption')).toBe(
      true,
    )

    await expect(
      call(() =>
        services.scoring.recordInterruption({
          matchId: 'match-m1',
          reason: 'x',
          revisedTargetRuns: 0,
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
    await expect(
      call(() =>
        services.scoring.recordInterruption({
          matchId: 'match-m1',
          reason: '',
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('marks the offline chase deliveries as synced', async () => {
    const before = await call(() => services.scoring.getContext('match-m1'))
    expect(before.unsyncedBalls).toBe(3)

    const after = await call(() =>
      services.scoring.syncOfflineBalls('match-m1'),
    )
    expect(after.unsyncedBalls).toBe(0)

    const rows = await call(() => services.dashboard.getLiveMatches())
    const m1 = rows.find((row) => row.match.id === 'match-m1')
    expect(m1?.scoringState).toBe('scoring')
  })

  it('voids an older delivery in place and keeps the audit trail', async () => {
    const balls = store
      .get()
      .ballEvents.filter(
        (event) => event.inningsId === 'match-m1-innings-2' && !event.isVoided,
      )
    const target = balls[balls.length - 1]
    expect(target).toBeTruthy()

    const before = await call(() => services.scoring.getContext('match-m1'))
    const after = await call(() =>
      services.scoring.voidBall({
        matchId: 'match-m1',
        ballId: target.id,
        reason: 'Scorer misread the call',
      }),
    )
    expect(after.state.runs).toBe(before.state.runs - target.totalRuns)

    const detail = await call(() => services.matches.get('match-m1'))
    expect(detail.audit.some((entry) => entry.kind === 'ball-voided')).toBe(
      true,
    )

    await expect(
      call(() =>
        services.scoring.voidBall({
          matchId: 'match-m1',
          ballId: target.id,
          reason: 'again',
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('edits a delivery in place with a note', async () => {
    const ball = store
      .get()
      .ballEvents.find(
        (event) =>
          event.inningsId === 'match-m1-innings-2' &&
          !event.isVoided &&
          !event.editedAt &&
          !event.isWicket &&
          event.runsOffBat === 0 &&
          !event.extraType,
      )
    expect(ball).toBeTruthy()

    const before = await call(() => services.scoring.getContext('match-m1'))
    const after = await call(() =>
      services.scoring.editBall({
        matchId: 'match-m1',
        ballId: ball!.id,
        patch: { runsOffBat: 1 },
        note: 'That was a single, not a dot',
      }),
    )
    expect(after.state.runs).toBe(before.state.runs + 1)

    const persisted = store
      .get()
      .ballEvents.find((event) => event.id === ball!.id)
    expect(persisted?.totalRuns).toBe(1)
    expect(persisted?.editNote).toBe('That was a single, not a dot')

    const detail = await call(() => services.matches.get('match-m1'))
    expect(detail.audit.some((entry) => entry.kind === 'ball-edited')).toBe(
      true,
    )
  })
})

describe('auth service', () => {
  const services = createDemoServices()

  it('signs in as the default admin with the demo password', async () => {
    const session = await call(() =>
      services.auth.signIn({
        email: 'anyone@example.com',
        password: 'demo1234',
      }),
    )
    expect(session.user.id).toBe('user-priya')
    expect(session.role).toBe('admin')

    const current = await call(() => services.auth.getSession())
    expect(current?.user.id).toBe('user-priya')
  })

  it('signs in as the matching seeded user by email', async () => {
    const session = await call(() =>
      services.auth.signIn({
        email: 'vikram.bose@crickethub.demo',
        password: 'demo1234',
      }),
    )
    expect(session.user.id).toBe('user-vikram')
    expect(session.role).toBe('viewer')
  })

  it('rejects an incorrect password', async () => {
    await expect(
      call(() =>
        services.auth.signIn({ email: 'x@example.com', password: 'wrong' }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('clears the session on sign out', async () => {
    await call(() =>
      services.auth.signIn({ email: 'x@example.com', password: 'demo1234' }),
    )
    await call(() => services.auth.signOut())
    const current = await call(() => services.auth.getSession())
    expect(current).toBeNull()
  })

  it('creates an account and signs the new user in as a viewer', async () => {
    const session = await call(() =>
      services.auth.createAccount({
        fullName: 'Test Player',
        email: 'test.player@example.com',
        password: 'password123',
      }),
    )
    expect(session.user.name).toBe('Test Player')
    expect(session.role).toBe('viewer')

    const current = await call(() => services.auth.getSession())
    expect(current?.user.email).toBe('test.player@example.com')
  })

  it('rejects a duplicate email on create account', async () => {
    await call(() =>
      services.auth.createAccount({
        fullName: 'First User',
        email: 'dupe@example.com',
        password: 'password123',
      }),
    )
    await expect(
      call(() =>
        services.auth.createAccount({
          fullName: 'Second User',
          email: 'dupe@example.com',
          password: 'password123',
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('rejects a short password on create account', async () => {
    await expect(
      call(() =>
        services.auth.createAccount({
          fullName: 'Short Pass',
          email: 'short@example.com',
          password: 'abc',
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('simulates an OTP request and validates the identifier', async () => {
    await expect(
      call(() => services.auth.requestOtp('')),
    ).rejects.toBeInstanceOf(ServiceError)
    await expect(
      call(() => services.auth.requestOtp('user@example.com')),
    ).resolves.toBeUndefined()
  })

  it('simulates the password reset flow', async () => {
    await expect(
      call(() => services.auth.requestPasswordReset('user@example.com')),
    ).resolves.toBeUndefined()
    await expect(
      call(() =>
        services.auth.resetPassword({
          identifier: 'user@example.com',
          password: 'short',
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
    await expect(
      call(() =>
        services.auth.resetPassword({
          identifier: 'user@example.com',
          password: 'longenough10',
        }),
      ),
    ).resolves.toBeUndefined()
  })
})

describe('teams CRUD', () => {
  const services = createDemoServices()

  it('creates, updates, archives, hides and restores a team', async () => {
    const created = await call(() =>
      services.teams.create({
        name: 'Kings XI',
        shortName: 'KXL',
        color: '#123456',
        homeVenue: 'Fort Ground',
      }),
    )
    expect(created.name).toBe('Kings XI')
    expect(created.shortName).toBe('KXL')

    const afterCreate = await call(() => services.teams.list())
    expect(afterCreate).toHaveLength(6)

    await call(() =>
      services.teams.update(created.id, { homeVenue: 'New Fort' }),
    )
    const afterUpdate = await call(() => services.teams.get(created.id))
    expect(afterUpdate.homeVenue).toBe('New Fort')

    await call(() => services.teams.archive(created.id))
    const hidden = await call(() => services.teams.list())
    expect(hidden.find((team) => team.id === created.id)).toBeUndefined()
    const withArchived = await call(() =>
      services.teams.list({ includeArchived: true }),
    )
    expect(
      withArchived.find((team) => team.id === created.id)?.isArchived,
    ).toBe(true)

    await call(() => services.teams.restore(created.id))
    const restored = await call(() => services.teams.list())
    expect(restored.find((team) => team.id === created.id)).toBeTruthy()
  })

  it('rejects duplicate names and oversized short names', async () => {
    await expect(
      call(() =>
        services.teams.create({
          name: 'Titans CC',
          shortName: 'TTN',
          color: '#000000',
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
    await expect(
      call(() =>
        services.teams.create({
          name: 'Wanderers',
          shortName: 'WANDERERS',
          color: '#000000',
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })
})

describe('players CRUD', () => {
  const services = createDemoServices()

  it('creates a player and forces privacy for minors', async () => {
    const created = await call(() =>
      services.players.create({
        name: 'New Batter',
        role: 'batter',
        isMinor: true,
        profilePrivate: false,
      }),
    )
    expect(created.isMinor).toBe(true)
    expect(created.profilePrivate).toBe(true)

    const list = await call(() => services.players.list())
    expect(list).toHaveLength(61)
  })

  it('archives and restores a player', async () => {
    const players = await call(() => services.players.list())
    const target = players[0]
    await call(() => services.players.archive(target.id))
    const hidden = await call(() => services.players.list())
    expect(hidden.find((player) => player.id === target.id)).toBeUndefined()
    await call(() => services.players.restore(target.id))
    const shown = await call(() => services.players.list())
    expect(shown.find((player) => player.id === target.id)).toBeTruthy()
  })
})

describe('matches CRUD and lifecycle', () => {
  const services = createDemoServices()

  it('creates a draft match with the full rule set', async () => {
    const venues = await call(() => services.venues.list())
    const input = draftInput(venues[0].id)
    const created = await call(() => services.matches.create(input))
    expect(created.isDraft).toBe(true)
    expect(created.status).toBe('scheduled')
    expect(created.startsAt).toBe(
      zonedWallTimeToIso(input.date, input.startTime, input.timezone),
    )
    expect(created.publicSlug).toBe('falcons-vs-titans-01-feb')

    await expect(
      call(() =>
        services.matches.create(
          draftInput(venues[0].id, { teamBId: 'team-falcons' }),
        ),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
    await expect(
      call(() =>
        services.matches.create(
          draftInput(venues[0].id, { timezone: 'Mars/Olympus' }),
        ),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
    await expect(
      call(() =>
        services.matches.create(draftInput(venues[0].id, { date: '2027-2-1' })),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
    await expect(
      call(() => services.matches.create(draftInput('venue-nope'))),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('accepts a Test match with unlimited overs', async () => {
    const venues = await call(() => services.venues.list())
    const created = await call(() =>
      services.matches.create(
        draftInput(venues[0].id, { format: 'TEST', oversPerInnings: null }),
      ),
    )
    expect(created.format).toBe('TEST')
    expect(created.oversPerInnings).toBeNull()
  })

  it('updates a scheduled match and recomputes the start time', async () => {
    const updated = await call(() =>
      services.matches.update('match-u2', {
        date: '2027-02-14',
        startTime: '10:00',
      }),
    )
    expect(updated.date).toBe('2027-02-14')
    expect(updated.startTime).toBe('10:00')
    expect(updated.startsAt).toBe(
      zonedWallTimeToIso('2027-02-14', '10:00', updated.timezone),
    )

    await expect(
      call(() => services.matches.update('match-c3', { notes: 'too late' })),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('records the toss and starts the match in the elected order', async () => {
    const detail = await call(() => services.matches.get('match-u3'))
    const teamAId = detail.teamA.id

    const tossed = await call(() =>
      services.matches.setToss({
        matchId: 'match-u3',
        winnerTeamId: teamAId,
        decision: 'bat',
      }),
    )
    expect(tossed.status).toBe('toss-done')

    const started = await call(() => services.matches.start('match-u3'))
    expect(started.status).toBe('live')

    const after = await call(() => services.matches.get('match-u3'))
    expect(after.innings).toHaveLength(2)
    expect(after.innings[0].innings.teamId).toBe(teamAId)
    expect(after.innings[1].innings.teamId).not.toBe(teamAId)
    expect(after.events.some((event) => event.type === 'toss')).toBe(true)

    const notifications = await call(() => services.notifications.list())
    expect(
      notifications.some(
        (notification) =>
          notification.type === 'match-started' &&
          notification.entityId === 'match-u3',
      ),
    ).toBe(true)

    await expect(
      call(() => services.matches.start('match-u3')),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('starts the seeded toss-done match with the toss winner batting first', async () => {
    const started = await call(() => services.matches.start('match-u1'))
    expect(started.status).toBe('live')
    const detail = await call(() => services.matches.get('match-u1'))
    expect(detail.innings[0].innings.teamId).toBe('team-falcons')
  })

  it('finalises a draft once squads and scorers are in place', async () => {
    const draft = await call(() => services.matches.get('match-d1'))
    expect(draft.match.isDraft).toBe(true)
    await expect(
      call(() => services.matches.finalize('match-d1')),
    ).rejects.toBeInstanceOf(ServiceError)

    const xis: MatchDraftInput['xis'] = []
    for (const teamId of [draft.teamA.id, draft.teamB.id]) {
      const squad = await call(() => services.players.listByTeam(teamId))
      xis.push({
        teamId,
        xi: squad.slice(0, 11).map((player) => ({ playerId: player.id })),
      })
    }
    await call(() => services.matches.saveSquads('match-d1', xis))
    await call(() => services.matches.assignScorers('match-d1', ['user-meera']))

    const finalized = await call(() => services.matches.finalize('match-d1'))
    expect(finalized.isDraft).toBe(false)
    expect(finalized.status).toBe('scheduled')

    const notifications = await call(() => services.notifications.list())
    expect(
      notifications.some(
        (notification) =>
          notification.type === 'scorer-assigned' &&
          notification.entityId === 'match-d1',
      ),
    ).toBe(true)
  })

  it('records the toss in the draft and applies it on finalise', async () => {
    const xis: MatchDraftInput['xis'] = []
    for (const teamId of ['team-falcons', 'team-titans']) {
      const squad = await call(() => services.players.listByTeam(teamId))
      xis.push({
        teamId,
        xi: squad.slice(0, 11).map((player) => ({ playerId: player.id })),
      })
    }
    const match = await call(() =>
      services.matches.create(
        draftInput('venue-greenfield', {
          tossWinnerTeamId: 'team-titans',
          tossDecision: 'bowl',
          xis,
        }),
      ),
    )
    expect(match.tossWinnerTeamId).toBe('team-titans')
    expect(match.tossDecision).toBe('bowl')
    expect(match.status).toBe('scheduled')

    const finalized = await call(() => services.matches.finalize(match.id))
    expect(finalized.status).toBe('toss-done')

    const detail = await call(() => services.matches.get(match.id))
    expect(
      detail.events.some((event) =>
        /won the toss and elected to bowl/.test(event.message),
      ),
    ).toBe(true)
    expect(detail.audit.some((entry) => entry.kind === 'toss-recorded')).toBe(
      true,
    )
  })

  it('rejects a toss winner outside the fixture', async () => {
    await expect(
      call(() =>
        services.matches.create(
          draftInput('venue-greenfield', {
            tossWinnerTeamId: 'team-rovers',
            tossDecision: 'bat',
          }),
        ),
      ),
    ).rejects.toThrow(/The toss winner must be one of the two teams/)
  })

  it('rejects an unknown toss decision', async () => {
    await expect(
      call(() =>
        services.matches.create(
          draftInput('venue-greenfield', {
            tossWinnerTeamId: 'team-falcons',
            tossDecision: 'field' as never,
          }),
        ),
      ),
    ).rejects.toThrow(/The toss decision must be bat or bowl/)
  })

  it('updates the toss on a draft', async () => {
    const match = await call(() =>
      services.matches.create(draftInput('venue-greenfield')),
    )
    const updated = await call(() =>
      services.matches.update(match.id, {
        tossWinnerTeamId: 'team-falcons',
        tossDecision: 'bat',
      }),
    )
    expect(updated.tossWinnerTeamId).toBe('team-falcons')
    expect(updated.tossDecision).toBe('bat')

    const detail = await call(() => services.matches.get(match.id))
    expect(detail.match.tossWinnerTeamId).toBe('team-falcons')
    expect(detail.match.tossDecision).toBe('bat')
  })

  it('duplicates a match into a fresh draft', async () => {
    const copy = await call(() => services.matches.duplicate('match-m1'))
    expect(copy.id).not.toBe('match-m1')
    expect(copy.isDraft).toBe(true)
    expect(copy.status).toBe('scheduled')
    expect(copy.tossWinnerTeamId).toBeUndefined()
    expect(copy.resultText).toBeUndefined()
    // m1 is Winter Cup fixture #1; the copy takes the next free number.
    expect(copy.matchNumber).toBe(4)
    expect(copy.publicSlug).toBe('falcons-vs-titans-24-dec-2')

    const detail = await call(() => services.matches.get(copy.id))
    expect(detail.squad).toHaveLength(24)
    expect(detail.innings).toHaveLength(0)
  })

  it('cancels a scheduled match with a reason', async () => {
    const cancelled = await call(() =>
      services.matches.cancel('match-u2', 'Ground unavailable'),
    )
    expect(cancelled.status).toBe('cancelled')
    expect(cancelled.abandonReason).toBe('Ground unavailable')

    await expect(
      call(() => services.matches.cancel('match-u2', 'again')),
    ).rejects.toBeInstanceOf(ServiceError)
    await expect(
      call(() => services.matches.cancel('match-d1', 'discard instead')),
    ).rejects.toBeInstanceOf(ServiceError)
    await expect(
      call(() => services.matches.cancel('match-u2', '')),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('abandons a live match as no-result', async () => {
    const abandoned = await call(() =>
      services.matches.abandon(
        'match-m2',
        'Bad light with no ten minutes to play',
      ),
    )
    expect(abandoned.status).toBe('abandoned')
    expect(abandoned.resultType).toBe('no-result')

    const detail = await call(() => services.matches.get('match-m2'))
    expect(detail.result?.description).toContain('Abandoned')

    await expect(
      call(() =>
        services.scoring.recordBall({
          matchId: 'match-m2',
          bowlerId: 'player-falcons-1',
          runsOffBat: 1,
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('saves squads before the match and locks them after', async () => {
    const detail = await call(() => services.matches.get('match-u3'))
    const xis: MatchDraftInput['xis'] = [detail.teamA.id, detail.teamB.id].map(
      (teamId) => ({
        teamId,
        xi: detail.squad
          .filter((row) => row.teamId === teamId && row.role === 'xi')
          .sort((a, b) => (a.battingOrder ?? 0) - (b.battingOrder ?? 0))
          .map((row) => ({
            playerId: row.playerId,
            isCaptain: row.isCaptain,
            isKeeper: row.isKeeper,
          })),
        substitutes: detail.squad
          .filter((row) => row.teamId === teamId && row.role === 'substitute')
          .map((row) => ({ playerId: row.playerId })),
      }),
    )

    const saved = await call(() => services.matches.saveSquads('match-u3', xis))
    expect(saved.squad.filter((row) => row.role === 'xi')).toHaveLength(22)

    // A short XI is rejected.
    await expect(
      call(() =>
        services.matches.saveSquads('match-u3', [
          { ...xis[0], xi: xis[0].xi.slice(0, 10) },
          xis[1],
        ]),
      ),
    ).rejects.toBeInstanceOf(ServiceError)

    // A bench larger than four substitutes is rejected.
    await expect(
      call(() =>
        services.matches.saveSquads('match-u3', [
          {
            ...xis[0],
            substitutes: xis[0].xi
              .slice(0, 5)
              .map((entry) => ({ playerId: entry.playerId })),
          },
          xis[1],
        ]),
      ),
    ).rejects.toThrow(/at most four substitutes/)

    // Live matches lock their squads.
    await expect(
      call(() => services.matches.saveSquads('match-m1', xis)),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('assigns scorers, notifies them and validates the roster', async () => {
    const assigned = await call(() =>
      services.matches.assignScorers('match-u2', ['user-meera']),
    )
    expect(assigned.scorerUserIds).toEqual(['user-meera'])

    const notifications = await call(() => services.notifications.list())
    expect(
      notifications.some(
        (notification) =>
          notification.type === 'scorer-assigned' &&
          notification.entityId === 'match-u2',
      ),
    ).toBe(true)

    await expect(
      call(() => services.matches.assignScorers('match-u2', [])),
    ).rejects.toBeInstanceOf(ServiceError)
    await expect(
      call(() =>
        services.matches.assignScorers('match-u2', [
          'user-meera',
          'user-kabir',
          'user-ananya',
          'user-priya',
        ]),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
    await expect(
      call(() => services.matches.assignScorers('match-u2', ['user-nobody'])),
    ).rejects.toBeInstanceOf(ServiceError)
    await expect(
      call(() => services.matches.assignScorers('match-c3', ['user-meera'])),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('bulk assigns scorers, skipping finished matches', async () => {
    const updated = await call(() =>
      services.matches.bulkAssignScorers({
        matchIds: ['match-u2', 'match-u3', 'match-c3'],
        scorerUserIds: ['user-ananya'],
      }),
    )
    expect(updated.map((match) => match.id)).toEqual(['match-u2', 'match-u3'])

    const u2 = await call(() => services.matches.get('match-u2'))
    expect(u2.match.scorerUserIds).toEqual(['user-ananya'])
    const c3 = await call(() => services.matches.get('match-c3'))
    expect(c3.match.scorerUserIds).toEqual(['user-kabir'])
  })

  it('publishes the result only on demand', async () => {
    for (const runs of [6, 6, 6, 6, 3]) {
      await recordNextBall(services, 'match-m1', { runsOffBat: runs })
    }

    // Auto-completion records the result but does not notify.
    const afterWin = await call(() => services.notifications.list())
    expect(
      afterWin.some(
        (notification) =>
          notification.type === 'result-published' &&
          notification.entityId === 'match-m1',
      ),
    ).toBe(false)

    const published = await call(() =>
      services.matches.publishResult('match-m1'),
    )
    expect(published.resultPublishedAt).toBeTruthy()

    const notifications = await call(() => services.notifications.list())
    const notice = notifications.find(
      (notification) =>
        notification.type === 'result-published' &&
        notification.entityId === 'match-m1',
    )
    expect(notice).toBeTruthy()
    expect(notice?.body).toContain('won by')

    await expect(
      call(() => services.matches.publishResult('match-u3')),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('hides archived matches from the default list', async () => {
    await call(() => services.matches.archive('match-u3'))
    const visible = await call(() => services.matches.list())
    expect(
      visible.find((entry) => entry.match.id === 'match-u3'),
    ).toBeUndefined()
    const all = await call(() =>
      services.matches.list({ includeArchived: true }),
    )
    expect(all.find((entry) => entry.match.id === 'match-u3')).toBeTruthy()
    const archivedTab = await call(() =>
      services.matches.list({ tab: 'archived' }),
    )
    expect(archivedTab.map((entry) => entry.match.id)).toEqual(['match-u3'])

    await call(() => services.matches.restore('match-u3'))
    const restored = await call(() => services.matches.list())
    expect(restored.find((entry) => entry.match.id === 'match-u3')).toBeTruthy()
  })

  it('exposes per-over summaries for charts', async () => {
    const detail = await call(() => services.matches.get('match-m1'))
    const first = detail.innings[0]
    expect(first.overSummary.length).toBeGreaterThan(0)
    const totalRuns = first.overSummary.reduce(
      (sum, over) => sum + over.runs,
      0,
    )
    expect(totalRuns).toBe(first.state.runs)
    const last = first.overSummary[first.overSummary.length - 1]
    expect(last.cumulativeRuns).toBe(first.state.runs)
  })

  it('refuses a super over unless the match is tied and live', async () => {
    await expect(
      call(() => services.matches.startSuperOver('match-m1')),
    ).rejects.toBeInstanceOf(ServiceError)
    await expect(
      call(() => services.matches.startSuperOver('match-c3')),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('runs the super-over flow after a tied chase', async () => {
    // Level the chase at 168 (target 169) and run out the innings.
    const ctx = await call(() => services.scoring.getContext('match-m1'))
    const need = (ctx.target?.runs ?? 0) - 1 - ctx.state.runs
    const remaining = 20 * 6 - ctx.state.balls
    const sixes = Math.floor(need / 6)
    const rest = need - sixes * 6
    const dots = remaining - sixes - (rest > 0 ? 1 : 0)
    expect(rest).toBeLessThanOrEqual(5)
    expect(dots).toBeGreaterThanOrEqual(0)

    for (let i = 0; i < sixes; i += 1) {
      await recordNextBall(services, 'match-m1', { runsOffBat: 6 })
    }
    if (rest > 0) {
      await recordNextBall(services, 'match-m1', { runsOffBat: rest })
    }
    for (let i = 0; i < dots; i += 1) {
      await recordNextBall(services, 'match-m1', { runsOffBat: 0 })
    }

    const tied = await call(() => services.matches.get('match-m1'))
    expect(tied.innings[1].state.runs).toBe(168)
    expect(tied.innings[1].state.isComplete).toBe(true)
    // A tie with super overs enabled keeps the match live, flagged once.
    expect(tied.match.status).toBe('live')
    expect(
      tied.events.some(
        (event) =>
          event.type === 'note' && event.message.includes('Super Over'),
      ),
    ).toBe(true)

    const started = await call(() =>
      services.matches.startSuperOver('match-m1'),
    )
    expect(started.status).toBe('live')

    const detail = await call(() => services.matches.get('match-m1'))
    expect(detail.innings).toHaveLength(4)
    expect(detail.innings[2].innings.kind).toBe('super-over')
    expect(detail.innings[2].innings.battingOrder).toBe(3)
    // The chasing side bats first in the super over.
    expect(detail.innings[2].innings.teamId).toBe(
      detail.innings[1].innings.teamId,
    )
    expect(detail.innings[3].innings.teamId).toBe(
      detail.innings[0].innings.teamId,
    )

    const soCtx = await call(() => services.scoring.getContext('match-m1'))
    expect(soCtx.inningsId).toBe('match-m1-innings-3')
    expect(soCtx.inningsKind).toBe('super-over')
    expect(soCtx.state.isComplete).toBe(false)

    // A second super over is refused.
    await expect(
      call(() => services.matches.startSuperOver('match-m1')),
    ).rejects.toBeInstanceOf(ServiceError)
  })
})

describe('notifications, claims, activity and users', () => {
  const services = createDemoServices()

  it('seeds all four notification types and counts unread', async () => {
    const notifications = await call(() => services.notifications.list())
    const types = new Set(notifications.map((entry) => entry.type))
    expect(types.has('match-started')).toBe(true)
    expect(types.has('result-published')).toBe(true)
    expect(types.has('claim-requested')).toBe(true)
    expect(types.has('scorer-assigned')).toBe(true)
    expect(notifications.some((entry) => !entry.readAt)).toBe(true)
    // Newest first.
    for (let i = 1; i < notifications.length; i += 1) {
      expect(
        notifications[i - 1].createdAt.localeCompare(
          notifications[i].createdAt,
        ),
      ).toBeGreaterThanOrEqual(0)
    }
  })

  it('marks one and then all notifications read', async () => {
    const before = await call(() => services.notifications.list())
    const unread = before.find((entry) => !entry.readAt)
    expect(unread).toBeTruthy()

    const afterOne = await call(() =>
      services.notifications.markRead(unread!.id),
    )
    expect(
      afterOne.find((entry) => entry.id === unread!.id)?.readAt,
    ).toBeTruthy()

    const afterAll = await call(() => services.notifications.markAllRead())
    expect(afterAll.every((entry) => entry.readAt)).toBe(true)
  })

  it('creates a claim, notifies, then approves it into the squad', async () => {
    const claim = await call(() =>
      services.claims.create({
        playerId: 'player-eagles-3',
        teamId: 'team-lions',
        message: 'Would love to play senior cricket.',
      }),
    )
    expect(claim.status).toBe('pending')

    const notifications = await call(() => services.notifications.list())
    expect(
      notifications.some(
        (entry) =>
          entry.type === 'claim-requested' && entry.entityId === claim.id,
      ),
    ).toBe(true)

    // A duplicate pending claim for the same pair is rejected.
    await expect(
      call(() =>
        services.claims.create({
          playerId: 'player-eagles-3',
          teamId: 'team-lions',
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)

    const approved = await call(() =>
      services.claims.decide(claim.id, 'approved', 'Welcome aboard'),
    )
    expect(approved.status).toBe('approved')

    const detail = await call(() => services.players.get('player-eagles-3'))
    expect(detail.squads.some((squad) => squad.team.id === 'team-lions')).toBe(
      true,
    )

    // Deciding twice is rejected.
    await expect(
      call(() => services.claims.decide(claim.id, 'declined')),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('rejects a claim for a player already in the squad', async () => {
    await expect(
      call(() =>
        services.claims.create({
          playerId: 'player-falcons-1',
          teamId: 'team-falcons',
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('lists activity newest first with seeded entries', async () => {
    const activity = await call(() => services.activity.list())
    expect(activity.length).toBeGreaterThan(10)
    for (let i = 1; i < activity.length; i += 1) {
      expect(
        activity[i - 1].createdAt.localeCompare(activity[i].createdAt),
      ).toBeGreaterThanOrEqual(0)
    }
    expect(activity.some((entry) => entry.action === 'team.created')).toBe(true)
  })

  it('lists users with their org roles', async () => {
    const users = await call(() => services.users.list())
    expect(users).toHaveLength(12)
    const priya = users.find((user) => user.id === 'user-priya')
    expect(priya?.role).toBe('admin')
  })
})

describe('settings preferences', () => {
  const services = createDemoServices()

  it('defaults to the Asia/Kolkata timezone', async () => {
    const preferences = await call(() => services.settings.getPreferences())
    expect(preferences.timezone).toBe('Asia/Kolkata')
  })

  it('persists a new timezone and rejects unknown zones', async () => {
    const updated = await call(() =>
      services.settings.setPreferences({ timezone: 'UTC' }),
    )
    expect(updated.timezone).toBe('UTC')
    const persisted = JSON.parse(
      window.localStorage.getItem('crickethub.demo.preferences.v1') ?? '{}',
    ) as { timezone: string }
    expect(persisted.timezone).toBe('UTC')

    await expect(
      call(() =>
        services.settings.setPreferences({ timezone: 'Mars/Olympus' }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })
})

describe('dashboard service', () => {
  const services = createDemoServices()

  beforeEach(() => {
    // Pin the clock so range windows, the 48h attention window and the
    // injury-return comparisons are deterministic regardless of the host time.
    vi.setSystemTime(new Date('2026-12-26T12:00:00.000Z'))
  })

  it('returns eight stat cards in a stable order', async () => {
    const cards = await call(() => services.dashboard.getStats('season'))
    expect(cards).toHaveLength(8)
    expect(cards.map((card) => card.key)).toEqual([
      'live',
      'upcoming',
      'played',
      'teams',
      'players',
      'runs',
      'wickets',
      'avg',
    ])
  })

  it('counts live, upcoming and played matches for the season', async () => {
    const cards = await call(() => services.dashboard.getStats('season'))
    const byKey = new Map(cards.map((card) => [card.key, card]))
    expect(byKey.get('live')?.value).toBe('2')
    expect(byKey.get('upcoming')?.value).toBe('2')
    expect(byKey.get('played')?.value).toBe('3')
    expect(byKey.get('teams')?.value).toBe('5')
  })

  it('omits deltas for the season and today ranges', async () => {
    const season = await call(() => services.dashboard.getStats('season'))
    expect(season.every((card) => card.delta === undefined)).toBe(true)

    const today = await call(() => services.dashboard.getStats('today'))
    expect(today.every((card) => card.delta === undefined)).toBe(true)
    const byKey = new Map(today.map((card) => [card.key, card]))
    expect(byKey.get('played')?.value).toBe('0')
    expect(byKey.get('avg')?.value).toBe('—')
  })

  it('adds deltas to the range-based cards for a rolling window', async () => {
    const cards = await call(() => services.dashboard.getStats('last30d'))
    const byKey = new Map(cards.map((card) => [card.key, card]))
    expect(byKey.get('played')?.delta).not.toBeUndefined()
    expect(byKey.get('runs')?.delta).not.toBeUndefined()
    expect(byKey.get('wickets')?.delta).not.toBeUndefined()
    expect(byKey.get('played')?.deltaLabel).toBe('vs previous 30 days')
    expect(byKey.get('live')?.delta).toBeUndefined()
    expect(byKey.get('teams')?.delta).toBeUndefined()
  })

  it('links aggregate cards to completed matches', async () => {
    const cards = await call(() => services.dashboard.getStats('season'))
    const byKey = new Map(cards.map((card) => [card.key, card]))
    expect(byKey.get('runs')?.to).toBe('/app/matches?status=completed')
    expect(byKey.get('wickets')?.to).toBe('/app/matches?status=completed')
    expect(byKey.get('avg')?.to).toBe('/app/matches?status=completed')
    expect(byKey.get('live')?.to).toBe('/app/matches?status=live')
  })

  it('lists the two live matches with chase and scoring state', async () => {
    const rows = await call(() => services.dashboard.getLiveMatches())
    expect(rows).toHaveLength(2)
    expect(rows.map((row) => row.match.id)).toEqual(['match-m1', 'match-m2'])

    const m1 = rows[0]
    expect(m1.venueName).toBeTruthy()
    expect(m1.chase?.target).toBe(169)
    expect(m1.chase?.runsRequired).toBe(27)
    expect(m1.chase?.ballsRemaining).toBe(22)
    expect(m1.scoringState).toBe('offline')

    const m2 = rows[1]
    expect(m2.scoringState).toBe('scoring')
  })

  it('lists upcoming matches sorted by start time', async () => {
    const rows = await call(() => services.dashboard.getUpcomingMatches())
    expect(rows.map((row) => row.match.id)).toEqual([
      'match-u2',
      'match-u1',
      'match-u3',
    ])

    const u2 = rows[0]
    expect(u2.tournamentName).toBeUndefined()
    expect(u2.scorerName).toBeUndefined()
    expect(u2.xiReadyA).toBe(false)
    expect(u2.xiReadyB).toBe(false)
    expect(u2.tossConducted).toBe(false)

    const u1 = rows[1]
    expect(u1.stage).toBe('League')
    expect(u1.tournamentName).toBeTruthy()
    expect(u1.scorerName).toBeTruthy()
    expect(u1.tossConducted).toBe(true)
    expect(u1.tossWinnerName).toBeTruthy()
  })

  it('surfaces every attention kind with accurate counts', async () => {
    const items = await call(() => services.dashboard.getAttention())
    expect(items.map((item) => item.kind)).toEqual([
      'xi-missing',
      'no-scorer',
      'claim-pending',
      'unsynced-balls',
      'injury-due',
      'tournament-no-fixtures',
      'guest-players',
    ])

    const byKind = new Map(items.map((item) => [item.kind, item]))
    expect(byKind.get('xi-missing')?.count).toBe(1)
    expect(byKind.get('no-scorer')?.count).toBe(2)
    expect(byKind.get('unsynced-balls')?.count).toBe(1)
    expect(byKind.get('injury-due')?.count).toBe(2)
    expect(byKind.get('tournament-no-fixtures')?.count).toBe(1)

    const data = store.get()
    const pending = data.squadClaims.filter(
      (c) => c.status === 'pending',
    ).length
    expect(byKind.get('claim-pending')?.count).toBe(pending)
    const guests = data.teamPlayers.filter((tp) => tp.isGuest).length
    expect(byKind.get('guest-players')?.count).toBe(guests)
  })

  it('returns recent results newest first with player of the match', async () => {
    const rows = await call(() => services.dashboard.getRecentResults(5))
    expect(rows).toHaveLength(3)
    expect(rows.map((row) => row.match.id)).toEqual([
      'match-c4',
      'match-c1',
      'match-c3',
    ])

    const c1 = rows.find((row) => row.match.id === 'match-c1')
    expect(c1?.winnerTeamId).toBe('team-eagles')
    expect(c1?.resultDescription).toBe('Eagles CC won by 3 runs (Super Over)')
    expect(c1?.potmName).toBeTruthy()

    const c3 = rows.find((row) => row.match.id === 'match-c3')
    expect(c3?.winnerTeamId).toBe('team-titans')
    expect(c3?.resultDescription).toBe('Titans CC won by 15 runs')
    expect(c3?.potmName).toBeTruthy()
  })

  it('ranks top run and wicket performers', async () => {
    const leaders = await call(() =>
      services.dashboard.getTopPerformers('season'),
    )
    expect(leaders.runs.length).toBeGreaterThan(0)
    expect(leaders.wickets.length).toBeGreaterThan(0)
    expect(leaders.runs[0].rank).toBe(1)
    expect(leaders.runs[0].value).toBeGreaterThanOrEqual(
      leaders.runs[1]?.value ?? 0,
    )
    expect(leaders.runs[0].playerName).toBeTruthy()
    expect(leaders.runs[0].teamName).toBeTruthy()
  })

  it('plots runs per completed match in chronological order', async () => {
    const points = await call(() => services.dashboard.getRunsPerMatch(10))
    expect(points.map((point) => point.matchId)).toEqual([
      'match-c3',
      'match-c1',
      'match-c4',
    ])
    for (const point of points) {
      expect(point.runs).toBeGreaterThan(0)
      expect(point.label).toContain(' v ')
    }
  })
})
