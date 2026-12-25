import type { InningsState } from '@/engine'
import type {
  ExtraType,
  Id,
  Innings,
  Match,
  MatchEvent,
  MatchPlayer,
  MatchStatus,
  OrgRole,
  Player,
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

/** An innings paired with its fully reduced, display-ready state. */
export interface InningsWithState {
  innings: Innings
  team: Team
  state: InningsState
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
  list(): Promise<MatchSummary[]>
  get(matchId: Id): Promise<MatchDetail>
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
  list(): Promise<Team[]>
  get(teamId: Id): Promise<TeamDetail>
}

export interface PlayersApi {
  list(): Promise<Player[]>
  get(playerId: Id): Promise<PlayerDetail>
  listByTeam(teamId: Id): Promise<Player[]>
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
  list(): Promise<Tournament[]>
  get(tournamentId: Id): Promise<TournamentDetail>
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export type ThemePreference = 'light' | 'dark' | 'system'

export interface DevControlState {
  /** Fail ~30% of calls to exercise error states. */
  simulateErrors: boolean
  /** Add substantial latency to every call. */
  slowNetwork: boolean
}

export interface AppSettings {
  theme: ThemePreference
  devControls: DevControlState
}

export interface SettingsApi {
  get(): Promise<AppSettings>
  update(patch: Partial<Omit<AppSettings, 'devControls'>>): Promise<AppSettings>
  setDevControls(patch: Partial<DevControlState>): Promise<AppSettings>
  /** Wipe persisted demo data and reseed from scratch. */
  resetDemoData(): Promise<void>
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
}

/** Re-exported for convenience so feature code imports status from one place. */
export type { MatchStatus }
