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
  /** Uploaded team photo, stored as a data URL in the demo store. */
  photoUrl?: string
  /** Archives are hidden from lists by default; restore reverses it. */
  isArchived?: boolean
  archivedAt?: ISODate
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
  /** Uploaded player photo, stored as a data URL in the demo store. */
  photoUrl?: string
  /**
   * Expected return-from-injury date (ISO-8601). When this instant is in the
   * past the player is due back, which the dashboard surfaces as an attention
   * item.
   */
  injuryReturnDate?: ISODate
  /** Archives are hidden from lists by default; restore reverses it. */
  isArchived?: boolean
  archivedAt?: ISODate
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
  /**
   * Tournament stage label for matches inside a tournament, e.g. "League" or
   * "Semifinal". Absent for friendlies.
   */
  stage?: string
  /** Player of the match, set for decided completed matches. */
  playerOfMatchId?: Id
  /** Archives are hidden from lists by default; restore reverses it. */
  isArchived?: boolean
  archivedAt?: ISODate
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
  /**
   * Delivery sync state. Seeded deliveries are synced; a live scorer that lost
   * connectivity leaves recent balls "pending" or "offline", which the dashboard
   * surfaces as unsynced balls and an "Offline" scoring state.
   */
  syncState?: 'synced' | 'pending' | 'offline'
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
  /** Archives are hidden from lists by default; restore reverses it. */
  isArchived?: boolean
  archivedAt?: ISODate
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

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

/**
 * The four notification kinds surfaced by the bell. Everything else is a
 * plain activity-log entry.
 */
export type NotificationType =
  'match-started' | 'result-published' | 'claim-requested' | 'scorer-assigned'

/** Entity a notification links to; drives the bell's navigation target. */
export type NotificationEntity =
  'match' | 'team' | 'player' | 'tournament' | 'claim'

export interface Notification {
  id: Id
  orgId: Id
  type: NotificationType
  title: string
  body: string
  entityType: NotificationEntity
  entityId?: Id
  /** User whose action triggered the notification, when applicable. */
  actorUserId?: Id
  createdAt: ISODate
  /** Null/absent means unread; the bell counts these. */
  readAt?: ISODate
}

// ---------------------------------------------------------------------------
// Squad claims
// ---------------------------------------------------------------------------

export type ClaimStatus = 'pending' | 'approved' | 'declined'

/**
 * A request by a player to join a squad they are not registered with.
 * Admins approve or decline from the notification bell; approving creates a
 * {@link TeamPlayer} registration.
 */
export interface SquadClaim {
  id: Id
  orgId: Id
  playerId: Id
  teamId: Id
  status: ClaimStatus
  message?: string
  createdAt: ISODate
  decidedAt?: ISODate
  decidedByUserId?: Id
  decisionNote?: string
}

// ---------------------------------------------------------------------------
// Activity log
// ---------------------------------------------------------------------------

/**
 * Every meaningful mutation is recorded here so the activity page can show
 * actor, action, entity and time. Actions are dotted strings grouped by the
 * entity they touch.
 */
export type ActivityEntityType =
  'match' | 'team' | 'player' | 'tournament' | 'claim' | 'scorer' | 'settings'

export interface ActivityLogEntry {
  id: Id
  orgId: Id
  /** User who performed the action; absent for system-generated entries. */
  actorUserId?: Id
  /** Dotted action key, e.g. "team.created", "match.archived". */
  action: string
  entityType: ActivityEntityType
  entityId?: Id
  /** Denormalised label so the log stays readable after an entity changes. */
  entityLabel?: string
  createdAt: ISODate
}
