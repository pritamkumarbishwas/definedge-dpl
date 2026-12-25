/**
 * CricketHub domain types.
 *
 * These describe the persisted (seeded / demo-service) shape of the data. Live
 * match state such as the current score is derived from {@link BallEvent} rows
 * by the pure scoring engine, so it is intentionally not stored here.
 */

/** ISO-8601 timestamp string. */
export type ISODate = string

/** Identifiers are plain strings in the demo service layer. */
export type Id = string

// ---------------------------------------------------------------------------
// Organization & people
// ---------------------------------------------------------------------------

export interface Organization {
  id: Id
  name: string
  slug: string
  createdAt: ISODate
}

export interface User {
  id: Id
  orgId: Id
  name: string
  email: string
  avatarUrl?: string
  createdAt: ISODate
}

export type OrgRole = 'admin' | 'captain' | 'scorer' | 'viewer'

export interface OrgMember {
  id: Id
  orgId: Id
  userId: Id
  role: OrgRole
  createdAt: ISODate
}

// ---------------------------------------------------------------------------
// Teams & players
// ---------------------------------------------------------------------------

export interface Team {
  id: Id
  orgId: Id
  name: string
  shortName: string
  /** Accent color used for UI chips/avatars. */
  color: string
  homeVenue?: string
  createdAt: ISODate
}

export type PlayerRole = 'batter' | 'bowler' | 'all-rounder' | 'wicket-keeper'

export interface Player {
  id: Id
  orgId: Id
  name: string
  role: PlayerRole
  battingStyle?: 'right-hand' | 'left-hand'
  bowlingStyle?: string
  /** Minor players carry a private profile by default. */
  isMinor: boolean
  profilePrivate: boolean
  email?: string
  phone?: string
  createdAt: ISODate
}

export interface TeamPlayer {
  id: Id
  teamId: Id
  playerId: Id
  isCaptain: boolean
  isKeeper: boolean
  /** Guest players are not registered squad members. */
  isGuest: boolean
  squadNumber?: number
  joinedAt: ISODate
}

// ---------------------------------------------------------------------------
// Matches & scoring
// ---------------------------------------------------------------------------

export type MatchStatus =
  'upcoming' | 'live' | 'completed' | 'abandoned' | 'no-result'

export type MatchFormat = 'T10' | 'T20' | 'ODI' | 'CUSTOM'

export interface Match {
  id: Id
  orgId: Id
  tournamentId?: Id
  teamAId: Id
  teamBId: Id
  venue: string
  city?: string
  startsAt: ISODate
  status: MatchStatus
  format: MatchFormat
  /** Maximum overs per innings for limited-overs play; null for unlimited. */
  oversLimit: number | null
  tossWinnerTeamId?: Id
  tossDecision?: 'bat' | 'bowl'
  /** Scorer assigned to the match; absent means "no scorer". */
  scorerUserId?: Id
  createdAt: ISODate
}

export interface MatchPlayer {
  id: Id
  matchId: Id
  teamId: Id
  playerId: Id
  isCaptain: boolean
  isKeeper: boolean
  isStartingXI: boolean
  battingOrder?: number
}

export interface Innings {
  id: Id
  matchId: Id
  teamId: Id
  /** 1 for the first innings batted, 2 for the chase. */
  battingOrder: number
  createdAt: ISODate
}

export type ExtraType = 'wide' | 'no-ball' | 'bye' | 'leg-bye' | 'penalty'

export type WicketKind =
  | 'bowled'
  | 'caught'
  | 'run-out'
  | 'lbw'
  | 'stumped'
  | 'hit-wicket'
  | 'caught-behind'

export interface BallEvent {
  id: Id
  inningsId: Id
  /** 1-indexed over number. */
  over: number
  /** 1-6 within the over, counting only legal deliveries. */
  ballInOver: number
  strikerId: Id
  nonStrikerId: Id
  bowlerId: Id
  runsOffBat: number
  extraType?: ExtraType
  extraRuns: number
  totalRuns: number
  isWicket: boolean
  wicketKind?: WicketKind
  dismissedPlayerId?: Id
  isFreeHit: boolean
  /** Undo marks an event voided instead of deleting it. */
  isVoided: boolean
  recordedAt: ISODate
  recordedByUserId?: Id
  commentary?: string
}

export type MatchEventType =
  | 'match-start'
  | 'innings-start'
  | 'innings-end'
  | 'drink'
  | 'strategy'
  | 'rain-break'
  | 'note'

export interface MatchEvent {
  id: Id
  matchId: Id
  type: MatchEventType
  message: string
  createdAt: ISODate
  createdByUserId?: Id
}

// ---------------------------------------------------------------------------
// Tournaments
// ---------------------------------------------------------------------------

export interface Tournament {
  id: Id
  orgId: Id
  name: string
  format: MatchFormat
  teamIds: Id[]
  venue?: string
  startDate?: ISODate
  endDate?: ISODate
  pointsPerWin: number
  pointsPerTie: number
  createdAt: ISODate
}

export interface TournamentPoints {
  tournamentId: Id
  teamId: Id
  played: number
  won: number
  lost: number
  tied: number
  noResult: number
  points: number
  netRunRate: number
}
