import type { InningsState } from '@/engine'
import type {
  ActivityLogEntry,
  ClaimStatus,
  ExtraType,
  Id,
  Innings,
  Match,
  MatchEvent,
  MatchPlayer,
  MatchStatus,
  Notification,
  OrgRole,
  Player,
  PlayerRole,
  SquadClaim,
  Team,
  Tournament,
  TournamentPoints,
  User,
  WicketKind,
} from '@/types/domain'

/**
 * Service-layer contracts.
 *
 * The UI never touches localStorage or the seed directly; it only calls these
 * interfaces. A demo implementation (backed by an in-memory store persisted to
 * localStorage) is the sole implementation today, which keeps the door open for
 * a real HTTP backend later without touching feature code.
 */

/** Thrown by services for expected failures (not-found, validation, etc.). */
export class ServiceError extends Error {
  readonly code: 'not-found' | 'validation' | 'unauthorized' | 'network'

  constructor(message: string, code: ServiceError['code'] = 'network') {
    super(message)
    this.name = 'ServiceError'
    this.code = code
  }
}

// ---------------------------------------------------------------------------
// Mutation inputs (CRUD)
// ---------------------------------------------------------------------------

export interface TeamInput {
  name: string
  shortName: string
  color: string
  homeVenue?: string
  photoUrl?: string
}

export interface PlayerInput {
  name: string
  role: PlayerRole
  battingStyle?: 'right-hand' | 'left-hand'
  bowlingStyle?: string
  isMinor: boolean
  profilePrivate: boolean
  email?: string
  phone?: string
  photoUrl?: string
}

export interface MatchInput {
  teamAId: Id
  teamBId: Id
  venue: string
  city?: string
  /** ISO-8601 timestamp. */
  startsAt: string
  format: Match['format']
  /** Null for unlimited-overs play. */
  oversLimit: number | null
  tournamentId?: Id
  scorerUserId?: Id
}

export interface TournamentInput {
  name: string
  format: Match['format']
  teamIds: Id[]
  venue?: string
  /** Date-only string, YYYY-MM-DD. */
  startDate?: string
  endDate?: string
  pointsPerWin: number
  pointsPerTie: number
}

export interface CreateClaimInput {
  playerId: Id
  teamId: Id
  message?: string
}

/** A user with their org role, used for scorer assignment pickers. */
export interface OrgUser {
  id: Id
  name: string
  email: string
  role: OrgRole
}

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export interface SignInInput {
  email: string
  password: string
}

export interface CreateAccountInput {
  fullName: string
  email: string
  password: string
  inviteCode?: string
}

export interface ResetPasswordInput {
  identifier: string
  password: string
}

export interface AuthSession {
  user: User
  role: OrgRole
}

export interface AuthApi {
  signIn(input: SignInInput): Promise<AuthSession>
  createAccount(input: CreateAccountInput): Promise<AuthSession>
  /** Simulates sending a one-time code; the demo never sends a real code. */
  requestOtp(identifier: string): Promise<void>
  /** Simulates sending a password-reset link; the demo never sends email. */
  requestPasswordReset(identifier: string): Promise<void>
  /** Simulates saving a new password after a reset; the demo does not persist it. */
  resetPassword(input: ResetPasswordInput): Promise<void>
  signOut(): Promise<void>
  getSession(): Promise<AuthSession | null>
}

// ---------------------------------------------------------------------------
// Matches
// ---------------------------------------------------------------------------

/** Compact score line for one innings, used in match lists. */
export interface InningsScore {
  inningsId: Id
  teamId: Id
  runs: number
  wickets: number
  /** Overs notation, e.g. "16.2". */
  overs: string
  isComplete: boolean
}

/** Outcome of a completed match, derived from the two innings totals. */
export interface MatchResult {
  /** Null when the match is tied. */
  winnerTeamId: Id | null
  isTie: boolean
  /** Human-readable outcome, e.g. "Titans CC won by 15 runs". */
  description: string
}

export interface MatchSummary {
  match: Match
  teamA: Team
  teamB: Team
  /** Present for live and completed matches. */
  scores?: InningsScore[]
  /** Present for completed matches with two finished innings. */
  result?: MatchResult
}

/** Per-over aggregates for one innings, used by the match charts. */
export interface OverSummary {
  /** 1-indexed over number. */
  over: number
  runs: number
  wickets: number
  cumulativeRuns: number
  cumulativeWickets: number
}

/** An innings paired with its fully reduced, display-ready state. */
export interface InningsWithState {
  innings: Innings
  team: Team
  state: InningsState
  /** Per-over run/wicket aggregates, oldest first. */
  overSummary: OverSummary[]
  /** Batter at the crease now, after the last delivery's rotation. */
  currentStrikerId?: string
  currentNonStrikerId?: string
  /** Bowler of the most recent delivery. */
  currentBowlerId?: string
}

