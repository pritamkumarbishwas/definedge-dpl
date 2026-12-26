import type {
  ActivityLogEntry,
  BallEvent,
  Innings,
  Match,
  MatchAuditEntry,
  MatchAuditKind,
  MatchEvent,
  MatchPlayer,
  MatchStage,
  MatchStatus,
  Notification,
  OrgMember,
  Organization,
  Player,
  ResultType,
  SquadClaim,
  Team,
  TeamPlayer,
  Tournament,
  TournamentPoints,
  User,
  Venue,
} from '@/types/domain'
import { zonedWallTimeToIso } from '@/lib/date'
import { simulateInnings } from './innings'
import { createRng, pick, type Rng } from './prng'

const CREATED_AT = '2026-01-05T09:00:00.000Z'
/** Org display timezone; every fixture wall-clock is interpreted in it. */
const TIMEZONE = 'Asia/Kolkata'

export interface SeedData {
  organization: Organization
  users: User[]
  orgMembers: OrgMember[]
  teams: Team[]
  players: Player[]
  teamPlayers: TeamPlayer[]
  venues: Venue[]
  matches: Match[]
  matchPlayers: MatchPlayer[]
  innings: Innings[]
  ballEvents: BallEvent[]
  matchEvents: MatchEvent[]
  matchAudit: MatchAuditEntry[]
  tournaments: Tournament[]
  tournamentPoints: TournamentPoints[]
  notifications: Notification[]
  squadClaims: SquadClaim[]
  activityLog: ActivityLogEntry[]
}

const FALCONS = 'team-falcons'
const TITANS = 'team-titans'
const LIONS = 'team-lions'
const HAWKS = 'team-hawks'
const EAGLES = 'team-eagles'

const TEAM_DEFS = [
  {
    id: FALCONS,
    slug: 'falcons',
    name: 'Falcons CC',
    shortName: 'FLC',
    color: '#2563eb',
    homeVenue: 'Greenfield Stadium',
  },
  {
    id: TITANS,
    slug: 'titans',
    name: 'Titans CC',
    shortName: 'TTN',
    color: '#dc2626',
    homeVenue: 'Riverside Ground',
  },
  {
    id: LIONS,
    slug: 'lions',
    name: 'Lions CC',
    shortName: 'LNS',
    color: '#d97706',
    homeVenue: 'Greenfield Stadium',
  },
  {
    id: HAWKS,
    slug: 'hawks',
    name: 'Hawks CC',
    shortName: 'HWK',
    color: '#7c3aed',
    homeVenue: 'Riverside Ground',
  },
  {
    id: EAGLES,
    slug: 'eagles',
    name: 'Eagles CC',
    shortName: 'EGL',
    color: '#0d9488',
    homeVenue: 'Greenfield Stadium',
  },
] as const

const VENUE_DEFS = [
  {
    id: 'venue-greenfield',
    name: 'Greenfield Stadium',
    city: 'Metro City',
  },
  {
    id: 'venue-riverside',
    name: 'Riverside Ground',
    city: 'Riverside',
  },
] as const

const USER_DEFS = [
  { id: 'user-priya', name: 'Priya Nair', role: 'admin' },
  { id: 'user-arjun', name: 'Arjun Mehta', role: 'captain' },
  { id: 'user-sanya', name: 'Sanya Kapoor', role: 'captain' },
  { id: 'user-rohan', name: 'Rohan Iyer', role: 'captain' },
  { id: 'user-nisha', name: 'Nisha Rao', role: 'captain' },
  { id: 'user-dev', name: 'Dev Pillai', role: 'captain' },
  { id: 'user-meera', name: 'Meera Joshi', role: 'scorer' },
  { id: 'user-kabir', name: 'Kabir Singh', role: 'scorer' },
  { id: 'user-ananya', name: 'Ananya Desai', role: 'scorer' },
  { id: 'user-vikram', name: 'Vikram Bose', role: 'viewer' },
  { id: 'user-tara', name: 'Tara Malhotra', role: 'viewer' },
  { id: 'user-rehan', name: 'Rehan Ahmed', role: 'viewer' },
] as const

const FIRST_NAMES = [
  'Aarav',
  'Ishaan',
  'Meera',
  'Kabir',
  'Ananya',
  'Rohan',
  'Priya',
  'Vikram',
  'Nisha',
  'Arjun',
  'Sanya',
  'Dev',
  'Tara',
  'Rehan',
  'Aisha',
  'Karan',
  'Omar',
  'Fatima',
  'Sameer',
  'Zara',
  'Ravi',
  'Nina',
  'Aditya',
  'Leela',
  'Marcus',
  'Chloe',
  'Daniel',
  'Finn',
  'Noor',
  'Elena',
]

const LAST_NAMES = [
  'Nair',
  'Sharma',
  'Patel',
  'Khan',
  'Singh',
  'Iyer',
  'Reddy',
  'Mehta',
  'Joshi',
  'Chen',
  'Okafor',
  'Silva',
  'Gomes',
  'Fernandes',
  'Kapoor',
  'Bose',
]

