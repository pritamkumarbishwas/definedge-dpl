import { reduce, type InningsState } from '@/engine'
import type {
  BallEvent,
  Id,
  Innings,
  Match,
  MatchStatus,
  OrgMember,
  Player,
  Team,
  User,
} from '@/types/domain'

import { devControls } from '../dev-controls'
import {
  ServiceError,
  type AppSettings,
  type AuthApi,
  type AuthSession,
  type MatchesApi,
  type MatchDetail,
  type MatchResult,
  type MatchSummary,
  type PlayersApi,
  type ScoringApi,
  type SettingsApi,
  type ServiceBundle,
  type TeamDetail,
  type TeamsApi,
  type TournamentsApi,
  type TournamentDetail,
  type TournamentStanding,
} from '../types'
import { computeCurrentBatters, computeNextBallContext } from './progression'
import { readJson, removeKey, simulate, store, writeJson } from './store'

const SESSION_KEY = 'crickethub.demo.session.v1'
const DEMO_PASSWORD = 'demo1234'
const DEFAULT_ADMIN_ID = 'user-priya'

// ---------------------------------------------------------------------------
// Store query helpers
// ---------------------------------------------------------------------------

function requireTeam(teamId: Id): Team {
  const team = store.get().teams.find((t) => t.id === teamId)
  if (!team) throw new ServiceError(`Team not found: ${teamId}`, 'not-found')
  return team
}

function teamName(teamId: Id): string {
  return requireTeam(teamId).name
}

function inningsEvents(inningsId: Id): BallEvent[] {
  return store.get().ballEvents.filter((event) => event.inningsId === inningsId)
}

function playersByTeam(teamId: Id): Player[] {
  const data = store.get()
  const ids = new Set(
    data.teamPlayers
      .filter((tp) => tp.teamId === teamId)
      .map((tp) => tp.playerId),
  )
  return data.players.filter((player) => ids.has(player.id))
}

function startingXI(matchId: Id, teamId: Id): Id[] {
  return store
    .get()
    .matchPlayers.filter(
      (mp) => mp.matchId === matchId && mp.teamId === teamId && mp.isStartingXI,
    )
    .sort((a, b) => (a.battingOrder ?? 99) - (b.battingOrder ?? 99))
    .map((mp) => mp.playerId)
}

function opposingTeamId(match: Match, teamId: Id): Id {
  return match.teamAId === teamId ? match.teamBId : match.teamAId
}

/**
 * Reduce one innings to its live state. For a chase innings the target is
 * derived from the first innings' current total, so the chase metrics stay
 * correct as balls are recorded.
 */
function reduceInnings(inningsId: Id): InningsState {
  const data = store.get()
  const innings = data.innings.find((i) => i.id === inningsId)
  if (!innings)
    throw new ServiceError(`Innings not found: ${inningsId}`, 'not-found')
  const match = data.matches.find((m) => m.id === innings.matchId)
  if (!match) throw new ServiceError('Match not found for innings', 'not-found')

  let targetRuns: number | null = null
  if (innings.battingOrder === 2) {
    const first = data.innings.find(
      (i) => i.matchId === match.id && i.battingOrder === 1,
    )
    if (first) {
      const firstState = reduce(inningsEvents(first.id), {
        oversLimit: match.oversLimit,
      })
      targetRuns = firstState.runs + 1
    }
  }

  return reduce(inningsEvents(inningsId), {
    oversLimit: match.oversLimit,
    targetRuns,
  })
}

/**
 * Keeps match status in step with the innings data: a live match whose every
 * innings is complete becomes 'completed', and an undo that reopens an innings
 * flips it back to 'live'. Matches in other seeded states are left alone.
 */
function syncMatchStatus(matchId: Id): void {
  const data = store.get()
  const match = data.matches.find((m) => m.id === matchId)
  if (!match) return
  const innings = data.innings.filter((i) => i.matchId === matchId)
  if (innings.length === 0) return
  const allComplete = innings.every((i) => reduceInnings(i.id).isComplete)
  if (allComplete && innings.length >= 2 && match.status === 'live') {
    match.status = 'completed'
  } else if (!allComplete && match.status === 'completed') {
    match.status = 'live'
  }
}

