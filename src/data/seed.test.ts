import { describe, expect, it } from 'vitest'

import { reduce } from '@/engine'
import { zonedWallTimeToIso } from '@/lib/date'
import type { MatchAuditKind } from '@/types/domain'
import { createSeedData } from '@/data/seed'

const seed = createSeedData()

function eventsFor(inningsId: string) {
  return seed.ballEvents.filter((event) => event.inningsId === inningsId)
}

function matchById(id: string) {
  const match = seed.matches.find((candidate) => candidate.id === id)
  if (!match) throw new Error(`Match not found: ${id}`)
  return match
}

describe('seed data integrity', () => {
  it('has the expected entity counts', () => {
    expect(seed.organization).toBeTruthy()
    expect(seed.teams).toHaveLength(5)
    expect(seed.players).toHaveLength(60)
    expect(seed.teamPlayers).toHaveLength(60)
    expect(seed.users).toHaveLength(12)
    expect(seed.orgMembers).toHaveLength(12)
    expect(seed.venues).toHaveLength(2)
    expect(seed.matches).toHaveLength(11)
    expect(seed.tournaments).toHaveLength(2)
  })

  it('references valid teams, venues, users and matches', () => {
    const teamIds = new Set(seed.teams.map((team) => team.id))
    const venueIds = new Set(seed.venues.map((venue) => venue.id))
    const userIds = new Set(seed.users.map((user) => user.id))
    const matchIds = new Set(seed.matches.map((match) => match.id))

    for (const match of seed.matches) {
      expect(teamIds.has(match.teamAId)).toBe(true)
      expect(teamIds.has(match.teamBId)).toBe(true)
      expect(venueIds.has(match.venueId)).toBe(true)
      for (const scorerId of match.scorerUserIds) {
        expect(userIds.has(scorerId)).toBe(true)
      }
      for (const officialId of [
        match.umpire1Id,
        match.umpire2Id,
        match.thirdUmpireId,
        match.matchRefereeId,
      ]) {
        if (officialId) expect(userIds.has(officialId)).toBe(true)
      }
    }
    for (const innings of seed.innings) {
      expect(matchIds.has(innings.matchId)).toBe(true)
    }
    for (const entry of seed.matchAudit) {
      expect(matchIds.has(entry.matchId)).toBe(true)
      expect(entry.summary).toBeTruthy()
      expect(entry.at).toBeTruthy()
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

describe('v4 match schema seed', () => {
  it('derives startsAt from date, startTime and timezone', () => {
    const m1 = matchById('match-m1')
    expect(m1.date).toBe('2026-12-24')
    expect(m1.startTime).toBe('15:00')
    expect(m1.timezone).toBe('Asia/Kolkata')
    expect(m1.startsAt).toBe(
      zonedWallTimeToIso('2026-12-24', '15:00', 'Asia/Kolkata'),
    )
  })

  it('numbers tournament fixtures and keeps the two drafts', () => {
    expect(matchById('match-m1').matchNumber).toBe(1)
    expect(matchById('match-c3').matchNumber).toBe(2)
    expect(matchById('match-u1').matchNumber).toBe(3)
    expect(matchById('match-d1').matchNumber).toBe(4)

    const drafts = seed.matches.filter((match) => match.isDraft)
    expect(drafts.map((match) => match.id).sort()).toEqual([
      'match-d1',
      'match-d2',
    ])
    for (const draft of drafts) {
      expect(draft.status).toBe('scheduled')
      expect(draft.resultText).toBeUndefined()
      expect(seed.innings.some((i) => i.matchId === draft.id)).toBe(false)
    }
  })

  it('gives every match a unique public slug', () => {
    const slugs = seed.matches.map((match) => match.publicSlug)
    expect(new Set(slugs).size).toBe(slugs.length)
    expect(matchById('match-m1').publicSlug).toBe('falcons-vs-titans-24-dec')
  })

  it('lists both squads as an XI of eleven plus one substitute', () => {
    let withSquads = 0
    for (const match of seed.matches) {
      const rows = seed.matchPlayers.filter((row) => row.matchId === match.id)
      if (rows.length === 0) continue
      withSquads += 1
      for (const teamId of [match.teamAId, match.teamBId]) {
        const teamRows = rows.filter((row) => row.teamId === teamId)
        expect(teamRows.filter((row) => row.role === 'xi')).toHaveLength(11)
        expect(
          teamRows.filter((row) => row.role === 'substitute'),
        ).toHaveLength(1)
        const order = teamRows
          .filter((row) => row.role === 'xi')
          .sort((a, b) => (a.battingOrder ?? 0) - (b.battingOrder ?? 0))
          .map((row) => row.battingOrder)
        expect(order).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
      }
    }
    expect(withSquads).toBe(8)
  })
})

describe('super-over, abandonment and toss seeds', () => {
  it('records match-c1 as a Super Over decider', () => {
    const c1 = matchById('match-c1')
    expect(c1.status).toBe('completed')
    expect(c1.resultType).toBe('super-over')
    expect(c1.winnerTeamId).toBe('team-eagles')
    expect(c1.resultText).toContain('Super Over')

    const main = [1, 2].map((order) =>
      reduce(eventsFor(`match-c1-innings-${order}`), { oversLimit: 20 }),
    )
    expect(main[0].runs).toBe(134)
    expect(main[1].runs).toBe(134)

    const superOvers = seed.innings.filter(
      (innings) =>
        innings.matchId === 'match-c1' && innings.kind === 'super-over',
    )
    expect(superOvers).toHaveLength(2)

    const first = reduce(eventsFor('match-c1-innings-3'), { oversLimit: 1 })
    expect(first.runs).toBe(12)
    expect(first.wickets).toBe(1)
    expect(first.isComplete).toBe(true)

    const second = reduce(eventsFor('match-c1-innings-4'), {
      oversLimit: 1,
      targetRuns: 13,
    })
    expect(second.runs).toBe(9)
    expect(second.wickets).toBe(2)
    expect(second.isComplete).toBe(true)
  })

  it('marks match-c2 abandoned with no result', () => {
    const c2 = matchById('match-c2')
    expect(c2.status).toBe('abandoned')
    expect(c2.resultType).toBe('no-result')
    expect(c2.abandonReason).toBeTruthy()
    expect(
      seed.innings.filter((innings) => innings.matchId === 'match-c2'),
    ).toHaveLength(1)
  })

  it('seeds match-u1 at toss-done with a toss event and no innings', () => {
    const u1 = matchById('match-u1')
    expect(u1.status).toBe('toss-done')
    expect(u1.tossWinnerTeamId).toBe('team-falcons')
    expect(u1.tossDecision).toBe('bat')
    const tossEvent = seed.matchEvents.find(
      (event) => event.matchId === 'match-u1' && event.type === 'toss',
    )
    expect(tossEvent).toBeTruthy()
    expect(
      seed.innings.filter((innings) => innings.matchId === 'match-u1'),
    ).toHaveLength(0)
  })
})

describe('match audit seed', () => {
  it('covers every audit kind the demo exercises', () => {
    const kinds = new Set(seed.matchAudit.map((entry) => entry.kind))
    const required: MatchAuditKind[] = [
      'match-created',
      'scorer-assigned',
      'toss-recorded',
      'status-changed',
      'result-published',
      'ball-voided',
      'ball-edited',
    ]
    for (const kind of required) {
      expect(kinds.has(kind)).toBe(true)
    }
    // Every match carries at least its creation entry.
    for (const match of seed.matches) {
      expect(
        seed.matchAudit.some(
          (entry) =>
            entry.matchId === match.id && entry.kind === 'match-created',
        ),
      ).toBe(true)
    }
  })

  it('seeds one voided and one edited delivery on match-m2 only', () => {
    const voided = seed.ballEvents.filter(
      (event) => event.inningsId === 'match-m2-innings-1' && event.isVoided,
    )
    expect(voided).toHaveLength(1)
    expect(voided[0].voidReason).toBeTruthy()
    expect(voided[0].voidedByUserId).toBe('user-kabir')

    const edited = seed.ballEvents.filter(
      (event) => event.inningsId === 'match-m2-innings-2' && event.editedAt,
    )
    expect(edited).toHaveLength(1)
    expect(edited[0].runsOffBat).toBe(1)
    expect(edited[0].totalRuns).toBe(1)
    expect(edited[0].editNote).toBeTruthy()

    // The pinned m1 scoreline stays pristine: no voids or edits there.
    expect(
      seed.ballEvents.some(
        (event) =>
          event.inningsId.startsWith('match-m1') &&
          (event.isVoided || event.editedAt != null),
      ),
    ).toBe(false)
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
    const playerIds = new Set(seed.players.map((p) => p.id))
    const eagles = new Set(
      seed.teamPlayers
        .filter((tp) => tp.teamId === 'team-eagles')
        .map((tp) => tp.playerId),
    )

    // c1 was decided by a Super Over (Eagles); c3 and c4 have clear winners.
    for (const id of ['match-c1', 'match-c3', 'match-c4']) {
      const potm = matchById(id).playerOfMatchId
      expect(potm).toBeTruthy()
      expect(playerIds.has(potm!)).toBe(true)
    }
    expect(eagles.has(matchById('match-c1').playerOfMatchId!)).toBe(true)

    // c2 has no result, so it carries no POTM.
    expect(matchById('match-c2').playerOfMatchId).toBeUndefined()
    // Upcoming, live and draft matches never carry a POTM.
    expect(matchById('match-m1').playerOfMatchId).toBeUndefined()
    expect(matchById('match-u1').playerOfMatchId).toBeUndefined()
    expect(matchById('match-d1').playerOfMatchId).toBeUndefined()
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

  it('labels Winter Cup matches with a stage and marks friendlies', () => {
    expect(matchById('match-m1').stage).toBe('League')
    expect(matchById('match-c3').stage).toBe('League')
    expect(matchById('match-u1').stage).toBe('League')
    expect(matchById('match-d1').stage).toBe('League')
    expect(matchById('match-m2').stage).toBe('Friendly')
    expect(matchById('match-c1').stage).toBe('Friendly')
    expect(matchById('match-c2').stage).toBe('Friendly')
    expect(matchById('match-c4').stage).toBe('Friendly')
    expect(matchById('match-d2').stage).toBe('Friendly')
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