const BATTING_STYLES = ['right-hand', 'left-hand'] as const
const BOWLING_STYLES = [
  'right-arm medium',
  'right-arm off-break',
  'left-arm orthodox',
  'right-arm fast',
] as const

/**
 * Seeded injury return dates so the dashboard's "due back" attention item is
 * non-zero. Two dates are in the past relative to the demo's December 2026
 * reference (return due / overdue); one is in the future.
 */
const INJURY_RETURN_DATES: Record<string, string> = {
  'player-falcons-3': '2026-12-20T00:00:00.000Z',
  'player-lions-5': '2026-12-22T00:00:00.000Z',
  'player-titans-7': '2027-01-05T00:00:00.000Z',
}

const MONTHS = [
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

function makeName(rng: Rng): string {
  return `${pick(rng, FIRST_NAMES)} ${pick(rng, LAST_NAMES)}`
}

function makeEmail(name: string): string {
  const [first, last] = name.toLowerCase().split(' ')
  return `${first}.${last}@crickethub.demo`
}

/** Public URL slug, e.g. "falcons-vs-titans-24-dec". */
function makePublicSlug(
  teamASlug: string,
  teamBSlug: string,
  date: string,
): string {
  const [, month, day] = date.split('-')
  const monthName = MONTHS[Number(month) - 1] ?? 'xxx'
  return `${teamASlug}-vs-${teamBSlug}-${day}-${monthName}`
}

function minutesAfter(iso: string, minutes: number): string {
  return new Date(Date.parse(iso) + minutes * 60_000).toISOString()
}

interface InningsSpec {
  battingTeamId: string
  bowlingTeamId: string
  order: number
  runs: number
  wickets: number
  legalBalls: number
  extras: number
  seed: number
  /** Super-over innings are recorded separately from the main innings. */
  kind?: 'innings' | 'super-over'
}

interface MatchDef {
  id: string
  teamAId: string
  teamBId: string
  venueId: string
  /** Match day, YYYY-MM-DD, interpreted in TIMEZONE. */
  date: string
  /** 24h start time, HH:MM. */
  startTime: string
  status: MatchStatus
  tournamentId?: string
  matchNumber?: number
  stage?: MatchStage
  scorerUserIds?: string[]
  tossWinnerTeamId?: string
  tossDecision?: 'bat' | 'bowl'
  umpire1Id?: string
  umpire2Id?: string
  pitchNotes?: string
  hasXI: boolean
  isDraft?: boolean
  abandonReason?: string
  result?: {
    resultType: ResultType
    winnerTeamId?: string
    resultMargin?: number
    resultText?: string
  }
  innings: InningsSpec[]
  events?: Array<{ type: MatchEvent['type']; message: string }>
}

const MATCH_DEFS: MatchDef[] = [
  {
    id: 'match-m1',
    teamAId: FALCONS,
    teamBId: TITANS,
    venueId: 'venue-greenfield',
    date: '2026-12-24',
    startTime: '15:00',
    status: 'live',
    tournamentId: 'tournament-winter-cup',
    matchNumber: 1,
    stage: 'League',
    scorerUserIds: ['user-meera'],
    tossWinnerTeamId: TITANS,
    tossDecision: 'bat',
    umpire1Id: 'user-vikram',
    umpire2Id: 'user-tara',
    pitchNotes: 'True bounce with slight seam movement under lights.',
    hasXI: true,
    innings: [
      {
        battingTeamId: TITANS,
        bowlingTeamId: FALCONS,
        order: 1,
        runs: 168,
        wickets: 7,
        legalBalls: 120,
        extras: 5,
        seed: 101,
      },
      {
        battingTeamId: FALCONS,
        bowlingTeamId: TITANS,
        order: 2,
        runs: 142,
        wickets: 4,
        legalBalls: 98,
        extras: 4,
        seed: 102,
      },
    ],
    events: [
      { type: 'note', message: 'Falcons need 27 runs off 22 balls to win.' },
    ],
  },
  {
    id: 'match-m2',
    teamAId: LIONS,
    teamBId: HAWKS,
    venueId: 'venue-riverside',
    date: '2026-12-25',
    startTime: '15:00',
    status: 'live',
    stage: 'Friendly',
    scorerUserIds: ['user-kabir'],
    tossWinnerTeamId: LIONS,
    tossDecision: 'bat',
    hasXI: true,
    innings: [
      {
        battingTeamId: LIONS,
        bowlingTeamId: HAWKS,
        order: 1,
        runs: 156,
        wickets: 6,
        legalBalls: 120,
        extras: 4,
        seed: 201,
      },
      {
        battingTeamId: HAWKS,
        bowlingTeamId: LIONS,
        order: 2,
        runs: 88,
        wickets: 2,
        legalBalls: 69,
        extras: 3,
        seed: 202,
      },
    ],
  },
  {
    id: 'match-c1',
    teamAId: EAGLES,
    teamBId: FALCONS,
    venueId: 'venue-greenfield',
    date: '2026-12-10',
    startTime: '15:00',
    status: 'completed',
    stage: 'Friendly',
    scorerUserIds: ['user-ananya'],
    tossWinnerTeamId: EAGLES,
    tossDecision: 'bat',
    umpire1Id: 'user-rehan',
    umpire2Id: 'user-vikram',
    pitchNotes: 'Two-paced pitch; good catching conditions.',
    hasXI: true,
    result: {
      resultType: 'super-over',
      winnerTeamId: EAGLES,
      resultMargin: 3,
      resultText: 'Eagles CC won by 3 runs (Super Over)',
    },
    innings: [
      {
        battingTeamId: EAGLES,
        bowlingTeamId: FALCONS,
        order: 1,
        runs: 134,
        wickets: 10,
        legalBalls: 120,
        extras: 6,
        seed: 301,
      },
      {
        battingTeamId: FALCONS,
        bowlingTeamId: EAGLES,
        order: 2,
        runs: 134,
        wickets: 9,
        legalBalls: 120,
        extras: 5,
        seed: 302,
      },
      {
        battingTeamId: EAGLES,
        bowlingTeamId: FALCONS,
        order: 3,
        runs: 12,
        wickets: 1,
        legalBalls: 6,
        extras: 0,
        seed: 303,
        kind: 'super-over',
      },
      {
        battingTeamId: FALCONS,
        bowlingTeamId: EAGLES,
        order: 4,
        runs: 9,
        wickets: 2,
        legalBalls: 6,
        extras: 0,
        seed: 304,
        kind: 'super-over',
      },
    ],
    events: [
      {
        type: 'note',
        message: 'Match tied at 134 — Super Over decided the winner.',
      },
    ],
  },
  {
    id: 'match-c2',
    teamAId: HAWKS,
    teamBId: EAGLES,
    venueId: 'venue-riverside',
    date: '2026-12-12',
    startTime: '15:00',
    status: 'abandoned',
    stage: 'Friendly',
    scorerUserIds: ['user-meera'],
    hasXI: true,
    abandonReason: 'Rain — no balls available to resume play.',
    result: { resultType: 'no-result' },
    innings: [
      {
        battingTeamId: HAWKS,
        bowlingTeamId: EAGLES,
        order: 1,
        runs: 87,
        wickets: 3,
        legalBalls: 72,
        extras: 3,
        seed: 401,
      },
    ],
    events: [
      { type: 'rain-break', message: 'Rain ended the game with no result.' },
    ],
  },
  {
    id: 'match-c3',
    teamAId: TITANS,
    teamBId: LIONS,
    venueId: 'venue-greenfield',
    date: '2026-12-08',
    startTime: '15:00',
    status: 'completed',
    tournamentId: 'tournament-winter-cup',
    matchNumber: 2,
    stage: 'League',
    scorerUserIds: ['user-kabir'],
    tossWinnerTeamId: LIONS,
    tossDecision: 'bowl',
    umpire1Id: 'user-tara',
    umpire2Id: 'user-rehan',
    pitchNotes: 'Dry deck — batting surfaced in the second innings.',
    hasXI: true,
    result: {
      resultType: 'won-runs',
      winnerTeamId: TITANS,
      resultMargin: 15,
      resultText: 'Titans CC won by 15 runs',
    },
    innings: [
      {
        battingTeamId: TITANS,
        bowlingTeamId: LIONS,
        order: 1,
        runs: 145,
        wickets: 8,
        legalBalls: 120,
        extras: 5,
        seed: 501,
      },
      {
        battingTeamId: LIONS,
        bowlingTeamId: TITANS,
        order: 2,
        runs: 130,
        wickets: 10,
        legalBalls: 114,
        extras: 4,
        seed: 502,
      },
    ],
  },
  {
    id: 'match-c4',
    teamAId: LIONS,
    teamBId: EAGLES,
    venueId: 'venue-riverside',
    date: '2026-12-15',
    startTime: '15:00',
    status: 'completed',
    stage: 'Friendly',
    scorerUserIds: ['user-ananya'],
    tossWinnerTeamId: EAGLES,
    tossDecision: 'bat',
    umpire1Id: 'user-vikram',
    hasXI: true,
    result: {
      resultType: 'won-wickets',
      winnerTeamId: LIONS,
      resultMargin: 6,
      resultText: 'Lions CC won by 6 wickets',
    },
    innings: [
      {
        battingTeamId: EAGLES,
        bowlingTeamId: LIONS,
        order: 1,
        runs: 160,
        wickets: 5,
        legalBalls: 120,
        extras: 6,
        seed: 601,
      },
      {
        battingTeamId: LIONS,
        bowlingTeamId: EAGLES,
        order: 2,
        runs: 161,
        wickets: 4,
        legalBalls: 112,
        extras: 5,
        seed: 602,
      },
    ],
  },
  {
    id: 'match-u1',
    teamAId: FALCONS,
    teamBId: LIONS,
    venueId: 'venue-greenfield',
    date: '2026-12-30',
    startTime: '15:00',
    status: 'toss-done',
    tournamentId: 'tournament-winter-cup',
    matchNumber: 3,
    stage: 'League',
    scorerUserIds: ['user-meera'],
    tossWinnerTeamId: FALCONS,
    tossDecision: 'bat',
    hasXI: true,
    innings: [],
  },
  {
    id: 'match-u2',
    teamAId: TITANS,
    teamBId: HAWKS,
    venueId: 'venue-riverside',
    date: '2026-12-27',
    startTime: '15:00',
    status: 'scheduled',
    stage: 'Friendly',
    hasXI: false,
    innings: [],
  },
  {
    id: 'match-u3',
    teamAId: FALCONS,
    teamBId: EAGLES,
    venueId: 'venue-greenfield',
    date: '2027-01-06',
    startTime: '15:00',
    status: 'scheduled',
    stage: 'Friendly',
    hasXI: true,
    innings: [],
  },
  {
    id: 'match-d1',
    teamAId: FALCONS,
    teamBId: HAWKS,
    venueId: 'venue-greenfield',
    date: '2027-01-20',
    startTime: '15:00',
    status: 'scheduled',
    tournamentId: 'tournament-winter-cup',
    matchNumber: 4,
    stage: 'League',
    isDraft: true,
    hasXI: false,
    innings: [],
  },
  {
    id: 'match-d2',
    teamAId: LIONS,
    teamBId: EAGLES,
    venueId: 'venue-riverside',
    date: '2027-01-27',
    startTime: '14:30',
    status: 'scheduled',
    stage: 'Friendly',
    isDraft: true,
    hasXI: false,
    innings: [],
  },
]

/**
 * Winning side for a completed match: the recorded result when present,
 * otherwise derived from the two innings totals. Undefined for ties and
 * matches without two innings.
 */
function resolveWinner(def: MatchDef): string | undefined {
  if (def.result?.winnerTeamId) return def.result.winnerTeamId
  const [first, second] = def.innings
  if (!first || !second || second.runs === first.runs) return undefined
  return second.runs > first.runs ? second.battingTeamId : first.battingTeamId
}

/**
 * Player of the match: the top run-scorer from the winning side, derived from
 * the simulated deliveries so the value is computed rather than hard-coded.
 * Returns undefined for undecided matches.
 */
function computePlayerOfMatch(
  matchBallEvents: BallEvent[],
  winnerTeamId: string | undefined,
  playerIdsByTeam: Map<string, string[]>,
): string | undefined {
  if (!winnerTeamId) return undefined
  const winnerIds = new Set(playerIdsByTeam.get(winnerTeamId) ?? [])

  const runsByPlayer = new Map<string, number>()
  for (const event of matchBallEvents) {
    if (event.isVoided) continue
    runsByPlayer.set(
      event.strikerId,
      (runsByPlayer.get(event.strikerId) ?? 0) + event.runsOffBat,
    )
  }

  let best: { playerId: string; runs: number } | undefined
  for (const [playerId, runs] of runsByPlayer) {
    if (!winnerIds.has(playerId)) continue
    if (!best || runs > best.runs) best = { playerId, runs }
  }
  return best?.playerId
}

export function createSeedData(): SeedData {
  const rng = createRng(0xc0ffee)

  const organization: Organization = {
    id: 'org-metro',
    name: 'Metro Cricket Association',
    slug: 'metro-ca',
    createdAt: CREATED_AT,
  }

  const users: User[] = USER_DEFS.map((def) => ({
    id: def.id,
    orgId: organization.id,
    name: def.name,
    email: makeEmail(def.name),
    createdAt: CREATED_AT,
  }))

  const orgMembers: OrgMember[] = USER_DEFS.map((def, index) => ({
    id: `member-${index + 1}`,
    orgId: organization.id,
    userId: def.id,
    role: def.role,
    createdAt: CREATED_AT,
  }))

  const teams: Team[] = []
  const players: Player[] = []
  const teamPlayers: TeamPlayer[] = []
  const playerIdsByTeam = new Map<string, string[]>()

  for (const def of TEAM_DEFS) {
    teams.push({
      id: def.id,
      orgId: organization.id,
      name: def.name,
      shortName: def.shortName,
      color: def.color,
      homeVenue: def.homeVenue,
      createdAt: CREATED_AT,
    })

    const ids: string[] = []
    for (let p = 0; p < 12; p += 1) {
      const id = `player-${def.slug}-${p + 1}`
      ids.push(id)

      const isMinor = p === 9
      const isGuest = p === 10 || p === 11
      const name = makeName(rng)
      const role =
        p === 1
          ? 'wicket-keeper'
          : p % 3 === 0
            ? 'batter'
            : p % 3 === 1
              ? 'bowler'
              : 'all-rounder'

      players.push({
        id,
        orgId: organization.id,
        name,
        role,
        battingStyle: pick(rng, BATTING_STYLES),
        bowlingStyle: pick(rng, BOWLING_STYLES),
        isMinor,
        profilePrivate: isMinor,
        email: isGuest || isMinor ? undefined : makeEmail(name),
        injuryReturnDate: INJURY_RETURN_DATES[id],
        createdAt: CREATED_AT,
      })

      teamPlayers.push({
        id: `tp-${def.slug}-${p + 1}`,
        teamId: def.id,
        playerId: id,
        isCaptain: p === 0,
        isKeeper: p === 1,
        isGuest,
        squadNumber: isGuest ? undefined : p + 1,
        joinedAt: CREATED_AT,
      })
    }
    playerIdsByTeam.set(def.id, ids)
  }

  const venues: Venue[] = VENUE_DEFS.map((def) => ({
    id: def.id,
    orgId: organization.id,
    name: def.name,
    city: def.city,
    createdAt: CREATED_AT,
  }))

  const teamSlug = (id: string): string =>
    TEAM_DEFS.find((def) => def.id === id)?.slug ?? 'team'
  const teamName = (id: string): string =>
    teams.find((team) => team.id === id)?.name ?? id
  const userName = (id: string): string =>
    users.find((user) => user.id === id)?.name ?? id
  const playerName = (id: string): string =>
    players.find((player) => player.id === id)?.name ?? id

  const tournaments: Tournament[] = [
    {
      id: 'tournament-winter-cup',
      orgId: organization.id,
      name: 'Winter Cup',
      format: 'T20',
      teamIds: [FALCONS, TITANS, LIONS, HAWKS],
      venue: 'Greenfield Stadium',
      startDate: '2026-12-01',
      endDate: '2027-01-10',
      pointsPerWin: 2,
      pointsPerTie: 1,
      createdAt: CREATED_AT,
    },
    {
      // Created but never scheduled — drives the "no fixtures" attention item.
      id: 'tournament-summer-series',
      orgId: organization.id,
      name: 'Summer Series',
      format: 'ODI',
      teamIds: [FALCONS, HAWKS, EAGLES],
      venue: 'Riverside Ground',
      startDate: '2027-02-01',
      endDate: '2027-03-15',
      pointsPerWin: 2,
      pointsPerTie: 1,
      createdAt: CREATED_AT,
    },
  ]

  const matches: Match[] = []
  const matchPlayers: MatchPlayer[] = []
  const innings: Innings[] = []
  const ballEvents: BallEvent[] = []
  const matchEvents: MatchEvent[] = []
  const matchAudit: MatchAuditEntry[] = []

  let auditSeq = 0
  const addAudit = (
    matchId: string,
    kind: MatchAuditKind,
    summary: string,
    at: string,
    byUserId?: string,
    detail?: string,
  ) => {
    auditSeq += 1
    matchAudit.push({
      id: `audit-${matchId}-${auditSeq}`,
      orgId: organization.id,
      matchId,
      kind,
      summary,
      ...(detail ? { detail } : {}),
      at,
      ...(byUserId ? { byUserId } : {}),
    })
  }

  for (const def of MATCH_DEFS) {
    const startsAt = zonedWallTimeToIso(def.date, def.startTime, TIMEZONE)
    const endedAt = minutesAfter(startsAt, 180)
    const tossAt = minutesAfter(startsAt, -30)
    const leadScorer = def.scorerUserIds?.[0] ?? 'user-priya'

    const match: Match = {
      id: def.id,
      orgId: organization.id,
      matchNumber: def.matchNumber,
      tournamentId: def.tournamentId,
      stage: def.stage,
      teamAId: def.teamAId,
      teamBId: def.teamBId,
      venueId: def.venueId,
      pitchNotes: def.pitchNotes,
      date: def.date,
      startTime: def.startTime,
      timezone: TIMEZONE,
      format: 'T20',
      oversPerInnings: 20,
      ballsPerOver: 6,
      maxOversPerBowler: 4,
      powerplayOvers: 6,
      inningsPerSide: 2,
      dlsEnabled: true,
      superOverEnabled: true,
      freeHitOnNoBall: true,
      wideBallReBowl: true,
      tossWinnerTeamId: def.tossWinnerTeamId,
      tossDecision: def.tossDecision,
      umpire1Id: def.umpire1Id,
      umpire2Id: def.umpire2Id,
      scorerUserIds: def.scorerUserIds ?? [],
      visibility: 'private',
      publicSlug: makePublicSlug(
        teamSlug(def.teamAId),
        teamSlug(def.teamBId),
        def.date,
      ),
      notifyFollowers: true,
      status: def.status,
      abandonReason: def.abandonReason,
      resultType: def.result?.resultType,
      resultMargin: def.result?.resultMargin,
      winnerTeamId: def.result?.winnerTeamId,
      resultText: def.result?.resultText,
      isDraft: def.isDraft ?? false,
      createdBy: 'user-priya',
      createdAt: CREATED_AT,
      updatedAt: def.status === 'scheduled' ? CREATED_AT : startsAt,
      startsAt,
    }
    if (match.status === 'completed') {
      match.resultPublishedAt = endedAt
    }
    matches.push(match)

    addAudit(
      def.id,
      'match-created',
      def.isDraft ? 'Draft match created' : 'Match created',
      CREATED_AT,
      'user-priya',
    )
    for (const scorerId of def.scorerUserIds ?? []) {
      addAudit(
        def.id,
        'scorer-assigned',
        `Scorer assigned: ${userName(scorerId)}`,
        CREATED_AT,
        'user-priya',
      )
    }
    if (def.tossWinnerTeamId) {
      addAudit(
        def.id,
        'toss-recorded',
        `Toss: ${teamName(def.tossWinnerTeamId)} elected to ${def.tossDecision}`,
        tossAt,
        leadScorer,
      )
      matchEvents.push({
        id: `me-${def.id}-toss`,
        matchId: def.id,
        type: 'toss',
        message: `${teamName(def.tossWinnerTeamId)} won the toss and elected to ${def.tossDecision}`,
        payload: {
          winnerTeamId: def.tossWinnerTeamId,
          decision: def.tossDecision,
        },
        createdAt: tossAt,
        createdByUserId: leadScorer,
      })
    }
    if (def.status === 'live') {
      addAudit(
        def.id,
        'status-changed',
        'Match moved to live',
        startsAt,
        leadScorer,
      )
      matchEvents.push({
        id: `me-${def.id}-start`,
        matchId: def.id,
        type: 'match-start',
        message: 'Match started',
        createdAt: startsAt,
        createdByUserId: leadScorer,
      })
    }
    if (def.status === 'completed') {
      addAudit(def.id, 'status-changed', 'Match completed', endedAt, leadScorer)
      if (match.resultText) {
        addAudit(
          def.id,
          'result-published',
          `Result published — ${match.resultText}`,
          endedAt,
          leadScorer,
        )
      }
    }
    if (def.status === 'abandoned') {
      addAudit(
        def.id,
        'status-changed',
        `Match abandoned — ${def.abandonReason ?? 'no reason recorded'}`,
        endedAt,
        leadScorer,
      )
    }

    if (def.hasXI) {
      for (const teamId of [def.teamAId, def.teamBId]) {
        const ids = playerIdsByTeam.get(teamId) ?? []
        ids.slice(0, 11).forEach((playerId, index) => {
          matchPlayers.push({
            id: `mp-${def.id}-${teamId}-${index + 1}`,
            matchId: def.id,
            teamId,
            playerId,
            isCaptain: index === 0,
            isKeeper: index === 1,
            role: 'xi',
            battingOrder: index + 1,
          })
        })
        const [substitute] = ids.slice(11)
        if (substitute) {
          matchPlayers.push({
            id: `mp-${def.id}-${teamId}-sub`,
            matchId: def.id,
            teamId,
            playerId: substitute,
            isCaptain: false,
            isKeeper: false,
            role: 'substitute',
          })
        }
      }
    }

    for (const spec of def.innings) {
      const inningsId = `${def.id}-innings-${spec.order}`
      innings.push({
        id: inningsId,
        matchId: def.id,
        teamId: spec.battingTeamId,
        battingOrder: spec.order,
        kind: spec.kind ?? 'innings',
        createdAt: def.status === 'scheduled' ? CREATED_AT : startsAt,
      })

      const battingIds = playerIdsByTeam.get(spec.battingTeamId) ?? []
      const bowlingIds = playerIdsByTeam.get(spec.bowlingTeamId) ?? []

      ballEvents.push(
        ...simulateInnings({
          inningsId,
          battingOrder: battingIds,
          bowlers: bowlingIds.slice(2, 10),
          targetRuns: spec.runs,
          wickets: spec.wickets,
          legalBalls: spec.legalBalls,
          extrasCount: spec.extras,
          maxOversPerBowler: spec.kind === 'super-over' ? 1 : 4,
          seed: spec.seed,
          recordedAt: def.status === 'scheduled' ? CREATED_AT : startsAt,
          recordedByUserId: leadScorer,
        }),
      )
    }

    const matchBallEvents = ballEvents.filter((event) =>
      event.inningsId.startsWith(`${def.id}-innings-`),
    )

    // Seed audit-worthy corrections on the second live match: one voided
    // delivery (a duplicated entry) and one edited delivery (a dot corrected
    // to a single). Both keep the derived scoreline self-consistent.
    if (def.id === 'match-m2') {
      const firstInnings = matchBallEvents.filter(
        (event) => event.inningsId === 'match-m2-innings-1' && !event.isVoided,
      )
      const voidTarget = firstInnings.find(
        (event) =>
          event.runsOffBat === 0 && !event.isWicket && !event.extraType,
      )
      if (voidTarget) {
        const at = minutesAfter(startsAt, 30)
        voidTarget.isVoided = true
        voidTarget.voidedAt = at
        voidTarget.voidedByUserId = 'user-kabir'
        voidTarget.voidReason = 'Duplicated delivery — scorer error'
        addAudit(
          def.id,
          'ball-voided',
          `Voided ball ${voidTarget.over}.${voidTarget.ballInOver} — duplicated delivery`,
          at,
          'user-kabir',
          voidTarget.voidReason,
        )
      }

      const secondInnings = matchBallEvents.filter(
        (event) => event.inningsId === 'match-m2-innings-2' && !event.isVoided,
      )
      const editTargets = secondInnings.filter(
        (event) =>
          event.runsOffBat === 0 && !event.isWicket && !event.extraType,
      )
      const editTarget = editTargets[editTargets.length - 1]
      if (editTarget) {
        const at = minutesAfter(startsAt, 45)
        editTarget.runsOffBat = 1
        editTarget.totalRuns = 1
        editTarget.editedAt = at
        editTarget.editedByUserId = 'user-kabir'
        editTarget.editNote = 'Correction — single instead of dot'
        addAudit(
          def.id,
          'ball-edited',
          `Edited ball ${editTarget.over}.${editTarget.ballInOver} — runs corrected 0 → 1`,
          at,
          'user-kabir',
          editTarget.editNote,
        )
      }
    }

    const potm = computePlayerOfMatch(
      matchBallEvents,
      match.status === 'completed' ? resolveWinner(def) : undefined,
      playerIdsByTeam,
    )
    if (potm) match.playerOfMatchId = potm

    // Seed a few offline deliveries on the live chase so the dashboard can show
    // an "Offline" scoring state and an unsynced-balls attention item.
    if (def.id === 'match-m1') {
      const chase = matchBallEvents.filter((event) =>
        event.inningsId.endsWith('-innings-2'),
      )
      for (const event of chase.slice(-3)) event.syncState = 'offline'
    }

    for (const [index, event] of (def.events ?? []).entries()) {
      matchEvents.push({
        id: `me-${def.id}-${index + 1}`,
        matchId: def.id,
        type: event.type,
        message: event.message,
        createdAt: startsAt,
      })
    }
  }

  const tournamentPoints: TournamentPoints[] = [
    {
      tournamentId: 'tournament-winter-cup',
      teamId: TITANS,
      played: 1,
      won: 1,
      lost: 0,
      tied: 0,
      noResult: 0,
      points: 2,
      netRunRate: 0.42,
    },
    {
      tournamentId: 'tournament-winter-cup',
      teamId: FALCONS,
      played: 0,
      won: 0,
      lost: 0,
      tied: 0,
      noResult: 0,
      points: 0,
      netRunRate: 0,
    },
    {
      tournamentId: 'tournament-winter-cup',
      teamId: LIONS,
      played: 1,
      won: 0,
      lost: 1,
      tied: 0,
      noResult: 0,
      points: 0,
      netRunRate: 0,
    },
    {
      tournamentId: 'tournament-winter-cup',
      teamId: HAWKS,
      played: 0,
      won: 0,
      lost: 0,
      tied: 0,
      noResult: 0,
      points: 0,
      netRunRate: 0,
    },
  ]

  const engagement = buildEngagementData({
    matches,
    teamName,
    userName,
    playerName,
  })

  return {
    organization,
    users,
    orgMembers,
    teams,
    players,
    teamPlayers,
    venues,
    matches,
    matchPlayers,
    innings,
    ballEvents,
    matchEvents,
    matchAudit,
    tournaments,
    tournamentPoints,
    notifications: engagement.notifications,
    squadClaims: engagement.squadClaims,
    activityLog: engagement.activityLog,
  }
}

// ---------------------------------------------------------------------------
// Notifications, squad claims and activity log
// ---------------------------------------------------------------------------

const ADMIN_ID = 'user-priya'

/** Everything seeded before this instant counts as read in the demo. */
const READ_CUTOVER = '2026-12-24T00:00:00.000Z'

function buildEngagementData(input: {
  matches: Match[]
  teamName: (teamId: string) => string
  userName: (userId: string) => string
  playerName: (playerId: string) => string
}): {
  notifications: Notification[]
  squadClaims: SquadClaim[]
  activityLog: ActivityLogEntry[]
} {
  const { matches, teamName, userName, playerName } = input
  const orgId = 'org-metro'
  const notifications: Notification[] = []
  const activityLog: ActivityLogEntry[] = []
  let notificationSeq = 0
  let activitySeq = 0

  function addNotification(
    entry: Omit<Notification, 'id' | 'orgId' | 'readAt'> & {
      readAt?: string
    },
  ): void {
    notificationSeq += 1
    const read =
      'readAt' in entry
        ? entry.readAt
        : entry.createdAt < READ_CUTOVER
          ? entry.createdAt
          : undefined
    notifications.push({
      id: `notif-${notificationSeq}`,
      orgId,
      ...entry,
      ...(read ? { readAt: read } : {}),
    })
  }

  function addActivity(entry: Omit<ActivityLogEntry, 'id' | 'orgId'>): void {
    activitySeq += 1
    activityLog.push({ id: `act-${activitySeq}`, orgId, ...entry })
  }

  for (const def of TEAM_DEFS) {
    addActivity({
      actorUserId: ADMIN_ID,
      action: 'team.created',
      entityType: 'team',
      entityId: def.id,
      entityLabel: def.name,
      createdAt: CREATED_AT,
    })
  }

  addActivity({
    actorUserId: ADMIN_ID,
    action: 'tournament.created',
    entityType: 'tournament',
    entityId: 'tournament-winter-cup',
    entityLabel: 'Winter Cup',
    createdAt: CREATED_AT,
  })

  for (const match of matches) {
    const label = `${teamName(match.teamAId)} v ${teamName(match.teamBId)}`
    const scorerId = match.scorerUserIds[0]

    addActivity({
      actorUserId: ADMIN_ID,
      action: 'match.created',
      entityType: 'match',
      entityId: match.id,
      entityLabel: match.isDraft ? `${label} (draft)` : label,
      createdAt: CREATED_AT,
    })

    if (scorerId) {
      const scorerName = userName(scorerId)
      addActivity({
        actorUserId: ADMIN_ID,
        action: 'scorer.assigned',
        entityType: 'scorer',
        entityId: scorerId,
        entityLabel: `${scorerName} — ${label}`,
        createdAt: CREATED_AT,
      })
      addNotification({
        type: 'scorer-assigned',
        title: 'Scorer assigned',
        body: `${scorerName} was assigned to ${label}.`,
        entityType: 'match',
        entityId: match.id,
        actorUserId: ADMIN_ID,
        createdAt: CREATED_AT,
      })
    }

    if (match.status === 'live') {
      addActivity({
        actorUserId: scorerId ?? ADMIN_ID,
        action: 'match.started',
        entityType: 'match',
        entityId: match.id,
        entityLabel: label,
        createdAt: match.startsAt,
      })
      addNotification({
        type: 'match-started',
        title: 'Match started',
        body: `${label} is now live.`,
        entityType: 'match',
        entityId: match.id,
        actorUserId: scorerId ?? ADMIN_ID,
        createdAt: match.startsAt,
      })
    }

    if (match.status === 'completed' && match.resultText) {
      addActivity({
        actorUserId: scorerId ?? ADMIN_ID,
        action: 'match.updated',
        entityType: 'match',
        entityId: match.id,
        entityLabel: `${label} — result published`,
        createdAt: match.resultPublishedAt ?? match.startsAt,
      })
      addNotification({
        type: 'result-published',
        title: 'Result published',
        body: `${label}: ${match.resultText}.`,
        entityType: 'match',
        entityId: match.id,
        actorUserId: scorerId ?? ADMIN_ID,
        createdAt: match.resultPublishedAt ?? match.startsAt,
      })
    }
  }

  // Squad claims: one pending (drives the unread "claim requested" bell
  // entry) and one declined for history. Approving a claim through the UI is
  // what creates the squad registration.
  const squadClaims: SquadClaim[] = [
    {
      id: 'claim-1',
      orgId,
      playerId: 'player-hawks-6',
      teamId: TITANS,
      status: 'pending',
      message: 'Available for midweek friendlies — happy to travel.',
      createdAt: '2026-12-25T14:00:00.000Z',
    },
    {
      id: 'claim-2',
      orgId,
      playerId: 'player-lions-4',
      teamId: EAGLES,
      status: 'declined',
      message: 'Looking for more senior cricket.',
      createdAt: '2026-12-16T10:30:00.000Z',
      decidedAt: '2026-12-17T09:00:00.000Z',
      decidedByUserId: ADMIN_ID,
      decisionNote: 'Squad is full for the season.',
    },
  ]

  addActivity({
    action: 'claim.requested',
    entityType: 'claim',
    entityId: 'claim-1',
    entityLabel: `${playerName('player-hawks-6')} → ${teamName(TITANS)}`,
    createdAt: '2026-12-25T14:00:00.000Z',
  })
  addNotification({
    type: 'claim-requested',
    title: 'Claim requested',
    body: `${playerName('player-hawks-6')} requested to join ${teamName(TITANS)}. Review the claim to approve or decline.`,
    entityType: 'claim',
    entityId: 'claim-1',
    createdAt: '2026-12-25T14:00:00.000Z',
  })
  addActivity({
    actorUserId: ADMIN_ID,
    action: 'claim.declined',
    entityType: 'claim',
    entityId: 'claim-2',
    entityLabel: `${playerName('player-lions-4')} → ${teamName(EAGLES)}`,
    createdAt: '2026-12-17T09:00:00.000Z',
  })

  return { notifications, squadClaims, activityLog }
}