function statusRank(status: MatchStatus): number {
  switch (status) {
    case 'live':
      return 0
    case 'upcoming':
      return 1
    case 'completed':
      return 2
    case 'no-result':
      return 3
    case 'abandoned':
      return 4
  }
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

function createAuth(): AuthApi {
  return {
    async signIn(input) {
      return simulate(() => {
        const email = input.email.trim().toLowerCase()
        if (!email) {
          throw new ServiceError('Email is required.', 'validation')
        }
        if (input.password !== DEMO_PASSWORD) {
          throw new ServiceError(
            `Incorrect password. The demo password is "${DEMO_PASSWORD}".`,
            'unauthorized',
          )
        }
        const data = store.get()
        // Sign in as the matching seeded user when the email is known, so all
        // four roles can be exercised; otherwise fall back to the default admin.
        const matched = data.users.find(
          (user) => user.email.toLowerCase() === email,
        )
        const user =
          matched ?? data.users.find((u) => u.id === DEFAULT_ADMIN_ID)
        if (!user) {
          throw new ServiceError('Demo user unavailable.', 'not-found')
        }
        const role =
          data.orgMembers.find((member) => member.userId === user.id)?.role ??
          'viewer'
        const session: AuthSession = { user, role }
        writeJson(SESSION_KEY, session)
        return session
      })
    },
    async createAccount(input) {
      return simulate(() => {
        const fullName = input.fullName.trim()
        const email = input.email.trim().toLowerCase()
        if (!fullName) {
          throw new ServiceError('Full name is required.', 'validation')
        }
        if (!email) {
          throw new ServiceError('Email is required.', 'validation')
        }
        if (input.password.length < 8) {
          throw new ServiceError(
            'Password must be at least 8 characters.',
            'validation',
          )
        }
        const data = store.get()
        if (data.users.some((user) => user.email.toLowerCase() === email)) {
          throw new ServiceError(
            'An account with this email already exists. Try signing in.',
            'validation',
          )
        }
        const now = new Date().toISOString()
        const user: User = {
          id: `user-${Date.now()}`,
          orgId: data.organization.id,
          name: fullName,
          email: input.email.trim(),
          createdAt: now,
        }
        const member: OrgMember = {
          id: `member-${Date.now()}`,
          orgId: data.organization.id,
          userId: user.id,
          role: 'viewer',
          createdAt: now,
        }
        data.users.push(user)
        data.orgMembers.push(member)
        const session: AuthSession = { user, role: member.role }
        writeJson(SESSION_KEY, session)
        store.save()
        return session
      })
    },
    async requestOtp(identifier) {
      return simulate(() => {
        if (!identifier.trim()) {
          throw new ServiceError('Enter your email or phone.', 'validation')
        }
        // Demo: a one-time code is never actually sent.
      })
    },
    async requestPasswordReset(identifier) {
      return simulate(() => {
        if (!identifier.trim()) {
          throw new ServiceError('Enter your email or phone.', 'validation')
        }
        // Demo: a reset link is never actually emailed.
      })
    },
    async resetPassword(input) {
      return simulate(() => {
        if (!input.identifier.trim()) {
          throw new ServiceError('Enter your email or phone.', 'validation')
        }
        if (input.password.length < 10) {
          throw new ServiceError(
            'Password must be at least 10 characters.',
            'validation',
          )
        }
        // Demo: the new password is not persisted.
      })
    },
    async signOut() {
      return simulate(() => {
        removeKey(SESSION_KEY)
      })
    },
    async getSession() {
      return simulate(() => readJson<AuthSession | null>(SESSION_KEY, null))
    },
  }
}

// ---------------------------------------------------------------------------
// Matches
// ---------------------------------------------------------------------------

const ALL_OUT_WICKETS = 10

function computeMatchResult(
  match: Match,
  entries: { innings: Innings; state: InningsState }[],
  nameOf: (teamId: Id) => string,
): MatchResult | undefined {
  if (match.status !== 'completed' || entries.length < 2) return undefined
  const ordered = [...entries].sort(
    (a, b) => a.innings.battingOrder - b.innings.battingOrder,
  )
  const [first, second] = ordered
  if (!first || !second) return undefined
  if (!first.state.isComplete || !second.state.isComplete) return undefined

  if (second.state.runs > first.state.runs) {
    const wicketsInHand = Math.max(0, ALL_OUT_WICKETS - second.state.wickets)
    const unit = wicketsInHand === 1 ? 'wicket' : 'wickets'
    return {
      winnerTeamId: second.innings.teamId,
      isTie: false,
      description: `${nameOf(second.innings.teamId)} won by ${wicketsInHand} ${unit}`,
    }
  }
  if (first.state.runs > second.state.runs) {
    const margin = first.state.runs - second.state.runs
    const unit = margin === 1 ? 'run' : 'runs'
    return {
      winnerTeamId: first.innings.teamId,
      isTie: false,
      description: `${nameOf(first.innings.teamId)} won by ${margin} ${unit}`,
    }
  }
  return { winnerTeamId: null, isTie: true, description: 'Match tied' }
}

function toSummary(match: Match): MatchSummary {
  const summary: MatchSummary = {
    match,
    teamA: requireTeam(match.teamAId),
    teamB: requireTeam(match.teamBId),
  }
  if (match.status === 'live' || match.status === 'completed') {
    const entries = store
      .get()
      .innings.filter((innings) => innings.matchId === match.id)
      .sort((a, b) => a.battingOrder - b.battingOrder)
      .map((innings) => ({ innings, state: reduceInnings(innings.id) }))
    summary.scores = entries.map(({ innings, state }) => ({
      inningsId: innings.id,
      teamId: innings.teamId,
      runs: state.runs,
      wickets: state.wickets,
      overs: state.overs,
      isComplete: state.isComplete,
    }))
    summary.result = computeMatchResult(match, entries, teamName)
  }
  return summary
}

function toDetail(match: Match): MatchDetail {
  const data = store.get()
  const xis = data.matchPlayers
    .filter((mp) => mp.matchId === match.id)
    .sort((a, b) => {
      const teamOrder =
        (a.teamId === match.teamAId ? 0 : 1) -
        (b.teamId === match.teamAId ? 0 : 1)
      if (teamOrder !== 0) return teamOrder
      return (a.battingOrder ?? 99) - (b.battingOrder ?? 99)
    })

  const playerIds = new Set(xis.map((mp) => mp.playerId))

  const innings = data.innings
    .filter((innings) => innings.matchId === match.id)
    .sort((a, b) => a.battingOrder - b.battingOrder)
    .map((innings) => {
      const activeEvents = inningsEvents(innings.id).filter(
        (event) => !event.isVoided,
      )
      const current = computeCurrentBatters(
        activeEvents,
        startingXI(match.id, innings.teamId),
      )
      return {
        innings,
        team: requireTeam(innings.teamId),
        state: reduceInnings(innings.id),
        currentStrikerId: current?.strikerId,
        currentNonStrikerId: current?.nonStrikerId,
        currentBowlerId: activeEvents[activeEvents.length - 1]?.bowlerId,
      }
    })

  return {
    match,
    teamA: requireTeam(match.teamAId),
    teamB: requireTeam(match.teamBId),
    tournament: match.tournamentId
      ? data.tournaments.find((t) => t.id === match.tournamentId)
      : undefined,
    xis,
    innings,
    result: computeMatchResult(match, innings, teamName),
    events: data.matchEvents
      .filter((event) => event.matchId === match.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    players: data.players.filter((player) => playerIds.has(player.id)),
  }
}

function createMatches(): MatchesApi {
  return {
    async list() {
      return simulate(() =>
        store
          .get()
          .matches.slice()
          .sort(
            (a, b) =>
              statusRank(a.status) - statusRank(b.status) ||
              a.startsAt.localeCompare(b.startsAt),
          )
          .map(toSummary),
      )
    },
    async get(matchId) {
      return simulate(() => {
        const match = store.get().matches.find((m) => m.id === matchId)
        if (!match)
          throw new ServiceError(`Match not found: ${matchId}`, 'not-found')
        return toDetail(match)
      })
    },
  }
}

// ---------------------------------------------------------------------------
// Teams & players
// ---------------------------------------------------------------------------

function createTeams(): TeamsApi {
  return {
    async list() {
      return simulate(() => store.get().teams.slice())
    },
    async get(teamId) {
      return simulate(() => {
        const team = requireTeam(teamId)
        const detail: TeamDetail = { ...team, players: playersByTeam(teamId) }
        return detail
      })
    },
  }
}

function createPlayers(): PlayersApi {
  return {
    async list() {
      return simulate(() => store.get().players.slice())
    },
    async get(playerId) {
      return simulate(() => {
        const data = store.get()
        const player = data.players.find((p) => p.id === playerId)
        if (!player) {
          throw new ServiceError(`Player not found: ${playerId}`, 'not-found')
        }
        const squads = data.teamPlayers
          .filter((tp) => tp.playerId === playerId)
          .map((tp) => ({
            team: requireTeam(tp.teamId),
            isCaptain: tp.isCaptain,
            isKeeper: tp.isKeeper,
            squadNumber: tp.squadNumber,
          }))
          .sort((a, b) => a.team.name.localeCompare(b.team.name))
        return { ...player, squads }
      })
    },
    async listByTeam(teamId) {
      return simulate(() => playersByTeam(teamId))
    },
  }
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

let recordedEventCounter = 0

function nextEventId(): string {
  recordedEventCounter += 1
  return `ball-recorded-${Date.now()}-${recordedEventCounter}`
}

function createScoring(): ScoringApi {
  return {
    async getState(inningsId) {
      return simulate(() => reduceInnings(inningsId))
    },
    async recordBall(input) {
      return simulate(() => {
        const data = store.get()
        const innings = data.innings.find((i) => i.id === input.inningsId)
        if (!innings) {
          throw new ServiceError(
            `Innings not found: ${input.inningsId}`,
            'not-found',
          )
        }
        const match = data.matches.find((m) => m.id === innings.matchId)
        if (!match)
          throw new ServiceError('Match not found for innings', 'not-found')

        if (match.status !== 'live') {
          throw new ServiceError(
            `Only live matches can be scored — this match is ${match.status}.`,
            'validation',
          )
        }

        if (input.extraType === 'wide' && input.runsOffBat !== 0) {
          throw new ServiceError(
            'A wide cannot score off the bat — runs on a wide are extras.',
            'validation',
          )
        }

        if (!Number.isInteger(input.runsOffBat) || input.runsOffBat < 0) {
          throw new ServiceError(
            'Runs off the bat must be a non-negative whole number.',
            'validation',
          )
        }

        if (
          input.extraRuns != null &&
          (!Number.isInteger(input.extraRuns) || input.extraRuns < 0)
        ) {
          throw new ServiceError(
            'Extra runs must be a non-negative whole number.',
            'validation',
          )
        }

        const state = reduceInnings(input.inningsId)
        if (state.isComplete) {
          throw new ServiceError(
            'This innings is already complete.',
            'validation',
          )
        }

        const activeEvents = inningsEvents(input.inningsId).filter(
          (event) => !event.isVoided,
        )
        const battingIds = startingXI(match.id, innings.teamId)
        const bowlingIds = startingXI(
          match.id,
          opposingTeamId(match, innings.teamId),
        )
        const maxBallsPerBowler = match.oversLimit
          ? Math.ceil(match.oversLimit / 5) * 6
          : Number.POSITIVE_INFINITY

        const context = computeNextBallContext({
          activeEvents,
          battingIds,
          bowlingIds,
          maxBallsPerBowler,
          extraType: input.extraType,
        })
        if (!context) {
          throw new ServiceError(
            'No playing XI declared for this match — set the line-ups first.',
            'validation',
          )
        }

        if (
          context.isFreeHit &&
          input.isWicket &&
          (input.wicketKind ?? 'bowled') !== 'run-out'
        ) {
          throw new ServiceError(
            'On a free hit the batter can only be run out.',
            'validation',
          )
        }

        const extraRuns = input.extraRuns ?? (input.extraType ? 1 : 0)
        const event: BallEvent = {
          id: nextEventId(),
          inningsId: input.inningsId,
          over: context.over,
          ballInOver: context.ballInOver,
          strikerId: context.strikerId,
          nonStrikerId: context.nonStrikerId,
          bowlerId: context.bowlerId,
          runsOffBat: input.runsOffBat,
          extraType: input.extraType,
          extraRuns,
          totalRuns: input.runsOffBat + extraRuns,
          isWicket: input.isWicket ?? false,
          wicketKind: input.wicketKind,
          dismissedPlayerId: input.isWicket
            ? (input.dismissedPlayerId ?? context.strikerId)
            : undefined,
          isFreeHit: context.isFreeHit,
          isVoided: false,
          recordedAt: new Date().toISOString(),
          recordedByUserId: input.recordedByUserId,
          commentary: input.commentary,
        }

        data.ballEvents.push(event)
        syncMatchStatus(match.id)
        store.save()
        return reduceInnings(input.inningsId)
      })
    },
    async undoLastBall(inningsId) {
      return simulate(() => {
        const data = store.get()
        const active = data.ballEvents.filter(
          (event) => event.inningsId === inningsId && !event.isVoided,
        )
        if (active.length === 0) {
          throw new ServiceError('Nothing to undo.', 'validation')
        }
        active[active.length - 1].isVoided = true
        const innings = data.innings.find((i) => i.id === inningsId)
        if (innings) syncMatchStatus(innings.matchId)
        store.save()
        return reduceInnings(inningsId)
      })
    },
  }
}

// ---------------------------------------------------------------------------
// Tournaments
// ---------------------------------------------------------------------------

function createTournaments(): TournamentsApi {
  return {
    async list() {
      return simulate(() => store.get().tournaments.slice())
    },
    async get(tournamentId) {
      return simulate(() => {
        const data = store.get()
        const tournament = data.tournaments.find((t) => t.id === tournamentId)
        if (!tournament) {
          throw new ServiceError(
            `Tournament not found: ${tournamentId}`,
            'not-found',
          )
        }
        const standings: TournamentStanding[] = data.tournamentPoints
          .filter((points) => points.tournamentId === tournamentId)
          .sort((a, b) => b.points - a.points || b.netRunRate - a.netRunRate)
          .map((points) => ({ team: requireTeam(points.teamId), points }))
        const detail: TournamentDetail = { tournament, standings }
        return detail
      })
    },
  }
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

function currentSettings(): AppSettings {
  return { devControls: devControls.get() }
}

function createSettings(): SettingsApi {
  return {
    async get() {
      return simulate(() => currentSettings())
    },
    async setDevControls(patch) {
      return simulate(() => {
        devControls.set(patch)
        return currentSettings()
      })
    },
    async resetDemoData() {
      return simulate(() => {
        store.reset()
        removeKey(SESSION_KEY)
        devControls.reset()
      })
    },
  }
}

// ---------------------------------------------------------------------------
// Bundle
// ---------------------------------------------------------------------------

export function createDemoServices(): ServiceBundle {
  return {
    auth: createAuth(),
    matches: createMatches(),
    teams: createTeams(),
    players: createPlayers(),
    scoring: createScoring(),
    tournaments: createTournaments(),
    settings: createSettings(),
  }
}
