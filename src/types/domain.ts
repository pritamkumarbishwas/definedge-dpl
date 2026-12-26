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
// Venues
// ---------------------------------------------------------------------------

/** A physical ground matches can be scheduled at. */
export interface Venue {
  id: Id
  orgId: Id
  name: string
  city?: string
  /** Archives are hidden from lists by default; restore reverses it. */
  isArchived?: boolean
  archivedAt?: ISODate
  createdAt: ISODate
}

// ---------------------------------------------------------------------------
// Matches & scoring
// ---------------------------------------------------------------------------

/**
 * Lifecycle states. Display labels: "Scheduled", "Toss done", "Live",
 * "Innings break", "Completed", "Abandoned", "Cancelled". Washouts now live in
 * {@link ResultType} ("no-result") rather than in the status union.
 */
export type MatchStatus =
  | 'scheduled'
  | 'toss-done'
  | 'live'
  | 'innings-break'
  | 'completed'
  | 'abandoned'
  | 'cancelled'

export type MatchFormat = 'T10' | 'T20' | 'ODI' | 'TEST' | 'CUSTOM'

/** Tournament stage; "Friendly" for non-tournament matches. */
export type MatchStage =
  'League' | 'Group' | 'Quarter-final' | 'Semi-final' | 'Final' | 'Friendly'

/** How a finished match was decided. */
export type ResultType =
  | 'won-runs'
  | 'won-wickets'
  | 'won-innings'
  | 'tie'
  | 'super-over'
  | 'draw'
  | 'no-result'

export interface Match {
  id: Id
  orgId: Id
  /** Fixture number, e.g. within a tournament; optional. */
  matchNumber?: number
  tournamentId?: Id
  stage?: MatchStage
  /** Free-text round label, e.g. "Round 2" or "Qualifier". */
  round?: string
  teamAId: Id
  teamBId: Id
  venueId: Id
  /** Free-text pitch report; max 200 characters. */
  pitchNotes?: string
  /** Match day, YYYY-MM-DD. */
  date: string
  /** Start time HH:MM (24h), interpreted in {@link timezone}. */
  startTime: string
  /** IANA timezone the date/startTime are interpreted in. */
  timezone: string
  format: MatchFormat
  /** Overs per innings; null means unlimited (Test). */
  oversPerInnings: number | null
  /** Deliveries per over (1-10); overs notation derives from it. */
  ballsPerOver: number
  /** Bowler quota in overs; defaults to ceil(oversPerInnings / 5). */
  maxOversPerBowler?: number
  /** Powerplay window length in overs. */
  powerplayOvers?: number
  /** 1 for a single-innings match, 2 for a chase. */
  inningsPerSide: 1 | 2
  dlsEnabled: boolean
  superOverEnabled: boolean
  /** A no-ball renders the next delivery a free hit (default true). */
  freeHitOnNoBall: boolean
  /** A wide is re-bowled and does not consume an over slot (default true). */
  wideBallReBowl: boolean
  tossWinnerTeamId?: Id
  tossDecision?: 'bat' | 'bowl'
  umpire1Id?: Id
  umpire2Id?: Id
  thirdUmpireId?: Id
  matchRefereeId?: Id
  /** One to three users assigned as match scorers. */
  scorerUserIds: Id[]
  visibility: 'public' | 'private'
  /** Auto-generated public URL slug, e.g. "falcons-vs-titans-24-dec". */
  publicSlug: string
  /** Followers are notified when the result is published. */
  notifyFollowers: boolean
  status: MatchStatus
  /** Required when the match ends as abandoned (or cancelled). */
  abandonReason?: string
  // --- Result block (derived on completion, editable, published) ---
  resultType?: ResultType
  /** Winning margin: runs, wickets or innings depending on resultType. */
  resultMargin?: number
  winnerTeamId?: Id
  /** Auto-generated on completion; editable before publishing. */
  resultText?: string
  playerOfMatchId?: Id
  notes?: string
  /** Set when the result was published (notifications sent). */
  resultPublishedAt?: ISODate
  // --- Draft & archive ---
  /** Draft matches are wizard work-in-progress; only the Drafts tab shows them. */
  isDraft: boolean
  /** Archives are hidden from lists by default; restore reverses it. */
  isArchived?: boolean
  archivedAt?: ISODate
  createdBy?: Id
  createdAt: ISODate
  updatedAt: ISODate
  /** Derived from date + startTime + timezone; drives sorting and windows. */
  startsAt: ISODate
}

