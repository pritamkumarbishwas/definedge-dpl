import { ballToken, reduce, type InningsState } from '@/engine'
import {
  DEFAULT_TIMEZONE,
  isValidTimeZone,
  zonedWallTimeToIso,
} from '@/lib/date'
import type {
  ActivityLogEntry,
  BallEvent,
  Id,
  Innings,
  Match,
  MatchAuditEntry,
  MatchAuditKind,
  MatchEvent,
  MatchStatus,
  Notification,
  OrgMember,
  Player,
  PlayerRole,
  SquadClaim,
  Team,
  User,
  Venue,
  WicketKind,
} from '@/types/domain'

import { devControls } from '../dev-controls'
import {
  ServiceError,
  type ActivityApi,
  type AppSettings,
  type AuthApi,
  type AuthSession,
  type BallEditInput,
  type BowlerOption,
  type ClaimsApi,
  type AttentionItem,
  type DashboardApi,
  type DashboardRange,
  type EditBallInput,
  type InterruptionInput,
  type LiveMatchRow,
  type MatchDetail,
  type MatchDraftInput,
  type MatchesApi,
  type MatchFilters,
  type MatchListItem,
  type InningsScore,
  type MatchResult,
  type NotificationsApi,
  type OrgUser,
  type OverAggregateView,
  type OverSummary,
  type PerformerLeader,
  type PlayerInput,
  type PlayersApi,
  type PublishResultInput,
  type RecentResultRow,
  type RecordBallInput,
  type RetireBatterInput,
  type RetireReturnInput,
  type RunsPerMatchPoint,
  type ScoringApi,
  type ScoringContext,
  type ScoringState,
  type SetTossInput,
  type SettingsApi,
  type ServiceBundle,
  type StatCard,
  type TeamDetail,
  type TeamInput,
  type TeamsApi,
  type TournamentInput,
  type TournamentsApi,
  type TournamentDetail,
  type TournamentStanding,
  type TopPerformers,
  type UpcomingMatchRow,
  type UserPreferences,
  type UsersApi,
  type VenueInput,
  type VenuesApi,
  type VoidBallInput,
  type XvInput,
} from '../types'
import {
  bowlerFigures,
  computeCurrentBatters,
  computeNextBallContext,
  validateBowlerSelection,
} from './progression'
import { readJson, removeKey, simulate, store, writeJson } from './store'

const SESSION_KEY = 'crickethub.demo.session.v1'
const PREFERENCES_KEY = 'crickethub.demo.preferences.v1'
const DEMO_PASSWORD = 'demo1234'
const DEFAULT_ADMIN_ID = 'user-priya'

const MATCH_FORMATS = ['T10', 'T20', 'ODI', 'TEST', 'CUSTOM'] as const
const PLAYER_ROLES: PlayerRole[] = [
  'batter',
  'bowler',
  'all-rounder',
  'wicket-keeper',
]
const MONTH_NAMES = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
] as const

// ---------------------------------------------------------------------------
// Shared mutation helpers
// ---------------------------------------------------------------------------

let liveIdCounter = 0

function nextId(prefix: string): string {
  liveIdCounter += 1
  return `${prefix}-${Date.now()}-${liveIdCounter}`
}

/** The signed-in user's id, used as the activity-log actor. */
function currentActorId(): Id | undefined {
  const session = readJson<AuthSession | null>(SESSION_KEY, null)
  return session?.user.id
}

function orgId(): Id {
  return store.get().organization.id
}

function requireText(value: string | undefined, label: string): string {
  const trimmed = value?.trim()
  if (!trimmed) {
    throw new ServiceError(`${label} is required.`, 'validation')
  }
  return trimmed
}

function pushNotification(
  input: Omit<Notification, 'id' | 'orgId'>,
): Notification {
  const notification: Notification = {
    id: nextId('notif'),
    orgId: orgId(),
    ...input,
  }
  store.get().notifications.push(notification)
  return notification
}

function logActivity(input: Omit<ActivityLogEntry, 'id' | 'orgId'>): void {
  const entry: ActivityLogEntry = {
    id: nextId('act'),
    orgId: orgId(),
    ...input,
  }
  store.get().activityLog.push(entry)
}

function nowIso(): string {
  return new Date().toISOString()
}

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

/**
 * Groups the active (non-voided) deliveries of an innings into per-over run
 * and wicket totals with running cumulative counts, for the match charts.
 */
function computeOverSummary(events: BallEvent[]): OverSummary[] {
  const byOver = new Map<number, { runs: number; wickets: number }>()
  for (const event of events) {
    if (event.isVoided) continue
    const entry = byOver.get(event.over) ?? { runs: 0, wickets: 0 }
    entry.runs += event.totalRuns
    if (event.isWicket) entry.wickets += 1
    byOver.set(event.over, entry)
  }
  let cumulativeRuns = 0
  let cumulativeWickets = 0
  return [...byOver.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([over, entry]) => {
      cumulativeRuns += entry.runs
      cumulativeWickets += entry.wickets
      return {
        over,
        runs: entry.runs,
        wickets: entry.wickets,
        cumulativeRuns,
        cumulativeWickets,
      }
    })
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
      (mp) =>
        mp.matchId === matchId && mp.teamId === teamId && mp.role === 'xi',
    )
    .sort((a, b) => (a.battingOrder ?? 99) - (b.battingOrder ?? 99))
    .map((mp) => mp.playerId)
}

function opposingTeamId(match: Match, teamId: Id): Id {
  return match.teamAId === teamId ? match.teamBId : match.teamAId
}

