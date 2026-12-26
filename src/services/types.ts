import type { InningsState, NextBallContext } from '@/engine'
import type {
  ActivityLogEntry,
  BallEvent,
  ClaimStatus,
  ExtraType,
  Id,
  Innings,
  Match,
  MatchAuditEntry,
  MatchEvent,
  MatchFormat,
  MatchPlayer,
  MatchStage,
  MatchStatus,
  Notification,
  OrgRole,
  Player,
  PlayerRole,
  ResultType,
  SquadClaim,
  Team,
  Tournament,
  TournamentPoints,
  User,
  Venue,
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

export interface TournamentInput {
  name: string
  format: MatchFormat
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
// Venues
// ---------------------------------------------------------------------------

export interface VenueInput {
  name: string
  city?: string
}

export interface VenuesApi {
  /** Archived venues are excluded unless includeArchived is set. */
  list(options?: { includeArchived?: boolean }): Promise<Venue[]>
  get(venueId: Id): Promise<Venue>
  create(input: VenueInput): Promise<Venue>
  update(venueId: Id, patch: Partial<VenueInput>): Promise<Venue>
  archive(venueId: Id): Promise<Venue>
  restore(venueId: Id): Promise<Venue>
}

// ---------------------------------------------------------------------------
// Matches & scoring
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

/** Outcome of a completed match, derived from the innings totals. */
export interface MatchResult {
  /** Null when the match is tied. */
  winnerTeamId: Id | null
  isTie: boolean
  /** Human-readable outcome, e.g. "Titans CC won by 15 runs". */
  description: string
}

/** List tab the matches page shows. */
export type MatchListTab =
  'all' | 'live' | 'upcoming' | 'completed' | 'drafts' | 'archived'

export interface MatchFilters {
  tab?: MatchListTab
  status?: MatchStatus
  format?: MatchFormat
  teamId?: Id
  tournamentId?: Id
  venueId?: Id
  scorerUserId?: Id
  /** Inclusive "YYYY-MM-DD" bounds on the match date. */
  dateFrom?: string
  dateTo?: string
  /** Month key "YYYY-MM" for the calendar view. */
  month?: string
  /** Free text against team names, venue and tournament. */
  search?: string
  includeArchived?: boolean
}

/** A match row enriched with teams, venue, scores and scoring state. */
export interface MatchListItem {
  match: Match
  teamA: Team
  teamB: Team
  venue?: Venue
  tournamentName?: string
  /** Present once deliveries exist (live and completed matches). */
  scores?: InningsScore[]
  result?: MatchResult
  /** Deliveries recorded offline or pending sync. */
  unsyncedBalls: number
  /** Resolved display names of the assigned scorers. */
  scorerNames: string[]
  scoringState: ScoringState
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
  venue?: Venue
  tournament?: Tournament
  /** Squad rows for both teams: "xi" in batting order, then substitutes. */
  squad: MatchPlayer[]
  /** Main innings plus any super-over innings, in batting order. */
  innings: InningsWithState[]
  /** Present for completed matches with finished innings. */
  result?: MatchResult
  events: MatchEvent[]
  audit: MatchAuditEntry[]
  /** Every delivery of the match, oldest first, voided balls included. */
  ballEvents: BallEvent[]
  /** Every player referenced by the squad, for name/role lookups. */
  players: Player[]
  /** Every user referenced as an official or scorer. */
  officials: OrgUser[]
}

/** One squad list for the wizard / squads editor. */
export interface XvInput {
  teamId: Id
  /** Exactly 11 entries in batting order. */
  xi: Array<{ playerId: Id; isCaptain?: boolean; isKeeper?: boolean }>
  /** Bench players, up to 4. */
  substitutes?: Array<{ playerId: Id }>
}

/** Full match definition used by the wizard (save-as-draft and create). */
export interface MatchDraftInput {
  matchNumber?: number
  tournamentId?: Id
  stage?: MatchStage
  round?: string
  teamAId: Id
  teamBId: Id
  venueId: Id
  pitchNotes?: string
  /** Match day, YYYY-MM-DD. */
  date: string
  /** 24h HH:MM, interpreted in {@link timezone}. */
  startTime: string
  timezone: string
  format: MatchFormat
  /** Null means unlimited overs (Test). */
  oversPerInnings: number | null
  ballsPerOver: number
  maxOversPerBowler?: number
  powerplayOvers?: number
  inningsPerSide: 1 | 2
  dlsEnabled: boolean
  superOverEnabled: boolean
  freeHitOnNoBall: boolean
  wideBallReBowl: boolean
  /**
   * Optional toss captured at draft time. Stored on the draft and applied
   * (scheduled → toss-done) when the match is finalised.
   */
  tossWinnerTeamId?: Id
  tossDecision?: 'bat' | 'bowl'
  umpire1Id?: Id
  umpire2Id?: Id
  thirdUmpireId?: Id
  matchRefereeId?: Id
  scorerUserIds: Id[]
  visibility: 'public' | 'private'
  notifyFollowers: boolean
  notes?: string
  /** Optional at draft stage; validated when the match is finalised. */
  xis?: XvInput[]
}

export interface SetTossInput {
  matchId: Id
  winnerTeamId: Id
  decision: 'bat' | 'bowl'
}

export interface PublishResultInput {
  resultType?: ResultType
  resultMargin?: number
  winnerTeamId?: Id
  resultText?: string
  playerOfMatchId?: Id
}

export interface MatchesApi {
  /** Tab-aware listing; drafts and archived rows follow the tab. */
  list(filters?: MatchFilters): Promise<MatchListItem[]>
  get(matchId: Id): Promise<MatchDetail>
  /** Creates a draft match (isDraft true). */
  create(input: MatchDraftInput): Promise<Match>
  update(matchId: Id, patch: Partial<MatchDraftInput>): Promise<Match>
  /** Validates a draft and promotes it to a scheduled fixture. */
  finalize(matchId: Id): Promise<Match>
  /** Copies every setting and the squads into a new draft. */
  duplicate(matchId: Id): Promise<Match>
  setToss(input: SetTossInput): Promise<Match>
  /** Flips a scheduled match to live, creating the first innings. */
  start(matchId: Id): Promise<Match>
  /** Creates the super-over innings pair after a tied chase. */
  startSuperOver(matchId: Id): Promise<Match>
  cancel(matchId: Id, reason: string): Promise<Match>
  abandon(matchId: Id, reason: string): Promise<Match>
  /** Replaces both squads; called by the wizard and the Squads tab. */
  saveSquads(matchId: Id, xis: XvInput[]): Promise<MatchDetail>
  assignScorers(matchId: Id, scorerUserIds: Id[]): Promise<Match>
  bulkAssignScorers(input: {
    matchIds: Id[]
    scorerUserIds: Id[]
  }): Promise<Match[]>
  /** Sends result notifications when notifyFollowers is set. */
  publishResult(matchId: Id, input?: PublishResultInput): Promise<Match>
  archive(matchId: Id): Promise<Match>
  restore(matchId: Id): Promise<Match>
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

/** Live scoring connection state, derived from status, scorer and sync flags. */
export type ScoringState = 'scoring' | 'offline' | 'no-scorer' | 'locked'

export interface RecordBallInput {
  matchId: Id
  /** Explicit bowler from the end-of-over dialog; validated for eligibility. */
  bowlerId: Id
  /** Optional crease overrides (post-swap or stale UI). */
  strikerId?: Id
  nonStrikerId?: Id
  runsOffBat: number
  extraType?: ExtraType
  extraRuns?: number
  isWicket?: boolean
  wicketKind?: WicketKind
  dismissedPlayerId?: Id
  fielderId?: Id
  /**
   * Manually chosen new batter after this wicket. Must be an available batter
   * from the batting XI; omitted falls back to batting order (or the retire
   * queue). Ignored on non-wicket deliveries.
   */
  nextBatterId?: Id
  commentary?: string
  recordedByUserId?: Id
}

export interface BallEditInput {
  runsOffBat?: number
  extraType?: ExtraType
  extraRuns?: number
  isWicket?: boolean
  wicketKind?: WicketKind
  dismissedPlayerId?: Id
  fielderId?: Id
  commentary?: string
}

/** A bowler offered in the end-of-over dialog, with eligibility and figures. */
export interface BowlerOption {
  playerId: string
  eligible: boolean
  reason?: string
  figures: {
    balls: number
    /** Overs notation at the match's ballsPerOver. */
    overs: string
    runs: number
    wickets: number
    economy: number
  }
}

/** One completed over: ball tokens plus the aggregate. */
export interface OverAggregateView {
  over: number
  runs: number
  wickets: number
  /** Ball-by-ball tokens, e.g. ["1", "wd", "4", "W"]. */
  tokens: string[]
  /** Ball event ids parallel to `tokens`, for void/edit corrections. */
  ballIds: Id[]
  bowlerId?: string
}

/** Everything the scoring console needs for the active innings. */
export interface ScoringContext {
  match: Match
  /** The innings currently being scored; null before the first ball. */
  inningsId: Id | null
  inningsKind: 'innings' | 'super-over' | null
  state: InningsState
  /** Where the next delivery belongs (batters, bowler, ball number). */
  nextBall: NextBallContext | null
  bowlerOptions: BowlerOption[]
  /**
   * Batters eligible to walk out after the next wicket, in batting order:
   * excludes the dismissed, the pair at the crease, and the completed innings.
   */
  nextBatterOptions: Id[]
  /** Completed overs with tokens, oldest first. */
  overs: OverAggregateView[]
  /** Innings-scoped annotations (swap, retire, interruption, review). */
  actions: MatchEvent[]
  /** Deliveries not yet synced (offline/pending). */
  unsyncedBalls: number
  /** Chase target when this innings is batting second. */
  target?: { teamId: Id; runs: number }
}

export interface VoidBallInput {
  matchId: Id
  ballId: Id
  reason: string
  byUserId?: Id
}

export interface EditBallInput {
  matchId: Id
  ballId: Id
  patch: BallEditInput
  note: string
  byUserId?: Id
}

export interface RetireBatterInput {
  matchId: Id
  playerId: Id
  /** Whether the batter intends to return at the next wicket. */
  returns: boolean
  reason?: string
  byUserId?: Id
}

export interface RetireReturnInput {
  matchId: Id
  playerId: Id
  byUserId?: Id
}

export interface InterruptionInput {
  matchId: Id
  reason: string
  /** DLS-style revised chase target; omit for a plain stoppage. */
  revisedTargetRuns?: number
  byUserId?: Id
}

export interface ScoringApi {
  /** Reduce the active innings and resolve crease, bowlers and overs. */
  getContext(matchId: Id): Promise<ScoringContext>
  /** Append a delivery, apply completions/status transitions, return context. */
  recordBall(input: RecordBallInput): Promise<ScoringContext>
  /** Void the most recent delivery (undo) and return the updated context. */
  undoLastBall(matchId: Id): Promise<ScoringContext>
  /** Void an older delivery in place, keeping the audit trail. */
  voidBall(input: VoidBallInput): Promise<ScoringContext>
  /** Correct a delivery's data with an audit note. */
  editBall(input: EditBallInput): Promise<ScoringContext>
  /** Record a between-balls strike swap annotation. */
  swapStrike(matchId: Id, byUserId?: Id): Promise<ScoringContext>
  retireBatter(input: RetireBatterInput): Promise<ScoringContext>
  retireReturn(input: RetireReturnInput): Promise<ScoringContext>
  /** Record a stoppage; with revisedTargetRuns it acts as a DLS revision. */
  recordInterruption(input: InterruptionInput): Promise<ScoringContext>
  /** Mark offline/pending deliveries as synced. */
  syncOfflineBalls(matchId: Id): Promise<ScoringContext>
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

/** A live match row with score, chase context and scoring state. */
export interface LiveMatchRow {
  match: Match
  teamA: Team
  teamB: Team
  venueName?: string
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
  venueName?: string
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
  venues: VenuesApi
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
  MatchAuditEntry,
  MatchFormat,
  MatchStage,
  Notification,
  NotificationType,
  ResultType,
  SquadClaim,
  Venue,
} from '@/types/domain'
