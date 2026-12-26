import { describe, expect, it } from 'vitest'

import { reduce } from '@/engine'
import { createSeedData } from '@/data/seed'

const seed = createSeedData()

function eventsFor(inningsId: string) {
  return seed.ballEvents.filter((event) => event.inningsId === inningsId)
}

describe('seed data integrity', () => {
  it('has the expected entity counts', () => {
    expect(seed.organization).toBeTruthy()
    expect(seed.teams).toHaveLength(5)
    expect(seed.players).toHaveLength(60)
    expect(seed.teamPlayers).toHaveLength(60)
    expect(seed.users).toHaveLength(12)
    expect(seed.orgMembers).toHaveLength(12)
    expect(seed.matches).toHaveLength(9)
    expect(seed.tournaments).toHaveLength(2)
  })

  it('references valid teams and matches', () => {
    const teamIds = new Set(seed.teams.map((team) => team.id))
    const matchIds = new Set(seed.matches.map((match) => match.id))

    for (const match of seed.matches) {
      expect(teamIds.has(match.teamAId)).toBe(true)
      expect(teamIds.has(match.teamBId)).toBe(true)
    }
    for (const innings of seed.innings) {
      expect(matchIds.has(innings.matchId)).toBe(true)
    }
  })

  it('marks exactly one minor player with a private profile per team', () => {
    const minors = seed.players.filter((player) => player.isMinor)
    expect(minors).toHaveLength(5)
    for (const minor of minors) {
      expect(minor.profilePrivate).toBe(true)
    }
  })
})

describe('M1 scoreline reproduction', () => {
  it('Titans innings: 168/7 in 20 overs', () => {
    const state = reduce(eventsFor('match-m1-innings-1'), { oversLimit: 20 })
    expect(state.runs).toBe(168)
    expect(state.wickets).toBe(7)
    expect(state.balls).toBe(120)
    expect(state.overs).toBe('20.0')
    expect(state.isComplete).toBe(true)
    expect(state.completionReason).toBe('overs')
  })

  it('Falcons chase: 142/4 in 16.2, needing 27 off 22', () => {
    const state = reduce(eventsFor('match-m1-innings-2'), {
      oversLimit: 20,
      targetRuns: 169,
    })
    expect(state.runs).toBe(142)
    expect(state.wickets).toBe(4)
    expect(state.balls).toBe(98)
    expect(state.overs).toBe('16.2')
    expect(state.runsRequired).toBe(27)
    expect(state.ballsRemaining).toBe(22)
    expect(state.isComplete).toBe(false)
  })

  it('batting figures add up to the team total', () => {
    const state = reduce(eventsFor('match-m1-innings-1'), { oversLimit: 20 })
    const offBat = state.batting.reduce((sum, batter) => sum + batter.runs, 0)
    expect(offBat + state.extras.total).toBe(state.runs)
  })
})

describe('Winter Cup standings', () => {
  it('counts every played match as a win, loss, tie or no result', () => {
    for (const points of seed.tournamentPoints) {
      expect(points.won + points.lost + points.tied + points.noResult).toBe(
        points.played,
      )
    }
  })

  it('reflects the completed Titans vs Lions fixture', () => {
    const titans = seed.tournamentPoints.find(
      (points) => points.teamId === 'team-titans',
    )
    const lions = seed.tournamentPoints.find(
      (points) => points.teamId === 'team-lions',
    )
    const falcons = seed.tournamentPoints.find(
      (points) => points.teamId === 'team-falcons',
    )
    expect(titans).toMatchObject({ played: 1, won: 1, lost: 0, points: 2 })
    expect(lions).toMatchObject({ played: 1, won: 0, lost: 1, points: 0 })
    expect(falcons).toMatchObject({ played: 0, points: 0 })
  })
})