/** Innings-scoped crease actions (swap, retire, retire-return) for an innings. */
function inningsActions(inningsId: Id): MatchEvent[] {
  return store
    .get()
    .matchEvents.filter(
      (event) =>
        event.inningsId === inningsId &&
        (event.type === 'swap-strike' ||
          event.type === 'retire' ||
          event.type === 'retire-return'),
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

/** Max balls one bowler may deliver in the match, from the quota in overs. */
function maxBallsPerBowler(match: Match): number {
  if (match.maxOversPerBowler != null) {
    return match.maxOversPerBowler * match.ballsPerOver
  }
  if (match.oversPerInnings == null) return Number.POSITIVE_INFINITY
  return Math.ceil(match.oversPerInnings / 5) * match.ballsPerOver
}

/**
 * Reduce one innings to its live state under the match rules. The chase target
 * honours a DLS-style revised target when recorded, otherwise it is the first
 * innings' current total plus one. Super-over innings chase one over with the
 * preceding super-over total plus one.
 */
function reduceInnings(inningsId: Id): InningsState {
  const data = store.get()
  const innings = data.innings.find((i) => i.id === inningsId)
  if (!innings)
    throw new ServiceError(`Innings not found: ${inningsId}`, 'not-found')
  const match = data.matches.find((m) => m.id === innings.matchId)
  if (!match) throw new ServiceError('Match not found for innings', 'not-found')

  const rules = {
    ballsPerOver: match.ballsPerOver,
    wideBallReBowl: match.wideBallReBowl,
    actions: inningsActions(inningsId),
  }

  let oversLimit: number | null = match.oversPerInnings
  let targetRuns: number | null = null

  if (innings.kind === 'super-over') {
    oversLimit = 1
    const prior = data.innings
      .filter(
        (i) =>
          i.matchId === match.id &&
          i.kind === 'super-over' &&
          i.battingOrder < innings.battingOrder,
      )
      .sort((a, b) => b.battingOrder - a.battingOrder)[0]
    if (prior)
      targetRuns =
        reduce(inningsEvents(prior.id), { ...rules, oversLimit: 1 }).runs + 1
  } else if (innings.battingOrder === 2 && match.inningsPerSide === 2) {
    const first = data.innings.find(
      (i) =>
        i.matchId === match.id && i.kind === 'innings' && i.battingOrder === 1,
    )
    if (first) {
      const firstState = reduce(inningsEvents(first.id), { ...rules })
      targetRuns = innings.revisedTargetRuns ?? firstState.runs + 1
    }
  }

  return reduce(inningsEvents(inningsId), {
    oversLimit,
    targetRuns,
    ...rules,
  })
}

/** The innings currently being scored: the first incomplete one, if any. */
function activeInningsId(matchId: Id): {
  inningsId: Id | null
  complete: boolean
} {
  const data = store.get()
  const entries = data.innings
    .filter((i) => i.matchId === matchId)
    .sort((a, b) => a.battingOrder - b.battingOrder)
  if (entries.length === 0) return { inningsId: null, complete: true }
  for (const innings of entries) {
    if (!reduceInnings(innings.id).isComplete) {
      return { inningsId: innings.id, complete: false }
    }
  }
  return { inningsId: entries[entries.length - 1].id, complete: true }
}

function addMatchEvent(
  matchId: Id,
  type: MatchEvent['type'],
  message: string,
  options: {
    inningsId?: Id
    payload?: MatchEvent['payload']
    at?: string
    byUserId?: Id
  } = {},
): MatchEvent {
  const event: MatchEvent = {
    id: nextId('me'),
    matchId,
    type,
    message,
    ...(options.inningsId ? { inningsId: options.inningsId } : {}),
    ...(options.payload ? { payload: options.payload } : {}),
    createdAt: options.at ?? nowIso(),
    ...(options.byUserId !== undefined
      ? { createdByUserId: options.byUserId }
      : { createdByUserId: currentActorId() }),
  }
  store.get().matchEvents.push(event)
  return event
}

let matchAuditCounter = 0

function addMatchAudit(
  matchId: Id,
  kind: MatchAuditKind,
  summary: string,
  options: { detail?: string; at?: string; byUserId?: Id } = {},
): MatchAuditEntry {
  matchAuditCounter += 1
  const entry: MatchAuditEntry = {
    id: `audit-${matchId}-${Date.now()}-${matchAuditCounter}`,
    orgId: orgId(),
    matchId,
    kind,
    summary,
    ...(options.detail ? { detail: options.detail } : {}),
    at: options.at ?? nowIso(),
    ...(options.byUserId !== undefined
      ? { byUserId: options.byUserId }
      : { byUserId: currentActorId() }),
  }
  store.get().matchAudit.push(entry)
  return entry
}

/**
 * Keeps match status and derived result fields in step with the innings data:
 *
 * - first innings complete → "innings break";
 * - final innings complete → "completed" with the result block derived
 *   (no notification is sent; publishing is an explicit action);
 * - a tied chase with super overs enabled stays live until the super over is
 *   started and completed;
 * - an undo that reopens an innings flips the match back to live.
 */
function syncMatchStatus(matchId: Id): void {
  const data = store.get()
  const match = data.matches.find((m) => m.id === matchId)
  if (!match) return
  const main = data.innings
    .filter((i) => i.matchId === matchId && i.kind === 'innings')
    .sort((a, b) => a.battingOrder - b.battingOrder)
    .map((innings) => ({ innings, state: reduceInnings(innings.id) }))
  if (main.length === 0) return

  const allComplete = main.every((entry) => entry.state.isComplete)

  if (!allComplete) {
    const firstDone = main[0]?.state.isComplete === true
    const secondPending = main.length >= 2 && !main[1].state.isComplete
    if (firstDone && secondPending) {
      if (match.status === 'live') match.status = 'innings-break'
    } else if (
      match.status === 'innings-break' ||
      match.status === 'completed'
    ) {
      match.status = 'live'
    }
    return
  }

  // Every main innings is complete.
  const first = main[0]
  const second = main[main.length - 1]
  if (!first || !second) return
  const isTie = first.state.runs === second.state.runs

  const superOvers = data.innings
    .filter((i) => i.matchId === matchId && i.kind === 'super-over')
    .sort((a, b) => a.battingOrder - b.battingOrder)
    .map((innings) => ({ innings, state: reduceInnings(innings.id) }))

  if (superOvers.length > 0) {
    if (superOvers.every((entry) => entry.state.isComplete)) {
      completeMatch(match, first, second, superOvers)
    } else if (match.status !== 'live') {
      match.status = 'live'
    }
    return
  }

  if (isTie && match.superOverEnabled && match.status === 'live') {
    // Wait for the super over to be started; flag the situation once.
    const flagged = data.matchEvents.some(
      (event) =>
        event.matchId === matchId &&
        event.type === 'note' &&
        event.message.includes('Super Over'),
    )
    if (!flagged) {
      addMatchEvent(
        matchId,
        'note',
        'Match tied — a Super Over will decide it.',
      )
    }
    return
  }

  completeMatch(match, first, second, [])
}

function wicketsInHand(match: Match, wickets: number): number {
  return Math.max(0, ALL_OUT_WICKETS - wickets)
}

/**
 * Write the derived result block onto a completed match and record the audit
 * entry. Super-over results take precedence when super-over innings exist.
 */
function completeMatch(
  match: Match,
  first: { innings: Innings; state: InningsState },
  second: { innings: Innings; state: InningsState },
  superOvers: { innings: Innings; state: InningsState }[],
): void {
  if (match.status === 'completed') {
    // Already completed — keep any manual result overrides intact.
    return
  }
  match.status = 'completed'

  if (superOvers.length >= 2) {
    const [ra, rb] = superOvers
    if (ra && rb && ra.state.runs !== rb.state.runs) {
      const winnerState = ra.state.runs > rb.state.runs ? ra : rb
      const loserState = ra.state.runs > rb.state.runs ? rb : ra
      const margin = winnerState.state.runs - loserState.state.runs
      match.resultType = 'super-over'
      match.winnerTeamId = winnerState.innings.teamId
      match.resultMargin = margin
      match.resultText = `${teamName(winnerState.innings.teamId)} won by ${margin} ${margin === 1 ? 'run' : 'runs'} (Super Over)`
    } else {
      match.resultType = 'tie'
      match.winnerTeamId = undefined
      match.resultText = 'Match tied — the Super Over was level too.'
    }
  } else if (second.state.runs > first.state.runs) {
    const margin = wicketsInHand(match, second.state.wickets)
    match.resultType = 'won-wickets'
    match.winnerTeamId = second.innings.teamId
    match.resultMargin = margin
    match.resultText = `${teamName(second.innings.teamId)} won by ${margin} ${margin === 1 ? 'wicket' : 'wickets'}`
  } else if (first.state.runs > second.state.runs) {
    const margin = first.state.runs - second.state.runs
    match.resultType = 'won-runs'
    match.winnerTeamId = first.innings.teamId
    match.resultMargin = margin
    match.resultText = `${teamName(first.innings.teamId)} won by ${margin} ${margin === 1 ? 'run' : 'runs'}`
  } else {
    match.resultType = 'tie'
    match.winnerTeamId = undefined
    match.resultText = 'Match tied'
  }

  match.updatedAt = nowIso()
  addMatchAudit(
    match.id,
    'status-changed',
    `Match completed — ${match.resultText}`,
  )
}

const ALL_OUT_WICKETS = 10

function statusRank(status: MatchStatus): number {
  switch (status) {
    case 'live':
    case 'innings-break':
      return 0
    case 'toss-done':
      return 1
    case 'scheduled':
      return 2
    case 'completed':
      return 3
    case 'abandoned':
      return 4
    case 'cancelled':
      return 5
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

function computeMatchResult(
  match: Match,
  entries: { innings: Innings; state: InningsState }[],
  nameOf: (teamId: Id) => string,
): MatchResult | undefined {
  // A recorded result block always wins over derivation.
  if (match.resultText) {
    return {
      winnerTeamId: match.winnerTeamId ?? null,
      isTie: match.resultType === 'tie' || match.resultType === 'no-result',
      description: match.resultText,
    }
  }
  if (match.status === 'abandoned') {
    return {
      winnerTeamId: null,
      isTie: true,
      description: match.abandonReason
        ? `Abandoned — ${match.abandonReason}`
        : 'Abandoned',
    }
  }
  if (match.status !== 'completed' || entries.length < 2) return undefined
  const ordered = [...entries].sort(
    (a, b) => a.innings.battingOrder - b.innings.battingOrder,
  )
  const [first, second] = ordered
  if (!first || !second) return undefined
  if (!first.state.isComplete || !second.state.isComplete) return undefined

  if (second.state.runs > first.state.runs) {
    const margin = wicketsInHand(match, second.state.wickets)
    return {
      winnerTeamId: second.innings.teamId,
      isTie: false,
      description: `${nameOf(second.innings.teamId)} won by ${margin} ${margin === 1 ? 'wicket' : 'wickets'}`,
    }
  }
  if (first.state.runs > second.state.runs) {
    const margin = first.state.runs - second.state.runs
    return {
      winnerTeamId: first.innings.teamId,
      isTie: false,
      description: `${nameOf(first.innings.teamId)} won by ${margin} ${margin === 1 ? 'run' : 'runs'}`,
    }
  }
  return { winnerTeamId: null, isTie: true, description: 'Match tied' }
}

function matchScores(match: Match): InningsScore[] | undefined {
  if (
    match.status !== 'live' &&
    match.status !== 'innings-break' &&
    match.status !== 'completed'
  ) {
    return undefined
  }
  const entries = store
    .get()
    .innings.filter((innings) => innings.matchId === match.id)
    .sort((a, b) => a.battingOrder - b.battingOrder)
  if (entries.length === 0) return undefined
  return entries.map((innings) => {
    const state = reduceInnings(innings.id)
    return {
      inningsId: innings.id,
      teamId: innings.teamId,
      runs: state.runs,
      wickets: state.wickets,
      overs: state.overs,
      isComplete: state.isComplete,
    }
  })
}

function unsyncedBallCount(matchId: Id): number {
  const data = store.get()
  const inningsIds = new Set(
    data.innings.filter((i) => i.matchId === matchId).map((i) => i.id),
  )
  return data.ballEvents.filter(
    (event) =>
      inningsIds.has(event.inningsId) &&
      (event.syncState === 'offline' || event.syncState === 'pending'),
  ).length
}

function toListItem(match: Match): MatchListItem {
  const data = store.get()
  const entries = data.innings
    .filter(
      (innings) => innings.matchId === match.id && innings.kind === 'innings',
    )
    .sort((a, b) => a.battingOrder - b.battingOrder)
    .map((innings) => ({ innings, state: reduceInnings(innings.id) }))

  return {
    match,
    teamA: requireTeam(match.teamAId),
    teamB: requireTeam(match.teamBId),
    venue: data.venues.find((venue) => venue.id === match.venueId),
    tournamentName: match.tournamentId
      ? data.tournaments.find((t) => t.id === match.tournamentId)?.name
      : undefined,
    scores: matchScores(match),
    result: computeMatchResult(match, entries, teamName),
    unsyncedBalls: unsyncedBallCount(match.id),
    scoringState: scoringStateFor(data, match),
  }
}

function toDetail(match: Match): MatchDetail {
  const data = store.get()
  const squad = data.matchPlayers
    .filter((mp) => mp.matchId === match.id)
    .sort((a, b) => {
      const teamOrder =
        (a.teamId === match.teamAId ? 0 : 1) -
        (b.teamId === match.teamAId ? 0 : 1)
      if (teamOrder !== 0) return teamOrder
      const roleOrder = (a.role === 'xi' ? 0 : 1) - (b.role === 'xi' ? 0 : 1)
      if (roleOrder !== 0) return roleOrder
      return (a.battingOrder ?? 99) - (b.battingOrder ?? 99)
    })

  const playerIds = new Set(squad.map((mp) => mp.playerId))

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
        {
          ballsPerOver: match.ballsPerOver,
          wideBallReBowl: match.wideBallReBowl,
          actions: inningsActions(innings.id),
        },
      )
      return {
        innings,
        team: requireTeam(innings.teamId),
        state: reduceInnings(innings.id),
        overSummary: computeOverSummary(activeEvents),
        currentStrikerId: current?.strikerId,
        currentNonStrikerId: current?.nonStrikerId,
        currentBowlerId: activeEvents[activeEvents.length - 1]?.bowlerId,
      }
    })

  const officialIds = new Set<Id>()
  for (const id of [
    ...match.scorerUserIds,
    match.umpire1Id,
    match.umpire2Id,
    match.thirdUmpireId,
    match.matchRefereeId,
  ]) {
    if (id) officialIds.add(id)
  }

  const mainEntries = innings
    .filter((entry) => entry.innings.kind === 'innings')
    .map((entry) => ({ innings: entry.innings, state: entry.state }))

  return {
    match,
    teamA: requireTeam(match.teamAId),
    teamB: requireTeam(match.teamBId),
    venue: data.venues.find((venue) => venue.id === match.venueId),
    tournament: match.tournamentId
      ? data.tournaments.find((t) => t.id === match.tournamentId)
      : undefined,
    squad,
    innings,
    result: computeMatchResult(match, mainEntries, teamName),
    events: data.matchEvents
      .filter((event) => event.matchId === match.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    audit: data.matchAudit
      .filter((entry) => entry.matchId === match.id)
      .sort((a, b) => b.at.localeCompare(a.at)),
    players: data.players.filter((player) => playerIds.has(player.id)),
    officials: [...officialIds]
      .map((id): OrgUser | undefined => {
        const user = data.users.find((u) => u.id === id)
        if (!user) return undefined
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role:
            data.orgMembers.find((member) => member.userId === user.id)?.role ??
            'viewer',
        }
      })
      .filter((official): official is OrgUser => Boolean(official)),
  }
}

// ---------------------------------------------------------------------------
// Match definition helpers
// ---------------------------------------------------------------------------

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

function requireVenue(venueId: Id): Venue {
  const venue = store.get().venues.find((v) => v.id === venueId)
  if (!venue) throw new ServiceError(`Venue not found: ${venueId}`, 'not-found')
  return venue
}

/** Generate a unique public slug from the two teams and the match date. */
function generatePublicSlug(teamAId: Id, teamBId: Id, date: string): string {
  const shortOf = (teamId: Id) => requireTeam(teamId).shortName.toLowerCase()
  const [, month, day] = date.split('-')
  const monthName = MONTH_NAMES[Number(month) - 1] ?? 'xxx'
  const base = `${shortOf(teamAId)}-vs-${shortOf(teamBId)}-${day}-${monthName}`
  const existing = new Set(store.get().matches.map((m) => m.publicSlug))
  if (!existing.has(base)) return base
  let suffix = 2
  while (existing.has(`${base}-${suffix}`)) suffix += 1
  return `${base}-${suffix}`
}

/** Suggest the next fixture number within a tournament. */
function suggestMatchNumber(tournamentId: Id): number {
  const numbers = store
    .get()
    .matches.filter((m) => m.tournamentId === tournamentId && !m.isDraft)
    .map((m) => m.matchNumber ?? 0)
  return numbers.length > 0 ? Math.max(...numbers) + 1 : 1
}

function validateScorers(scorerUserIds: Id[], required: boolean): void {
  const unique = [...new Set(scorerUserIds)]
  if (required && unique.length === 0) {
    throw new ServiceError(
      'Assign at least one scorer before finalising the match.',
      'validation',
    )
  }
  if (unique.length > 3) {
    throw new ServiceError(
      'A match can have at most three scorers.',
      'validation',
    )
  }
  for (const userId of unique) {
    if (!store.get().users.some((u) => u.id === userId)) {
      throw new ServiceError(`Scorer not found: ${userId}`, 'not-found')
    }
  }
}

function validateXv(xv: XvInput): void {
  const team = requireTeam(xv.teamId)
  if (xv.xi.length !== 11) {
    throw new ServiceError(
      `${team.name} needs exactly 11 players in the XI.`,
      'validation',
    )
  }
  if ((xv.substitutes?.length ?? 0) > 5) {
    throw new ServiceError(
      `${team.name} can carry at most five substitutes.`,
      'validation',
    )
  }
  const seen = new Set<Id>()
  for (const entry of [...xv.xi, ...(xv.substitutes ?? [])]) {
    if (seen.has(entry.playerId)) {
      throw new ServiceError(
        'A player can only be listed once per squad.',
        'validation',
      )
    }
    seen.add(entry.playerId)
    if (!store.get().players.some((p) => p.id === entry.playerId)) {
      throw new ServiceError(`Player not found: ${entry.playerId}`, 'not-found')
    }
  }
}

/**
 * Validate a draft payload. Drafts are work-in-progress, so squads and scorers
 * are only enforced when `finalize` is set; everything needed to schedule the
 * fixture is always checked.
 */
function validateDraftInput(
  input: MatchDraftInput,
  options: { finalize: boolean },
): void {
  if (input.teamAId === input.teamBId) {
    throw new ServiceError('A match needs two different teams.', 'validation')
  }
  requireTeam(input.teamAId)
  requireTeam(input.teamBId)
  requireVenue(input.venueId)

  if (!DATE_PATTERN.test(input.date ?? '')) {
    throw new ServiceError('Match date must be YYYY-MM-DD.', 'validation')
  }
  if (!TIME_PATTERN.test(input.startTime ?? '')) {
    throw new ServiceError('Start time must be HH:MM.', 'validation')
  }
  if (!isValidTimeZone(input.timezone ?? '')) {
    throw new ServiceError(`Unknown timezone: ${input.timezone}`, 'validation')
  }
  try {
    zonedWallTimeToIso(input.date, input.startTime, input.timezone)
  } catch {
    throw new ServiceError('Invalid match date or time.', 'validation')
  }

  if (!(MATCH_FORMATS as readonly string[]).includes(input.format)) {
    throw new ServiceError('Unknown match format.', 'validation')
  }
  if (
    input.oversPerInnings != null &&
    (!Number.isInteger(input.oversPerInnings) || input.oversPerInnings <= 0)
  ) {
    throw new ServiceError(
      'Overs per innings must be a positive whole number.',
      'validation',
    )
  }
  if (
    !Number.isInteger(input.ballsPerOver) ||
    input.ballsPerOver < 4 ||
    input.ballsPerOver > 10
  ) {
    throw new ServiceError(
      'Balls per over must be a whole number between 4 and 10.',
      'validation',
    )
  }
  if (
    input.maxOversPerBowler != null &&
    (!Number.isInteger(input.maxOversPerBowler) || input.maxOversPerBowler <= 0)
  ) {
    throw new ServiceError(
      'Max overs per bowler must be a positive whole number.',
      'validation',
    )
  }
  if (
    input.powerplayOvers != null &&
    (!Number.isInteger(input.powerplayOvers) || input.powerplayOvers <= 0)
  ) {
    throw new ServiceError(
      'Powerplay overs must be a positive whole number.',
      'validation',
    )
  }
  if (input.inningsPerSide !== 1 && input.inningsPerSide !== 2) {
    throw new ServiceError('Innings per side must be 1 or 2.', 'validation')
  }
  if (input.pitchNotes && input.pitchNotes.length > 200) {
    throw new ServiceError(
      'Pitch notes must be 200 characters or fewer.',
      'validation',
    )
  }
  if (input.tournamentId) {
    const tournament = store
      .get()
      .tournaments.find((t) => t.id === input.tournamentId)
    if (!tournament) {
      throw new ServiceError('Tournament not found.', 'not-found')
    }
  }
  for (const officialId of [
    input.umpire1Id,
    input.umpire2Id,
    input.thirdUmpireId,
    input.matchRefereeId,
  ]) {
    if (officialId && !store.get().users.some((u) => u.id === officialId)) {
      throw new ServiceError(`Official not found: ${officialId}`, 'not-found')
    }
  }
  validateScorers(input.scorerUserIds ?? [], options.finalize)
  for (const xv of input.xis ?? []) validateXv(xv)
}

/** Project a stored match back into a draft input for merging and checks. */
function draftInputOf(match: Match): MatchDraftInput {
  const data = store.get()
  const xis = [match.teamAId, match.teamBId].map((teamId) => {
    const rows = data.matchPlayers.filter(
      (mp) => mp.matchId === match.id && mp.teamId === teamId,
    )
    return {
      teamId,
      xi: rows
        .filter((mp) => mp.role === 'xi')
        .sort((a, b) => (a.battingOrder ?? 99) - (b.battingOrder ?? 99))
        .map((mp) => ({
          playerId: mp.playerId,
          isCaptain: mp.isCaptain,
          isKeeper: mp.isKeeper,
        })),
      substitutes: rows
        .filter((mp) => mp.role === 'substitute')
        .map((mp) => ({ playerId: mp.playerId })),
    }
  })
  return {
    matchNumber: match.matchNumber,
    tournamentId: match.tournamentId,
    stage: match.stage,
    round: match.round,
    teamAId: match.teamAId,
    teamBId: match.teamBId,
    venueId: match.venueId,
    pitchNotes: match.pitchNotes,
    date: match.date,
    startTime: match.startTime,
    timezone: match.timezone,
    format: match.format,
    oversPerInnings: match.oversPerInnings,
    ballsPerOver: match.ballsPerOver,
    maxOversPerBowler: match.maxOversPerBowler,
    powerplayOvers: match.powerplayOvers,
    inningsPerSide: match.inningsPerSide,
    dlsEnabled: match.dlsEnabled,
    superOverEnabled: match.superOverEnabled,
    freeHitOnNoBall: match.freeHitOnNoBall,
    wideBallReBowl: match.wideBallReBowl,
    umpire1Id: match.umpire1Id,
    umpire2Id: match.umpire2Id,
    thirdUmpireId: match.thirdUmpireId,
    matchRefereeId: match.matchRefereeId,
    scorerUserIds: [...match.scorerUserIds],
    visibility: match.visibility,
    notifyFollowers: match.notifyFollowers,
    notes: match.notes,
    xis,
  }
}

/** Replace the squad rows for each listed team. */
function applySquads(match: Match, xis: XvInput[]): void {
  const data = store.get()
  for (const xv of xis) {
    for (let i = data.matchPlayers.length - 1; i >= 0; i -= 1) {
      const row = data.matchPlayers[i]
      if (row.matchId === match.id && row.teamId === xv.teamId) {
        data.matchPlayers.splice(i, 1)
      }
    }
    xv.xi.forEach((entry, index) => {
      data.matchPlayers.push({
        id: nextId('mp'),
        matchId: match.id,
        teamId: xv.teamId,
        playerId: entry.playerId,
        isCaptain: entry.isCaptain ?? false,
        isKeeper: entry.isKeeper ?? false,
        role: 'xi',
        battingOrder: index + 1,
      })
    })
    for (const sub of xv.substitutes ?? []) {
      data.matchPlayers.push({
        id: nextId('mp'),
        matchId: match.id,
        teamId: xv.teamId,
        playerId: sub.playerId,
        isCaptain: false,
        isKeeper: false,
        role: 'substitute',
      })
    }
  }
}

/** The side batting first, from the toss when recorded, else team A. */
function resolveBattingFirst(match: Match): Id {
  if (match.tossWinnerTeamId && match.tossDecision) {
    return match.tossDecision === 'bat'
      ? match.tossWinnerTeamId
      : opposingTeamId(match, match.tossWinnerTeamId)
  }
  return match.teamAId
}

function matchLabel(match: Match): string {
  return `${teamName(match.teamAId)} v ${teamName(match.teamBId)}`
}

function notifyScorerAssigned(match: Match, scorerUserId: Id): void {
  const scorer = store.get().users.find((user) => user.id === scorerUserId)
  if (!scorer) return
  pushNotification({
    type: 'scorer-assigned',
    title: 'Scorer assigned',
    body: `${scorer.name} was assigned to ${matchLabel(match)}.`,
    entityType: 'match',
    entityId: match.id,
    actorUserId: currentActorId(),
    createdAt: nowIso(),
  })
  logActivity({
    actorUserId: currentActorId(),
    action: 'scorer.assigned',
    entityType: 'scorer',
    entityId: scorerUserId,
    entityLabel: `${scorer.name} — ${matchLabel(match)}`,
    createdAt: nowIso(),
  })
}

function createMatches(): MatchesApi {
  return {
    async list(options) {
      return simulate(() => {
        const includeArchived = options?.includeArchived === true
        return store
          .get()
          .matches.filter((match) => includeArchived || !match.isArchived)
          .slice()
          .sort(
            (a, b) =>
              statusRank(a.status) - statusRank(b.status) ||
              a.startsAt.localeCompare(b.startsAt),
          )
          .map(toSummary)
      })
    },
    async get(matchId) {
      return simulate(() => {
        const match = store.get().matches.find((m) => m.id === matchId)
        if (!match)
          throw new ServiceError(`Match not found: ${matchId}`, 'not-found')
        return toDetail(match)
      })
    },
    async create(input) {
      return simulate(() => {
        validateMatchShape(input)
        const data = store.get()
        const match: Match = {
          id: nextId('match'),
          orgId: data.organization.id,
          tournamentId: input.tournamentId || undefined,
          teamAId: input.teamAId,
          teamBId: input.teamBId,
          venue: requireText(input.venue, 'Venue'),
          city: input.city?.trim() || undefined,
          startsAt: new Date(input.startsAt).toISOString(),
          status: 'upcoming',
          format: input.format,
          oversLimit: input.oversLimit,
          scorerUserId: input.scorerUserId || undefined,
          createdAt: nowIso(),
        }
        data.matches.push(match)
        logActivity({
          actorUserId: currentActorId(),
          action: 'match.created',
          entityType: 'match',
          entityId: match.id,
          entityLabel: matchLabel(match),
          createdAt: match.createdAt,
        })
        if (match.scorerUserId) notifyScorerAssigned(match, match.scorerUserId)
        store.save()
        return match
      })
    },
    async update(matchId, patch) {
      return simulate(() => {
        const match = requireMatch(matchId)
        const merged: Match = { ...match, ...stripUndefined(patch) }
        validateMatchShape(merged)
        const scorerChanged =
          (patch.scorerUserId ?? undefined) !==
          (match.scorerUserId ?? undefined)
        Object.assign(match, stripUndefined(patch))
        match.startsAt = new Date(match.startsAt).toISOString()
        logActivity({
          actorUserId: currentActorId(),
          action: 'match.updated',
          entityType: 'match',
          entityId: match.id,
          entityLabel: matchLabel(match),
          createdAt: nowIso(),
        })
        if (scorerChanged && match.scorerUserId) {
          notifyScorerAssigned(match, match.scorerUserId)
        }
        store.save()
        return { ...match }
      })
    },
    async start(matchId) {
      return simulate(() => {
        const match = requireMatch(matchId)
        if (match.status !== 'upcoming') {
          throw new ServiceError(
            `Only upcoming matches can be started — this match is ${match.status}.`,
            'validation',
          )
        }
        const data = store.get()
        match.status = 'live'
        // Ensure both innings exist so scoring can begin immediately. The
        // side selected first defaults to team A when no toss is recorded.
        const existing = data.innings.filter((i) => i.matchId === match.id)
        if (existing.length === 0) {
          data.innings.push(
            {
              id: `${match.id}-innings-1`,
              matchId: match.id,
              teamId: match.teamAId,
              battingOrder: 1,
              createdAt: nowIso(),
            },
            {
              id: `${match.id}-innings-2`,
              matchId: match.id,
              teamId: match.teamBId,
              battingOrder: 2,
              createdAt: nowIso(),
            },
          )
        }
        const startEvent: MatchEvent = {
          id: nextId('me'),
          matchId: match.id,
          type: 'match-start',
          message: `${matchLabel(match)} started.`,
          createdAt: nowIso(),
          createdByUserId: currentActorId(),
        }
        data.matchEvents.push(startEvent)
        pushNotification({
          type: 'match-started',
          title: 'Match started',
          body: `${matchLabel(match)} is now live at ${match.venue}.`,
          entityType: 'match',
          entityId: match.id,
          actorUserId: currentActorId(),
          createdAt: startEvent.createdAt,
        })
        logActivity({
          actorUserId: currentActorId(),
          action: 'match.started',
          entityType: 'match',
          entityId: match.id,
          entityLabel: matchLabel(match),
          createdAt: startEvent.createdAt,
        })
        store.save()
        return { ...match }
      })
    },
    async archive(matchId) {
      return simulate(() => {
        const match = requireMatch(matchId)
        if (!match.isArchived) {
          match.isArchived = true
          match.archivedAt = nowIso()
          logActivity({
            actorUserId: currentActorId(),
            action: 'match.archived',
            entityType: 'match',
            entityId: match.id,
            entityLabel: matchLabel(match),
            createdAt: match.archivedAt,
          })
          store.save()
        }
        return { ...match }
      })
    },
    async restore(matchId) {
      return simulate(() => {
        const match = requireMatch(matchId)
        if (match.isArchived) {
          match.isArchived = false
          match.archivedAt = undefined
          logActivity({
            actorUserId: currentActorId(),
            action: 'match.restored',
            entityType: 'match',
            entityId: match.id,
            entityLabel: matchLabel(match),
            createdAt: nowIso(),
          })
          store.save()
        }
        return { ...match }
      })
    },
  }
}

function requireMatch(matchId: Id): Match {
  const match = store.get().matches.find((m) => m.id === matchId)
  if (!match) throw new ServiceError(`Match not found: ${matchId}`, 'not-found')
  return match
}

/** Drops undefined values so a patch never wipes an existing field. */
function stripUndefined<T extends object>(patch: T): Partial<T> {
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) result[key] = value
  }
  return result as Partial<T>
}

