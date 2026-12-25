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
    expect(seed.tournaments).toHaveLength(1)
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