describe('notifications, claims and activity seed', () => {
  it('covers all four notification types', () => {
    const types = new Set(seed.notifications.map((n) => n.type))
    expect(types.has('match-started')).toBe(true)
    expect(types.has('result-published')).toBe(true)
    expect(types.has('claim-requested')).toBe(true)
    expect(types.has('scorer-assigned')).toBe(true)
  })

  it('links notifications to real entities', () => {
    const matchIds = new Set(seed.matches.map((m) => m.id))
    const claimIds = new Set(seed.squadClaims.map((c) => c.id))
    for (const notification of seed.notifications) {
      if (notification.entityType === 'match') {
        expect(matchIds.has(notification.entityId!)).toBe(true)
      }
      if (notification.entityType === 'claim') {
        expect(claimIds.has(notification.entityId!)).toBe(true)
      }
    }
  })

  it('leaves recent notifications unread', () => {
    const unread = seed.notifications.filter((n) => !n.readAt)
    expect(unread.length).toBeGreaterThan(0)
    // The pending claim always has an unread bell entry.
    const pending = seed.squadClaims.find((c) => c.status === 'pending')
    expect(pending).toBeTruthy()
    expect(
      seed.notifications.some(
        (n) =>
          n.type === 'claim-requested' &&
          n.entityId === pending!.id &&
          !n.readAt,
      ),
    ).toBe(true)
  })

  it('seeds one pending and one declined squad claim', () => {
    const pending = seed.squadClaims.filter((c) => c.status === 'pending')
    const declined = seed.squadClaims.filter((c) => c.status === 'declined')
    expect(pending).toHaveLength(1)
    expect(declined).toHaveLength(1)
    const playerIds = new Set(seed.players.map((p) => p.id))
    const teamIds = new Set(seed.teams.map((t) => t.id))
    for (const claim of seed.squadClaims) {
      expect(playerIds.has(claim.playerId)).toBe(true)
      expect(teamIds.has(claim.teamId)).toBe(true)
    }
  })

  it('records activity entries with valid actors and entities', () => {
    expect(seed.activityLog.length).toBeGreaterThan(10)
    const userIds = new Set(seed.users.map((u) => u.id))
    for (const entry of seed.activityLog) {
      if (entry.actorUserId) {
        expect(userIds.has(entry.actorUserId)).toBe(true)
      }
      expect(entry.action).toBeTruthy()
      expect(entry.createdAt).toBeTruthy()
    }
  })
})

describe('dashboard seed fields', () => {
  it('assigns a player of the match to decided completed fixtures only', () => {
    const byId = new Map(seed.matches.map((m) => [m.id, m]))
    const playerIds = new Set(seed.players.map((p) => p.id))

    // c3 (Titans by 15) and c4 (Lions by 6 wkt) have a clear winner.
    expect(byId.get('match-c3')?.playerOfMatchId).toBeTruthy()
    expect(byId.get('match-c4')?.playerOfMatchId).toBeTruthy()
    expect(playerIds.has(byId.get('match-c3')!.playerOfMatchId!)).toBe(true)
    expect(playerIds.has(byId.get('match-c4')!.playerOfMatchId!)).toBe(true)

    // c1 is a tie and c2 has no result, so neither carries a POTM.
    expect(byId.get('match-c1')?.playerOfMatchId).toBeUndefined()
    expect(byId.get('match-c2')?.playerOfMatchId).toBeUndefined()
    // Upcoming and live matches never carry a POTM.
    expect(byId.get('match-m1')?.playerOfMatchId).toBeUndefined()
    expect(byId.get('match-u1')?.playerOfMatchId).toBeUndefined()
  })

  it('seeds injury return dates on a few players', () => {
    const injured = seed.players.filter((p) => p.injuryReturnDate)
    expect(injured).toHaveLength(3)
    const ids = new Set(injured.map((p) => p.id))
    expect(ids.has('player-falcons-3')).toBe(true)
    expect(ids.has('player-lions-5')).toBe(true)
    expect(ids.has('player-titans-7')).toBe(true)
  })

  it('marks the last three chase deliveries of match-m1 offline', () => {
    const chase = eventsFor('match-m1-innings-2')
    const offline = chase.filter((e) => e.syncState === 'offline')
    expect(offline).toHaveLength(3)
    // The offline balls are the final deliveries of the innings.
    const lastThree = chase.slice(-3).map((e) => e.id)
    expect(offline.map((e) => e.id)).toEqual(lastThree)
    // No other match carries unsynced balls.
    const othersOffline = seed.ballEvents.filter(
      (e) => e.syncState && e.inningsId !== 'match-m1-innings-2',
    )
    expect(othersOffline).toHaveLength(0)
  })

  it('labels Winter Cup matches with a stage and leaves friendlies bare', () => {
    const byId = new Map(seed.matches.map((m) => [m.id, m]))
    expect(byId.get('match-m1')?.stage).toBe('League')
    expect(byId.get('match-c3')?.stage).toBe('League')
    expect(byId.get('match-u1')?.stage).toBe('League')
    expect(byId.get('match-m2')?.stage).toBeUndefined()
    expect(byId.get('match-c4')?.stage).toBeUndefined()
  })

  it('has a tournament with no fixtures for the attention feed', () => {
    const matchTournamentIds = new Set(
      seed.matches.map((m) => m.tournamentId).filter(Boolean),
    )
    const fixtureless = seed.tournaments.filter(
      (t) => !matchTournamentIds.has(t.id),
    )
    expect(fixtureless.map((t) => t.id)).toContain('tournament-summer-series')
  })
})