// ---------------------------------------------------------------------------
// Teams & players
// ---------------------------------------------------------------------------

function validateTeamShape(
  input: Pick<TeamInput, 'name' | 'shortName' | 'color'>,
  existingId?: Id,
): void {
  const name = requireText(input.name, 'Team name')
  const shortName = requireText(input.shortName, 'Short name').toUpperCase()
  if (shortName.length > 4) {
    throw new ServiceError(
      'Short name must be 4 characters or fewer.',
      'validation',
    )
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(input.color?.trim() ?? '')) {
    throw new ServiceError('Choose a valid team colour.', 'validation')
  }
  const duplicate = store
    .get()
    .teams.some(
      (team) =>
        team.id !== existingId &&
        team.name.trim().toLowerCase() === name.toLowerCase(),
    )
  if (duplicate) {
    throw new ServiceError(
      'A team with this name already exists.',
      'validation',
    )
  }
}

function createTeams(): TeamsApi {
  return {
    async list(options) {
      return simulate(() => {
        const includeArchived = options?.includeArchived === true
        return store
          .get()
          .teams.filter((team) => includeArchived || !team.isArchived)
          .slice()
      })
    },
    async get(teamId) {
      return simulate(() => {
        const team = requireTeam(teamId)
        const detail: TeamDetail = { ...team, players: playersByTeam(teamId) }
        return detail
      })
    },
    async create(input) {
      return simulate(() => {
        validateTeamShape(input)
        const data = store.get()
        const team: Team = {
          id: nextId('team'),
          orgId: data.organization.id,
          name: requireText(input.name, 'Team name'),
          shortName: requireText(input.shortName, 'Short name').toUpperCase(),
          color: input.color.trim(),
          homeVenue: input.homeVenue?.trim() || undefined,
          photoUrl: input.photoUrl || undefined,
          createdAt: nowIso(),
        }
        data.teams.push(team)
        logActivity({
          actorUserId: currentActorId(),
          action: 'team.created',
          entityType: 'team',
          entityId: team.id,
          entityLabel: team.name,
          createdAt: team.createdAt,
        })
        store.save()
        return { ...team }
      })
    },
    async update(teamId, patch) {
      return simulate(() => {
        const team = requireTeam(teamId)
        const merged = { ...team, ...stripUndefined(patch) }
        validateTeamShape(merged, teamId)
        Object.assign(team, stripUndefined(patch))
        team.name = requireText(team.name, 'Team name')
        team.shortName = team.shortName.toUpperCase()
        logActivity({
          actorUserId: currentActorId(),
          action: 'team.updated',
          entityType: 'team',
          entityId: team.id,
          entityLabel: team.name,
          createdAt: nowIso(),
        })
        store.save()
        return { ...team }
      })
    },
    async archive(teamId) {
      return simulate(() => {
        const team = requireTeam(teamId)
        if (!team.isArchived) {
          team.isArchived = true
          team.archivedAt = nowIso()
          logActivity({
            actorUserId: currentActorId(),
            action: 'team.archived',
            entityType: 'team',
            entityId: team.id,
            entityLabel: team.name,
            createdAt: team.archivedAt,
          })
          store.save()
        }
        return { ...team }
      })
    },
    async restore(teamId) {
      return simulate(() => {
        const team = requireTeam(teamId)
        if (team.isArchived) {
          team.isArchived = false
          team.archivedAt = undefined
          logActivity({
            actorUserId: currentActorId(),
            action: 'team.restored',
            entityType: 'team',
            entityId: team.id,
            entityLabel: team.name,
            createdAt: nowIso(),
          })
          store.save()
        }
        return { ...team }
      })
    },
  }
}