export interface MatchPlayer {
  id: Id
  matchId: Id
  teamId: Id
  playerId: Id
  isCaptain: boolean
  isKeeper: boolean
  /** "xi" rows carry the battingOrder 1-11; "substitute" rows are the bench. */
  role: 'xi' | 'substitute'
  battingOrder?: number
}

export interface Innings {
  id: Id
  matchId: Id
  teamId: Id
  /** 1 first batting side, 2 the chase; 3/4 are the super-over pair. */
  battingOrder: number
  /** Super-over innings are recorded separately from the main innings. */
  kind: 'innings' | 'super-over'
  /** DLS-adjusted chase target; overrides "first innings total + 1". */
  revisedTargetRuns?: number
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
  /** 1..ballsPerOver within the over, counting only counted deliveries. */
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
  /** Fielder credited on the dismissal (catches, stumpings, run-outs). */
  fielderId?: Id
  /**
   * Manually chosen new batter following this wicket. When absent, progression
   * falls back to the retire queue, then to batting order.
   */
  nextBatterId?: Id
  isFreeHit: boolean
  /** Undo marks an event voided instead of deleting it. */
  isVoided: boolean
  voidedAt?: ISODate
  voidedByUserId?: Id
  voidReason?: string
  /** Ball-correction audit metadata, written by scoring.editBall. */
  editedAt?: ISODate
  editedByUserId?: Id
  editNote?: string
  /**
   * Delivery sync state. Seeded deliveries are synced; a live scorer that lost
   * connectivity leaves recent balls "pending" or "offline", which the console
   * surfaces as an Offline banner and the dashboard as unsynced balls.
   */
  syncState?: 'synced' | 'pending' | 'offline'
  recordedAt: ISODate
  recordedByUserId?: Id
  commentary?: string
}

/**
 * Timeline and scoring-replay annotations. Swap-strike, retire and
 * retire-return events change who is at the crease between deliveries, so the
 * progression replay interleaves them with ball events by timestamp.
 */
export type MatchEventType =
  | 'match-start'
  | 'innings-start'
  | 'innings-end'
  | 'toss'
  | 'swap-strike'
  | 'retire'
  | 'retire-return'
  | 'interruption'
  | 'review'
  | 'drink'
  | 'strategy'
  | 'rain-break'
  | 'result-published'
  | 'note'

/** Loose, convention-typed payload for {@link MatchEvent}. */
export interface MatchEventPayload {
  playerId?: Id
  returns?: boolean
  reason?: string
  revisedTargetRuns?: number
  teamId?: Id
  outcome?: 'upheld' | 'changed'
  winnerTeamId?: Id
  decision?: 'bat' | 'bowl'
}

export interface MatchEvent {
  id: Id
  matchId: Id
  /** Set for innings-scoped actions (swap, retire, review, interruption). */
  inningsId?: Id
  type: MatchEventType
  message: string
  payload?: MatchEventPayload
  createdAt: ISODate
  createdByUserId?: Id
}

// ---------------------------------------------------------------------------
// Match audit trail
// ---------------------------------------------------------------------------

/** Kinds of entries the per-match Audit tab lists. */
export type MatchAuditKind =
  | 'match-created'
  | 'match-edited'
  | 'ball-recorded'
  | 'ball-voided'
  | 'ball-edited'
  | 'status-changed'
  | 'toss-recorded'
  | 'interruption'
  | 'result-published'
  | 'scorer-assigned'

export interface MatchAuditEntry {
  id: Id
  orgId: Id
  matchId: Id
  kind: MatchAuditKind
  /** One-line human summary, e.g. "Voided ball 14.3 — overturned by referee". */
  summary: string
  /** Optional before → after detail text. */
  detail?: string
  at: ISODate
  byUserId?: Id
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