export interface MatchDetail {
  match: Match
  teamA: Team
  teamB: Team
  tournament?: Tournament
  /** Starting XIs for both teams, in batting-order sequence. */
  xis: MatchPlayer[]
  innings: InningsWithState[]
  /** Present for completed matches with two finished innings. */
  result?: MatchResult
  events: MatchEvent[]
  /** Every player referenced by the XIs, for name/role lookups. */
  players: Player[]
}

export interface MatchesApi {
  /** Archived matches are excluded unless includeArchived is set. */
  list(options?: { includeArchived?: boolean }): Promise<MatchSummary[]>
  get(matchId: Id): Promise<MatchDetail>
  create(input: MatchInput): Promise<Match>
  update(matchId: Id, patch: Partial<MatchInput>): Promise<Match>
  /** Flips an upcoming match to live, creating both innings if needed. */
  start(matchId: Id): Promise<Match>
  archive(matchId: Id): Promise<Match>
  restore(matchId: Id): Promise<Match>
}

// ---------------------------------------------------------------------------
// Teams & players
// ---------------------------------------------------------------------------

export interface TeamDetail extends Team {
  players: Player[]
}

/** A player's registration with one squad. */
export interface PlayerSquad {
  team: Team
  isCaptain: boolean
  isKeeper: boolean
  squadNumber?: number
}

export interface PlayerDetail extends Player {
  /** Squads this player is registered with, sorted by team name. */
  squads: PlayerSquad[]
}

export interface TeamsApi {
  /** Archived teams are excluded unless includeArchived is set. */
  list(options?: { includeArchived?: boolean }): Promise<Team[]>
  get(teamId: Id): Promise<TeamDetail>
  create(input: TeamInput): Promise<Team>
  update(teamId: Id, patch: Partial<TeamInput>): Promise<Team>
  archive(teamId: Id): Promise<Team>
  restore(teamId: Id): Promise<Team>
}