function validatePlayerShape(
  input: Pick<PlayerInput, 'name' | 'role' | 'email'>,
): void {
  requireText(input.name, 'Player name')
  if (!(PLAYER_ROLES as string[]).includes(input.role)) {
    throw new ServiceError('Unknown player role.', 'validation')
  }
  if (input.email?.trim() && !input.email.includes('@')) {
    throw new ServiceError('Enter a valid email address.', 'validation')
  }
}

function createPlayers(): PlayersApi {
  return {
    async list(options) {
      return simulate(() => {
        const includeArchived = options?.includeArchived === true
        return store
          .get()
          .players.filter((player) => includeArchived || !player.isArchived)
          .slice()
      })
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
    async create(input) {
      return simulate(() => {
        validatePlayerShape(input)
        const data = store.get()
        const player: Player = {
          id: nextId('player'),
          orgId: data.organization.id,
          name: requireText(input.name, 'Player name'),
          role: input.role,
          battingStyle: input.battingStyle || undefined,
          bowlingStyle: input.bowlingStyle?.trim() || undefined,
          isMinor: input.isMinor === true,
          // Minors always carry a private profile in the demo.
          profilePrivate:
            input.isMinor === true ? true : input.profilePrivate === true,
          email: input.email?.trim() || undefined,
          phone: input.phone?.trim() || undefined,
          photoUrl: input.photoUrl || undefined,
          createdAt: nowIso(),
        }
        data.players.push(player)
        logActivity({
          actorUserId: currentActorId(),
          action: 'player.created',
          entityType: 'player',
          entityId: player.id,
          entityLabel: player.name,
          createdAt: player.createdAt,
        })
        store.save()
        return { ...player }
      })
    },
    async update(playerId, patch) {
      return simulate(() => {
        const player = requirePlayer(playerId)
        const merged = { ...player, ...stripUndefined(patch) }
        validatePlayerShape(merged)
        Object.assign(player, stripUndefined(patch))
        if (player.isMinor) player.profilePrivate = true
        logActivity({
          actorUserId: currentActorId(),
          action: 'player.updated',
          entityType: 'player',
          entityId: player.id,
          entityLabel: player.name,
          createdAt: nowIso(),
        })
        store.save()
        return { ...player }
      })
    },
    async archive(playerId) {
      return simulate(() => {
        const player = requirePlayer(playerId)
        if (!player.isArchived) {
          player.isArchived = true
          player.archivedAt = nowIso()
          logActivity({
            actorUserId: currentActorId(),
            action: 'player.archived',
            entityType: 'player',
            entityId: player.id,
            entityLabel: player.name,
            createdAt: player.archivedAt,
          })
          store.save()
        }
        return { ...player }
      })
    },
    async restore(playerId) {
      return simulate(() => {
        const player = requirePlayer(playerId)
        if (player.isArchived) {
          player.isArchived = false
          player.archivedAt = undefined
          logActivity({
            actorUserId: currentActorId(),
            action: 'player.restored',
            entityType: 'player',
            entityId: player.id,
            entityLabel: player.name,
            createdAt: nowIso(),
          })
          store.save()
        }
        return { ...player }
      })
    },
  }
}

function requirePlayer(playerId: Id): Player {
  const player = store.get().players.find((p) => p.id === playerId)
  if (!player)
    throw new ServiceError(`Player not found: ${playerId}`, 'not-found')
  return player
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

function validateTournamentShape(
  input: Pick<
    TournamentInput,
    | 'name'
    | 'format'
    | 'teamIds'
    | 'startDate'
    | 'endDate'
    | 'pointsPerWin'
    | 'pointsPerTie'
  >,
  existingId?: Id,
): void {
  requireText(input.name, 'Tournament name')
  if (!(MATCH_FORMATS as readonly string[]).includes(input.format)) {
    throw new ServiceError('Unknown tournament format.', 'validation')
  }
  const uniqueTeams = [...new Set(input.teamIds ?? [])]
  if (uniqueTeams.length < 2) {
    throw new ServiceError(
      'Select at least two teams for the tournament.',
      'validation',
    )
  }
  for (const teamId of uniqueTeams) requireTeam(teamId)
  if (
    !Number.isInteger(input.pointsPerWin) ||
    input.pointsPerWin < 0 ||
    !Number.isInteger(input.pointsPerTie) ||
    input.pointsPerTie < 0
  ) {
    throw new ServiceError(
      'Points per win and tie must be whole numbers of 0 or more.',
      'validation',
    )
  }
  const datePattern = /^\d{4}-\d{2}-\d{2}$/
  if (input.startDate && !datePattern.test(input.startDate)) {
    throw new ServiceError(
      'Start date must be in YYYY-MM-DD format.',
      'validation',
    )
  }
  if (input.endDate && !datePattern.test(input.endDate)) {
    throw new ServiceError(
      'End date must be in YYYY-MM-DD format.',
      'validation',
    )
  }
  if (input.startDate && input.endDate && input.endDate < input.startDate) {
    throw new ServiceError(
      'End date cannot be before the start date.',
      'validation',
    )
  }
  const duplicate = store
    .get()
    .tournaments.some(
      (tournament) =>
        tournament.id !== existingId &&
        tournament.name.trim().toLowerCase() ===
          input.name.trim().toLowerCase(),
    )
  if (duplicate) {
    throw new ServiceError(
      'A tournament with this name already exists.',
      'validation',
    )
  }
}

function createTournaments(): TournamentsApi {
  return {
    async list(options) {
      return simulate(() => {
        const includeArchived = options?.includeArchived === true
        return store
          .get()
          .tournaments.filter(
            (tournament) => includeArchived || !tournament.isArchived,
          )
          .slice()
      })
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
    async create(input) {
      return simulate(() => {
        validateTournamentShape(input)
        const data = store.get()
        const tournament = {
          id: nextId('tournament'),
          orgId: data.organization.id,
          name: requireText(input.name, 'Tournament name'),
          format: input.format,
          teamIds: [...new Set(input.teamIds)],
          venue: input.venue?.trim() || undefined,
          startDate: input.startDate || undefined,
          endDate: input.endDate || undefined,
          pointsPerWin: input.pointsPerWin,
          pointsPerTie: input.pointsPerTie,
          createdAt: nowIso(),
        }
        data.tournaments.push(tournament)
        logActivity({
          actorUserId: currentActorId(),
          action: 'tournament.created',
          entityType: 'tournament',
          entityId: tournament.id,
          entityLabel: tournament.name,
          createdAt: tournament.createdAt,
        })
        store.save()
        return { ...tournament }
      })
    },
    async update(tournamentId, patch) {
      return simulate(() => {
        const data = store.get()
        const tournament = data.tournaments.find((t) => t.id === tournamentId)
        if (!tournament) {
          throw new ServiceError(
            `Tournament not found: ${tournamentId}`,
            'not-found',
          )
        }
        const merged = { ...tournament, ...stripUndefined(patch) }
        validateTournamentShape(merged, tournamentId)
        Object.assign(tournament, stripUndefined(patch))
        if (tournament.teamIds)
          tournament.teamIds = [...new Set(tournament.teamIds)]
        logActivity({
          actorUserId: currentActorId(),
          action: 'tournament.updated',
          entityType: 'tournament',
          entityId: tournament.id,
          entityLabel: tournament.name,
          createdAt: nowIso(),
        })
        store.save()
        return { ...tournament }
      })
    },
    async archive(tournamentId) {
      return simulate(() => {
        const tournament = requireTournament(tournamentId)
        if (!tournament.isArchived) {
          tournament.isArchived = true
          tournament.archivedAt = nowIso()
          logActivity({
            actorUserId: currentActorId(),
            action: 'tournament.archived',
            entityType: 'tournament',
            entityId: tournament.id,
            entityLabel: tournament.name,
            createdAt: tournament.archivedAt,
          })
          store.save()
        }
        return { ...tournament }
      })
    },
    async restore(tournamentId) {
      return simulate(() => {
        const tournament = requireTournament(tournamentId)
        if (tournament.isArchived) {
          tournament.isArchived = false
          tournament.archivedAt = undefined
          logActivity({
            actorUserId: currentActorId(),
            action: 'tournament.restored',
            entityType: 'tournament',
            entityId: tournament.id,
            entityLabel: tournament.name,
            createdAt: nowIso(),
          })
          store.save()
        }
        return { ...tournament }
      })
    },
  }
}

function requireTournament(tournamentId: Id) {
  const tournament = store.get().tournaments.find((t) => t.id === tournamentId)
  if (!tournament) {
    throw new ServiceError(`Tournament not found: ${tournamentId}`, 'not-found')
  }
  return tournament
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

function currentSettings(): AppSettings {
  return { devControls: devControls.get() }
}

function readPreferences(): UserPreferences {
  const stored = readJson<Partial<UserPreferences> | null>(
    PREFERENCES_KEY,
    null,
  )
  const timezone =
    stored?.timezone && isValidTimeZone(stored.timezone)
      ? stored.timezone
      : DEFAULT_TIMEZONE
  return { timezone }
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
        removeKey(PREFERENCES_KEY)
        devControls.reset()
      })
    },
    // Preferences are UI-level settings read on every boot; they skip the
    // simulated latency so date rendering never flashes the wrong timezone.
    async getPreferences() {
      return readPreferences()
    },
    async setPreferences(patch) {
      const current = readPreferences()
      const next: UserPreferences = { ...current, ...stripUndefined(patch) }
      if (!isValidTimeZone(next.timezone)) {
        throw new ServiceError(
          `Unknown timezone: ${next.timezone}`,
          'validation',
        )
      }
      writeJson(PREFERENCES_KEY, next)
      return next
    },
  }
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

function byNewestFirst<T extends { createdAt: string }>(a: T, b: T): number {
  return b.createdAt.localeCompare(a.createdAt)
}

function createNotifications(): NotificationsApi {
  return {
    async list() {
      return simulate(() =>
        store.get().notifications.slice().sort(byNewestFirst),
      )
    },
    async markRead(notificationId) {
      return simulate(() => {
        const data = store.get()
        const notification = data.notifications.find(
          (entry) => entry.id === notificationId,
        )
        if (!notification) {
          throw new ServiceError(
            `Notification not found: ${notificationId}`,
            'not-found',
          )
        }
        notification.readAt = notification.readAt ?? nowIso()
        store.save()
        return data.notifications.slice().sort(byNewestFirst)
      })
    },
    async markAllRead() {
      return simulate(() => {
        const data = store.get()
        const stamp = nowIso()
        for (const notification of data.notifications) {
          notification.readAt = notification.readAt ?? stamp
        }
        store.save()
        return data.notifications.slice().sort(byNewestFirst)
      })
    },
  }
}

// ---------------------------------------------------------------------------
// Squad claims
// ---------------------------------------------------------------------------

function createClaims(): ClaimsApi {
  return {
    async list(filter) {
      return simulate(() => {
        const data = store.get()
        const playerName = (playerId: Id): string =>
          data.players.find((player) => player.id === playerId)?.name ??
          'Unknown player'
        const teamName = (teamId: Id): string =>
          data.teams.find((team) => team.id === teamId)?.name ?? 'Unknown team'
        return data.squadClaims
          .filter((claim) => !filter?.status || claim.status === filter.status)
          .slice()
          .sort(byNewestFirst)
          .map((claim) => ({
            ...claim,
            playerName: playerName(claim.playerId),
            teamName: teamName(claim.teamId),
          }))
      })
    },
    async create(input) {
      return simulate(() => {
        const data = store.get()
        const player = requirePlayer(input.playerId)
        const team = requireTeam(input.teamId)
        if (team.isArchived) {
          throw new ServiceError(
            'That team is archived — restore it before accepting claims.',
            'validation',
          )
        }
        const alreadyInSquad = data.teamPlayers.some(
          (tp) => tp.teamId === team.id && tp.playerId === player.id,
        )
        if (alreadyInSquad) {
          throw new ServiceError(
            `${player.name} is already registered with ${team.name}.`,
            'validation',
          )
        }
        const pending = data.squadClaims.some(
          (claim) =>
            claim.playerId === player.id &&
            claim.teamId === team.id &&
            claim.status === 'pending',
        )
        if (pending) {
          throw new ServiceError(
            'A claim for this player and team is already pending.',
            'validation',
          )
        }
        const claim: SquadClaim = {
          id: nextId('claim'),
          orgId: data.organization.id,
          playerId: player.id,
          teamId: team.id,
          status: 'pending',
          message: input.message?.trim() || undefined,
          createdAt: nowIso(),
        }
        data.squadClaims.push(claim)
        pushNotification({
          type: 'claim-requested',
          title: 'Claim requested',
          body: `${player.name} requested to join ${team.name}. Review the claim to approve or decline.`,
          entityType: 'claim',
          entityId: claim.id,
          actorUserId: currentActorId(),
          createdAt: claim.createdAt,
        })
        logActivity({
          actorUserId: currentActorId(),
          action: 'claim.requested',
          entityType: 'claim',
          entityId: claim.id,
          entityLabel: `${player.name} → ${team.name}`,
          createdAt: claim.createdAt,
        })
        store.save()
        return { ...claim }
      })
    },
    async decide(claimId, decision, note) {
      return simulate(() => {
        const data = store.get()
        const claim = data.squadClaims.find((entry) => entry.id === claimId)
        if (!claim) {
          throw new ServiceError(`Claim not found: ${claimId}`, 'not-found')
        }
        if (claim.status !== 'pending') {
          throw new ServiceError(
            'This claim has already been decided.',
            'validation',
          )
        }
        const player = requirePlayer(claim.playerId)
        const team = requireTeam(claim.teamId)

        if (decision === 'approved') {
          const squadRows = data.teamPlayers.filter(
            (tp) => tp.teamId === team.id,
          )
          const nextNumber =
            squadRows.reduce(
              (max, tp) => Math.max(max, tp.squadNumber ?? 0),
              0,
            ) + 1
          data.teamPlayers.push({
            id: nextId('tp'),
            teamId: team.id,
            playerId: player.id,
            isCaptain: false,
            isKeeper: false,
            isGuest: false,
            squadNumber: nextNumber,
            joinedAt: nowIso(),
          })
        }

        claim.status = decision
        claim.decidedAt = nowIso()
        claim.decidedByUserId = currentActorId()
        claim.decisionNote = note?.trim() || undefined
        logActivity({
          actorUserId: claim.decidedByUserId,
          action: decision === 'approved' ? 'claim.approved' : 'claim.declined',
          entityType: 'claim',
          entityId: claim.id,
          entityLabel: `${player.name} → ${team.name}`,
          createdAt: claim.decidedAt,
        })
        store.save()
        return { ...claim }
      })
    },
  }
}

// ---------------------------------------------------------------------------
// Activity log & users
// ---------------------------------------------------------------------------

function createActivity(): ActivityApi {
  return {
    async list() {
      return simulate(() => store.get().activityLog.slice().sort(byNewestFirst))
    },
  }
}

function createUsers(): UsersApi {
  return {
    async list() {
      return simulate(() => {
        const data = store.get()
        const roleOf = (userId: Id) =>
          data.orgMembers.find((member) => member.userId === userId)?.role ??
          ('viewer' as const)
        return data.users.map((user): OrgUser => ({
          id: user.id,
          name: user.name,
          email: user.email,
          role: roleOf(user.id),
        }))
      })
    },
  }
}

// ---------------------------------------------------------------------------
// Dashboard analytics
// ---------------------------------------------------------------------------

type StoreData = ReturnType<typeof store.get>

const DAY_MS = 24 * 60 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000

interface WindowBounds {
  from: number
  to: number
  prevFrom: number
  prevTo: number
  hasDelta: boolean
  deltaLabel?: string
}

/**
 * Resolve a dashboard range into an absolute [from, to] window plus the
 * preceding equal-length window used for deltas. Deltas are only meaningful for
 * the rolling 7/30-day ranges, so "today" and "season" opt out.
 */
function dashboardWindow(range: DashboardRange, now: number): WindowBounds {
  const to = now
  let from: number
  let hasDelta = false
  let deltaLabel: string | undefined
  switch (range) {
    case 'today': {
      const d = new Date(now)
      from = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
      break
    }
    case 'last7d':
      from = now - 7 * DAY_MS
      hasDelta = true
      deltaLabel = 'vs previous 7 days'
      break
    case 'last30d':
      from = now - 30 * DAY_MS
      hasDelta = true
      deltaLabel = 'vs previous 30 days'
      break
    case 'season':
      from = 0
      break
  }
  const span = to - from
  return {
    from,
    to,
    prevFrom: from - span,
    prevTo: from,
    hasDelta,
    deltaLabel,
  }
}

function startsWithin(match: Match, from: number, to: number): boolean {
  const t = Date.parse(match.startsAt)
  return t >= from && t <= to
}

function matchBallEventsFor(data: StoreData, matchId: Id): BallEvent[] {
  const inningsIds = new Set(
    data.innings.filter((i) => i.matchId === matchId).map((i) => i.id),
  )
  return data.ballEvents.filter((e) => inningsIds.has(e.inningsId))
}

function userNameFor(data: StoreData, userId: Id): string {
  return data.users.find((u) => u.id === userId)?.name ?? 'Unknown'
}

function playerNameFor(data: StoreData, playerId: Id): string {
  return data.players.find((p) => p.id === playerId)?.name ?? 'Unknown'
}

function primaryTeamName(data: StoreData, playerId: Id): string {
  const registration = data.teamPlayers.find((tp) => tp.playerId === playerId)
  return registration ? teamName(registration.teamId) : '—'
}

function xiReady(data: StoreData, matchId: Id, teamId: Id): boolean {
  return (
    data.matchPlayers.filter(
      (mp) => mp.matchId === matchId && mp.teamId === teamId && mp.isStartingXI,
    ).length >= 11
  )
}

function hasUnsyncedBalls(data: StoreData, matchId: Id): boolean {
  return matchBallEventsFor(data, matchId).some(
    (e) => e.syncState === 'offline' || e.syncState === 'pending',
  )
}

function scoringStateFor(data: StoreData, match: Match): ScoringState {
  if (match.status !== 'live') return 'locked'
  if (!match.scorerUserId) return 'no-scorer'
  return hasUnsyncedBalls(data, match.id) ? 'offline' : 'scoring'
}

function sumRunsWickets(
  data: StoreData,
  matches: Match[],
): { runs: number; wickets: number } {
  let runs = 0
  let wickets = 0
  for (const match of matches) {
    for (const event of matchBallEventsFor(data, match.id)) {
      if (event.isVoided) continue
      runs += event.totalRuns
      if (event.isWicket) wickets += 1
    }
  }
  return { runs, wickets }
}

function firstInningsAvg(data: StoreData, matches: Match[]): number | null {
  const scores: number[] = []
  for (const match of matches) {
    const first = [...data.innings]
      .filter((i) => i.matchId === match.id)
      .sort((a, b) => a.battingOrder - b.battingOrder)[0]
    if (!first) continue
    scores.push(reduceInnings(first.id).runs)
  }
  if (scores.length === 0) return null
  return scores.reduce((sum, n) => sum + n, 0) / scores.length
}

function topPerformers(
  data: StoreData,
  matches: Match[],
  limit = 5,
): TopPerformers {
  const runsMap = new Map<string, number>()
  const wicketMap = new Map<string, number>()
  const appeared = new Map<string, Set<string>>()

  const appear = (playerId: Id, matchId: Id): void => {
    let set = appeared.get(playerId)
    if (!set) {
      set = new Set()
      appeared.set(playerId, set)
    }
    set.add(matchId)
  }

  for (const match of matches) {
    for (const event of matchBallEventsFor(data, match.id)) {
      if (event.isVoided) continue
      appear(event.strikerId, match.id)
      appear(event.nonStrikerId, match.id)
      appear(event.bowlerId, match.id)
      if (event.dismissedPlayerId) appear(event.dismissedPlayerId, match.id)
      if (event.runsOffBat > 0) {
        runsMap.set(
          event.strikerId,
          (runsMap.get(event.strikerId) ?? 0) + event.runsOffBat,
        )
      }
      if (event.isWicket && event.wicketKind !== 'run-out') {
        wicketMap.set(event.bowlerId, (wicketMap.get(event.bowlerId) ?? 0) + 1)
      }
    }
  }

  const toLeaders = (map: Map<string, number>): PerformerLeader[] =>
    [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([playerId, value], index) => ({
        rank: index + 1,
        playerId,
        playerName: playerNameFor(data, playerId),
        teamName: primaryTeamName(data, playerId),
        value,
        matches: appeared.get(playerId)?.size ?? 0,
      }))

  return { runs: toLeaders(runsMap), wickets: toLeaders(wicketMap) }
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

function createDashboard(): DashboardApi {
  return {
    async getStats(range) {
      return simulate(() => {
        const data = store.get()
        const now = Date.now()
        const win = dashboardWindow(range, now)

        const live = data.matches.filter(
          (m) => m.status === 'live' && !m.isArchived,
        )
        const upcomingSoon = data.matches.filter(
          (m) =>
            m.status === 'upcoming' &&
            !m.isArchived &&
            Date.parse(m.startsAt) > now &&
            Date.parse(m.startsAt) <= now + 7 * DAY_MS,
        )
        const inRange = data.matches.filter(
          (m) => !m.isArchived && startsWithin(m, win.from, win.to),
        )
        const prevRange = win.hasDelta
          ? data.matches.filter((m) =>
              startsWithin(m, win.prevFrom, win.prevTo),
            )
          : []

        const played = inRange.filter((m) => m.status === 'completed')
        const prevPlayed = prevRange.filter((m) => m.status === 'completed')
        const activeTeams = data.teams.filter((t) => !t.isArchived)
        const activePlayers = data.players.filter((p) => !p.isArchived)

        const cur = sumRunsWickets(data, inRange)
        const prev = win.hasDelta
          ? sumRunsWickets(data, prevRange)
          : { runs: 0, wickets: 0 }
        const curAvg = firstInningsAvg(data, played)
        const prevAvg = win.hasDelta ? firstInningsAvg(data, prevPlayed) : null

        const rangeDelta = (
          current: number,
          previous: number,
        ): Pick<StatCard, 'delta' | 'deltaLabel'> =>
          win.hasDelta
            ? { delta: current - previous, deltaLabel: win.deltaLabel }
            : {}

        const avgDelta: Pick<StatCard, 'delta' | 'deltaLabel'> =
          win.hasDelta && curAvg != null && prevAvg != null
            ? {
                delta: Math.round((curAvg - prevAvg) * 10) / 10,
                deltaLabel: win.deltaLabel,
              }
            : {}

        const cards: StatCard[] = [
          {
            key: 'live',
            label: 'Live now',
            value: String(live.length),
            hint: 'In play now',
            to: '/app/matches?status=live',
          },
          {
            key: 'upcoming',
            label: 'Upcoming',
            value: String(upcomingSoon.length),
            hint: 'Next 7 days',
            to: '/app/matches?status=upcoming',
          },
          {
            key: 'played',
            label: 'Matches played',
            value: String(played.length),
            hint: 'Completed in range',
            ...rangeDelta(played.length, prevPlayed.length),
            to: '/app/matches?status=completed',
          },
          {
            key: 'teams',
            label: 'Active teams',
            value: String(activeTeams.length),
            hint: 'Registered squads',
            to: '/app/teams',
          },
          {
            key: 'players',
            label: 'Active players',
            value: String(activePlayers.length),
            hint: 'Registered players',
            to: '/app/players',
          },
          {
            key: 'runs',
            label: 'Total runs',
            value: cur.runs.toLocaleString('en-US'),
            hint: 'Scored in range',
            ...rangeDelta(cur.runs, prev.runs),
            to: '/app/matches?status=completed',
          },
          {
            key: 'wickets',
            label: 'Total wickets',
            value: String(cur.wickets),
            hint: 'Taken in range',
            ...rangeDelta(cur.wickets, prev.wickets),
            to: '/app/matches?status=completed',
          },
          {
            key: 'avg',
            label: '1st innings avg',
            value: curAvg == null ? '—' : curAvg.toFixed(1),
            hint: 'Completed matches',
            ...avgDelta,
            to: '/app/matches?status=completed',
          },
        ]
        return cards
      })
    },

    async getLiveMatches() {
      return simulate(() => {
        const data = store.get()
        const live = data.matches.filter(
          (m) => m.status === 'live' && !m.isArchived,
        )
        return live.map((match): LiveMatchRow => {
          const summary = toSummary(match)
          const innings = [...data.innings]
            .filter((i) => i.matchId === match.id)
            .sort((a, b) => a.battingOrder - b.battingOrder)
          const second = innings[1]
          let chase: LiveMatchRow['chase']
          if (second) {
            const state = reduceInnings(second.id)
            if (
              !state.isComplete &&
              state.target != null &&
              state.runsRequired != null &&
              state.ballsRemaining != null
            ) {
              chase = {
                teamId: second.teamId,
                teamName: teamName(second.teamId),
                target: state.target,
                runsRequired: state.runsRequired,
                ballsRemaining: state.ballsRemaining,
              }
            }
          }
          return {
            match,
            teamA: requireTeam(match.teamAId),
            teamB: requireTeam(match.teamBId),
            scores: summary.scores ?? [],
            chase,
            scorerName: match.scorerUserId
              ? userNameFor(data, match.scorerUserId)
              : undefined,
            scoringState: scoringStateFor(data, match),
            hasXI:
              xiReady(data, match.id, match.teamAId) &&
              xiReady(data, match.id, match.teamBId),
          }
        })
      })
    },

    async getUpcomingMatches() {
      return simulate(() => {
        const data = store.get()
        const upcoming = data.matches
          .filter((m) => m.status === 'upcoming' && !m.isArchived)
          .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
        return upcoming.map((match): UpcomingMatchRow => ({
          match,
          teamA: requireTeam(match.teamAId),
          teamB: requireTeam(match.teamBId),
          tournamentName: match.tournamentId
            ? data.tournaments.find((t) => t.id === match.tournamentId)?.name
            : undefined,
          stage: match.stage,
          tossConducted: Boolean(match.tossWinnerTeamId),
          tossWinnerName: match.tossWinnerTeamId
            ? teamName(match.tossWinnerTeamId)
            : undefined,
          xiReadyA: xiReady(data, match.id, match.teamAId),
          xiReadyB: xiReady(data, match.id, match.teamBId),
          scorerName: match.scorerUserId
            ? userNameFor(data, match.scorerUserId)
            : undefined,
        }))
      })
    },

    async getAttention() {
      return simulate(() => {
        const data = store.get()
        const now = Date.now()
        const items: AttentionItem[] = []

        const xiMissing = data.matches.filter((m) => {
          if (m.status !== 'upcoming' || m.isArchived) return false
          const t = Date.parse(m.startsAt)
          if (t <= now || t > now + 48 * HOUR_MS) return false
          return !(
            xiReady(data, m.id, m.teamAId) && xiReady(data, m.id, m.teamBId)
          )
        })
        if (xiMissing.length > 0) {
          items.push({
            id: 'xi-missing',
            kind: 'xi-missing',
            title: 'Playing XIs not set',
            description: `${plural(xiMissing.length, 'match')} starting within 48 hours without a full XI.`,
            count: xiMissing.length,
            to: '/app/matches?status=upcoming',
          })
        }

        const noScorer = data.matches.filter(
          (m) =>
            (m.status === 'upcoming' || m.status === 'live') &&
            !m.isArchived &&
            !m.scorerUserId,
        )
        if (noScorer.length > 0) {
          items.push({
            id: 'no-scorer',
            kind: 'no-scorer',
            title: 'No scorer assigned',
            description: `${plural(noScorer.length, 'match')} awaiting a scorer.`,
            count: noScorer.length,
            to: '/app/matches',
          })
        }

        const pendingClaims = data.squadClaims.filter(
          (c) => c.status === 'pending',
        )
        if (pendingClaims.length > 0) {
          items.push({
            id: 'claim-pending',
            kind: 'claim-pending',
            title: 'Squad claims pending',
            description: `${plural(pendingClaims.length, 'player request')} awaiting review.`,
            count: pendingClaims.length,
            to: '/app/activity',
          })
        }

        const unsynced = data.matches.filter(
          (m) => !m.isArchived && hasUnsyncedBalls(data, m.id),
        )
        if (unsynced.length > 0) {
          items.push({
            id: 'unsynced-balls',
            kind: 'unsynced-balls',
            title: 'Unsynced balls',
            description: `${plural(unsynced.length, 'match')} with deliveries not yet synced.`,
            count: unsynced.length,
            to: '/app/matches?status=live',
          })
        }

        const injuryDue = data.players.filter(
          (p) =>
            !p.isArchived &&
            p.injuryReturnDate != null &&
            Date.parse(p.injuryReturnDate) <= now,
        )
        if (injuryDue.length > 0) {
          items.push({
            id: 'injury-due',
            kind: 'injury-due',
            title: 'Injury return dates passed',
            description: `${plural(injuryDue.length, 'player')} due back from injury.`,
            count: injuryDue.length,
            to: '/app/players',
          })
        }

        const tournamentsWithMatches = new Set<Id>()
        for (const m of data.matches) {
          if (m.tournamentId) tournamentsWithMatches.add(m.tournamentId)
        }
        const fixtureless = data.tournaments.filter(
          (t) => !t.isArchived && !tournamentsWithMatches.has(t.id),
        )
        if (fixtureless.length > 0) {
          items.push({
            id: 'tournament-no-fixtures',
            kind: 'tournament-no-fixtures',
            title: 'Tournaments without fixtures',
            description: `${plural(fixtureless.length, 'tournament')} has no matches scheduled.`,
            count: fixtureless.length,
            to: '/app/tournaments',
          })
        }

        const guests = data.teamPlayers.filter((tp) => tp.isGuest)
        if (guests.length > 0) {
          items.push({
            id: 'guest-players',
            kind: 'guest-players',
            title: 'Guest players to convert',
            description: `${plural(guests.length, 'guest registration')} are not full squad members yet.`,
            count: guests.length,
            to: '/app/players',
          })
        }

        return items
      })
    },

    async getRecentResults(limit = 5) {
      return simulate(() => {
        const data = store.get()
        const completed = data.matches
          .filter((m) => m.status === 'completed' && !m.isArchived)
          .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
          .slice(0, limit)
        return completed.map((match): RecentResultRow => {
          const summary = toSummary(match)
          return {
            match,
            teamA: requireTeam(match.teamAId),
            teamB: requireTeam(match.teamBId),
            resultDescription: summary.result?.description ?? 'Match completed',
            winnerTeamId: summary.result?.winnerTeamId ?? null,
            potmName: match.playerOfMatchId
              ? playerNameFor(data, match.playerOfMatchId)
              : undefined,
          }
        })
      })
    },

    async getTopPerformers(range) {
      return simulate(() => {
        const data = store.get()
        const win = dashboardWindow(range, Date.now())
        const inRange = data.matches.filter(
          (m) => !m.isArchived && startsWithin(m, win.from, win.to),
        )
        return topPerformers(data, inRange)
      })
    },

    async getRunsPerMatch(limit = 10) {
      return simulate(() => {
        const data = store.get()
        const completed = data.matches
          .filter((m) => m.status === 'completed' && !m.isArchived)
          .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
          .slice(0, limit)
          .reverse()
        return completed.map((match): RunsPerMatchPoint => {
          const { runs } = sumRunsWickets(data, [match])
          return {
            matchId: match.id,
            label: `${requireTeam(match.teamAId).shortName} v ${requireTeam(match.teamBId).shortName}`,
            runs,
          }
        })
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
    notifications: createNotifications(),
    claims: createClaims(),
    activity: createActivity(),
    users: createUsers(),
    dashboard: createDashboard(),
  }
}
