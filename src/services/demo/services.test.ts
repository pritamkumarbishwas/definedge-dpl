import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { devControls } from '../dev-controls'
import { ServiceError } from '../types'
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

  it('lists all nine matches with live matches first', async () => {
    const matches = await call(() => services.matches.list())
    expect(matches).toHaveLength(9)
    expect(matches[0].match.status).toBe('live')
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

  it('marks a level-scores match as tied', async () => {
    const detail = await call(() => services.matches.get('match-c1'))
    expect(detail.result?.isTie).toBe(true)
    expect(detail.result?.winnerTeamId).toBeNull()
    expect(detail.result?.description).toBe('Match tied')
  })

  it('leaves the result unset while the match is live', async () => {
    const detail = await call(() => services.matches.get('match-m1'))
    expect(detail.result).toBeUndefined()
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
    const state = await call(() =>
      services.scoring.getState('match-m1-innings-2'),
    )
    expect(state.runs).toBe(142)
    expect(state.runsRequired).toBe(27)
    expect(state.ballsRemaining).toBe(22)
    expect(state.isComplete).toBe(false)
  })

  it('records a boundary then undoes it', async () => {
    const before = await call(() =>
      services.scoring.getState('match-m1-innings-2'),
    )
    expect(before.runs).toBe(142)

    const after = await call(() =>
      services.scoring.recordBall({
        inningsId: 'match-m1-innings-2',
        runsOffBat: 4,
      }),
    )
    expect(after.runs).toBe(146)

    const undone = await call(() =>
      services.scoring.undoLastBall('match-m1-innings-2'),
    )
    expect(undone.runs).toBe(142)
  })

  it('refuses to record into a completed innings', async () => {
    await expect(
      call(() =>
        services.scoring.recordBall({
          inningsId: 'match-m1-innings-1',
          runsOffBat: 1,
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('rejects runs off the bat on a wide', async () => {
    await expect(
      call(() =>
        services.scoring.recordBall({
          inningsId: 'match-m1-innings-2',
          runsOffBat: 4,
          extraType: 'wide',
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('rotates the strike when a single is recorded', async () => {
    const before = await call(() => services.matches.get('match-m1'))
    const chase = before.innings[1]
    expect(chase.currentStrikerId).toBeTruthy()
    expect(chase.currentNonStrikerId).toBeTruthy()

    await call(() =>
      services.scoring.recordBall({
        inningsId: 'match-m1-innings-2',
        runsOffBat: 1,
      }),
    )

    const after = await call(() => services.matches.get('match-m1'))
    expect(after.innings[1].currentStrikerId).toBe(chase.currentNonStrikerId)
    expect(after.innings[1].currentNonStrikerId).toBe(chase.currentStrikerId)
  })

  it('sends a new batter in after a wicket', async () => {
    const before = await call(() => services.matches.get('match-m1'))
    const outStriker = before.innings[1].currentStrikerId
    expect(outStriker).toBeTruthy()

    await call(() =>
      services.scoring.recordBall({
        inningsId: 'match-m1-innings-2',
        runsOffBat: 0,
        isWicket: true,
        wicketKind: 'bowled',
      }),
    )

    const after = await call(() => services.matches.get('match-m1'))
    const chase = after.innings[1]
    expect(chase.state.wickets).toBe(5)
    expect(
      chase.state.batting.find((b) => b.playerId === outStriker)?.out,
    ).toBe(true)
    expect(chase.currentStrikerId).not.toBe(outStriker)
  })

  it('sends in the right batter when the non-striker is run out', async () => {
    const before = await call(() => services.matches.get('match-m1'))
    const chase = before.innings[1]
    const striker = chase.currentStrikerId
    const nonStriker = chase.currentNonStrikerId
    expect(striker).toBeTruthy()
    expect(nonStriker).toBeTruthy()

    await call(() =>
      services.scoring.recordBall({
        inningsId: 'match-m1-innings-2',
        runsOffBat: 0,
        isWicket: true,
        wicketKind: 'run-out',
        dismissedPlayerId: nonStriker,
      }),
    )

    const after = await call(() => services.matches.get('match-m1'))
    const updated = after.innings[1]
    expect(
      updated.state.batting.find((b) => b.playerId === nonStriker)?.out,
    ).toBe(true)
    expect(updated.currentStrikerId).toBe(striker)
    expect(updated.currentNonStrikerId).not.toBe(striker)
    expect(updated.currentNonStrikerId).not.toBe(nonStriker)
  })

  it('refuses to score a match that is not live', async () => {
    await expect(
      call(() =>
        services.scoring.recordBall({
          inningsId: 'match-c2-innings-1',
          runsOffBat: 1,
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('rejects a negative runs-off-bat value', async () => {
    await expect(
      call(() =>
        services.scoring.recordBall({
          inningsId: 'match-m1-innings-2',
          runsOffBat: -1,
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('rejects a fractional extra-runs value', async () => {
    await expect(
      call(() =>
        services.scoring.recordBall({
          inningsId: 'match-m1-innings-2',
          runsOffBat: 0,
          extraType: 'bye',
          extraRuns: 1.5,
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('rejects a non-run-out dismissal on a free hit', async () => {
    await call(() =>
      services.scoring.recordBall({
        inningsId: 'match-m1-innings-2',
        runsOffBat: 0,
        extraType: 'no-ball',
      }),
    )

    await expect(
      call(() =>
        services.scoring.recordBall({
          inningsId: 'match-m1-innings-2',
          runsOffBat: 0,
          isWicket: true,
          wicketKind: 'bowled',
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('rotates the bowler at the end of the over', async () => {
    const before = await call(() => services.matches.get('match-m1'))
    const previousBowler = before.innings[1].currentBowlerId
    expect(previousBowler).toBeTruthy()

    // The chase is 2 legal balls into over 17; deliver the remaining 4 dots
    // to end the over, then the first ball of over 18 rotates the bowler.
    for (let i = 0; i < 5; i += 1) {
      await call(() =>
        services.scoring.recordBall({
          inningsId: 'match-m1-innings-2',
          runsOffBat: 0,
        }),
      )
    }

    const after = await call(() => services.matches.get('match-m1'))
    const chase = after.innings[1]
    expect(chase.state.overs).toBe('17.1')
    expect(chase.currentBowlerId).not.toBe(previousBowler)
  })

  it('completes the match when the chase is won and reverts on undo', async () => {
    // The chase needs 27 off 22: four sixes and a three win it with five balls.
    for (const runs of [6, 6, 6, 6, 3]) {
      await call(() =>
        services.scoring.recordBall({
          inningsId: 'match-m1-innings-2',
          runsOffBat: runs,
        }),
      )
    }

    const won = await call(() => services.matches.get('match-m1'))
    expect(won.innings[1].state.isComplete).toBe(true)
    expect(won.match.status).toBe('completed')

    // The status flip must be persisted too, or a fresh page load resurrects
    // the stale "live" badge (regression: save ran before the sync).
    const persisted = JSON.parse(
      window.localStorage.getItem('crickethub.demo.data.v3') ?? '{}',
    ) as { matches: { id: string; status: string }[] }
    expect(persisted.matches.find((m) => m.id === 'match-m1')?.status).toBe(
      'completed',
    )

    await call(() => services.scoring.undoLastBall('match-m1-innings-2'))
    const reverted = await call(() => services.matches.get('match-m1'))
    expect(reverted.innings[1].state.isComplete).toBe(false)
    expect(reverted.match.status).toBe('live')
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

  it('creates a match and validates the two teams differ', async () => {
    const teams = await call(() => services.teams.list())
    const match = await call(() =>
      services.matches.create({
        teamAId: teams[0].id,
        teamBId: teams[1].id,
        venue: 'Test Oval',
        startsAt: '2027-02-01T09:30:00.000Z',
        format: 'T20',
        oversLimit: 20,
      }),
    )
    expect(match.status).toBe('upcoming')

    await expect(
      call(() =>
        services.matches.create({
          teamAId: teams[0].id,
          teamBId: teams[0].id,
          venue: 'Test Oval',
          startsAt: '2027-02-01T09:30:00.000Z',
          format: 'T20',
          oversLimit: 20,
        }),
      ),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('starts an upcoming match, creating innings and a notification', async () => {
    const started = await call(() => services.matches.start('match-u3'))
    expect(started.status).toBe('live')

    const detail = await call(() => services.matches.get('match-u3'))
    expect(detail.innings).toHaveLength(2)

    const notifications = await call(() => services.notifications.list())
    const startedNotice = notifications.find(
      (notification) =>
        notification.type === 'match-started' &&
        notification.entityId === 'match-u3',
    )
    expect(startedNotice).toBeTruthy()

    await expect(
      call(() => services.matches.start('match-u3')),
    ).rejects.toBeInstanceOf(ServiceError)
  })

  it('notifies when a scorer is assigned through update', async () => {
    await call(() =>
      services.matches.update('match-u2', { scorerUserId: 'user-meera' }),
    )
    const notifications = await call(() => services.notifications.list())
    expect(
      notifications.some(
        (notification) =>
          notification.type === 'scorer-assigned' &&
          notification.entityId === 'match-u2',
      ),
    ).toBe(true)
  })

  it('publishes a result notification when the chase is won', async () => {
    for (const runs of [6, 6, 6, 6, 3]) {
      await call(() =>
        services.scoring.recordBall({
          inningsId: 'match-m1-innings-2',
          runsOffBat: runs,
        }),
      )
    }
    const notifications = await call(() => services.notifications.list())
    const published = notifications.find(
      (notification) =>
        notification.type === 'result-published' &&
        notification.entityId === 'match-m1',
    )
    expect(published).toBeTruthy()
    expect(published?.body).toContain('won by')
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

    const u1 = rows[1]
    expect(u1.stage).toBe('League')
    expect(u1.tournamentName).toBeTruthy()
    expect(u1.scorerName).toBeTruthy()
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
    expect(c1?.winnerTeamId).toBeNull()
    expect(c1?.resultDescription).toBe('Match tied')
    expect(c1?.potmName).toBeUndefined()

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