export interface PlayersApi {
  /** Archived players are excluded unless includeArchived is set. */
  list(options?: { includeArchived?: boolean }): Promise<Player[]>
  get(playerId: Id): Promise<PlayerDetail>
  listByTeam(teamId: Id): Promise<Player[]>
  create(input: PlayerInput): Promise<Player>
  update(playerId: Id, patch: Partial<PlayerInput>): Promise<Player>
  archive(playerId: Id): Promise<Player>
  restore(playerId: Id): Promise<Player>
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

export interface RecordBallInput {
  inningsId: Id
  runsOffBat: number
  extraType?: ExtraType
  extraRuns?: number
  isWicket?: boolean
  wicketKind?: WicketKind
  dismissedPlayerId?: Id
  commentary?: string
  recordedByUserId?: Id
}

export interface ScoringApi {
  /** Reduce one innings to its live state, honouring the chase target. */
  getState(inningsId: Id): Promise<InningsState>
  /** Append a delivery and return the updated state. */
  recordBall(input: RecordBallInput): Promise<InningsState>
  /** Void the most recent delivery (undo) and return the updated state. */
  undoLastBall(inningsId: Id): Promise<InningsState>
}

// ---------------------------------------------------------------------------
// Tournaments
// ---------------------------------------------------------------------------

export interface TournamentStanding {
  team: Team
  points: TournamentPoints
}

export interface TournamentDetail {
  tournament: Tournament
  standings: TournamentStanding[]
}

export interface TournamentsApi {
  /** Archived tournaments are excluded unless includeArchived is set. */
  list(options?: { includeArchived?: boolean }): Promise<Tournament[]>
  get(tournamentId: Id): Promise<TournamentDetail>
  create(input: TournamentInput): Promise<Tournament>
  update(tournamentId: Id, patch: Partial<TournamentInput>): Promise<Tournament>
  archive(tournamentId: Id): Promise<Tournament>
  restore(tournamentId: Id): Promise<Tournament>
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export interface NotificationsApi {
  /** Newest first. */
  list(): Promise<Notification[]>
  markRead(notificationId: Id): Promise<Notification[]>
  markAllRead(): Promise<Notification[]>
}

// ---------------------------------------------------------------------------
// Squad claims
// ---------------------------------------------------------------------------

export interface SquadClaimWithNames extends SquadClaim {
  playerName: string
  teamName: string
}

export interface ClaimsApi {
  /** Newest first, optionally filtered by status. */
  list(filter?: { status?: ClaimStatus }): Promise<SquadClaimWithNames[]>
  create(input: CreateClaimInput): Promise<SquadClaim>
  /** Approve creates the squad registration; decline records the note. */
  decide(
    claimId: Id,
    decision: 'approved' | 'declined',
    note?: string,
  ): Promise<SquadClaim>
}

// ---------------------------------------------------------------------------
// Activity log & users
// ---------------------------------------------------------------------------

export interface ActivityApi {
  /** Newest first. */
  list(): Promise<ActivityLogEntry[]>
}

export interface UsersApi {
  /** Every org member with their role, for scorer pickers and filters. */
  list(): Promise<OrgUser[]>
}

// ---------------------------------------------------------------------------
// Dashboard analytics
// ---------------------------------------------------------------------------

/**
 * Reporting window selected on the dashboard. Ranges filter matches by their
 * `startsAt` instant; the service computes the window (and the preceding
 * equal-length window used for deltas) from the current time.
 */
export type DashboardRange = 'today' | 'last7d' | 'last30d' | 'season'

/** One of the eight headline stat cards, pre-formatted for display. */
export interface StatCard {
  key: string
  label: string
  /** Formatted display value, e.g. "3", "1,248" or "146.3". */
  value: string
  /** Supporting caption, e.g. "In play now". */
  hint?: string
  /** Signed change versus the preceding window; absent when no delta applies. */
  delta?: number
  /** Comparison caption rendered after the delta, e.g. "vs previous 30 days". */
  deltaLabel?: string
  /** Deep link target; absent renders the card non-clickable. */
  to?: string
}

/** Live scoring connection state, derived from status, scorer and sync flags. */
export type ScoringState = 'scoring' | 'offline' | 'no-scorer' | 'locked'

/** A live match row with score, chase context and scoring state. */
export interface LiveMatchRow {
  match: Match
  teamA: Team
  teamB: Team
  scores: InningsScore[]
  /** Present while the chasing side is still short of the target. */
  chase?: {
    teamId: Id
    teamName: string
    target: number
    runsRequired: number
    ballsRemaining: number
  }
  scorerName?: string
  scoringState: ScoringState
  /** True when both sides have a full starting XI. */
  hasXI: boolean
}

/** An upcoming fixture row with toss, XI and scorer readiness. */
export interface UpcomingMatchRow {
  match: Match
  teamA: Team
  teamB: Team
  tournamentName?: string
  stage?: string
  tossConducted: boolean
  tossWinnerName?: string
  xiReadyA: boolean
  xiReadyB: boolean
  scorerName?: string
}

/** The seven dashboard attention categories. */
export type AttentionKind =
  | 'xi-missing'
  | 'no-scorer'
  | 'claim-pending'
  | 'unsynced-balls'
  | 'injury-due'
  | 'tournament-no-fixtures'
  | 'guest-players'

export interface AttentionItem {
  id: string
  kind: AttentionKind
  title: string
  description: string
  count: number
  /** Deep link for the item; absent when purely informational. */
  to?: string
}

/** A recent completed result with its optional player of the match. */
export interface RecentResultRow {
  match: Match
  teamA: Team
  teamB: Team
  resultDescription: string
  winnerTeamId: Id | null
  potmName?: string
}

/** A leader for one of the top-performer tabs. */
export interface PerformerLeader {
  rank: number
  playerId: Id
  playerName: string
  teamName: string
  /** Total runs or wickets inside the range. */
  value: number
  /** Distinct matches the player appeared in inside the range. */
  matches: number
}

export interface TopPerformers {
  runs: PerformerLeader[]
  wickets: PerformerLeader[]
}

/** A point on the runs-per-match chart. */
export interface RunsPerMatchPoint {
  matchId: Id
  label: string
  runs: number
}

export interface DashboardApi {
  /** The eight headline cards with deltas for range-based aggregates. */
  getStats(range: DashboardRange): Promise<StatCard[]>
  getLiveMatches(): Promise<LiveMatchRow[]>
  getUpcomingMatches(): Promise<UpcomingMatchRow[]>
  /** Only categories with at least one item, most urgent first. */
  getAttention(): Promise<AttentionItem[]>
  getRecentResults(limit?: number): Promise<RecentResultRow[]>
  getTopPerformers(range: DashboardRange): Promise<TopPerformers>
  getRunsPerMatch(limit?: number): Promise<RunsPerMatchPoint[]>
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export interface DevControlState {
  /** Fail ~30% of calls to exercise error states. */
  simulateErrors: boolean
  /** Add substantial latency to every call. */
  slowNetwork: boolean
}

export interface AppSettings {
  devControls: DevControlState
}

/** Org-wide display preferences. Timezone defaults to Asia/Kolkata. */
export interface UserPreferences {
  /** IANA timezone name; dates render as DD MMM YYYY in this zone. */
  timezone: string
}

export interface SettingsApi {
  get(): Promise<AppSettings>
  setDevControls(patch: Partial<DevControlState>): Promise<AppSettings>
  /** Wipe persisted demo data and reseed from scratch. */
  resetDemoData(): Promise<void>
  getPreferences(): Promise<UserPreferences>
  setPreferences(patch: Partial<UserPreferences>): Promise<UserPreferences>
}

// ---------------------------------------------------------------------------
// Bundle
// ---------------------------------------------------------------------------

export interface ServiceBundle {
  auth: AuthApi
  matches: MatchesApi
  teams: TeamsApi
  players: PlayersApi
  scoring: ScoringApi
  tournaments: TournamentsApi
  settings: SettingsApi
  notifications: NotificationsApi
  claims: ClaimsApi
  activity: ActivityApi
  users: UsersApi
  dashboard: DashboardApi
}

/** Re-exported for convenience so feature code imports status from one place. */
export type { MatchStatus }
export type {
  ActivityLogEntry,
  ClaimStatus,
  Notification,
  NotificationType,
  SquadClaim,
} from '@/types/domain'
