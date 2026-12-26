import type {
  ActivityLogEntry,
  BallEvent,
  Innings,
  Match,
  MatchEvent,
  MatchPlayer,
  MatchStatus,
  Notification,
  OrgMember,
  Organization,
  Player,
  SquadClaim,
  Team,
  TeamPlayer,
  Tournament,
  TournamentPoints,
  User,
} from '@/types/domain'
import { simulateInnings } from './innings'
import { createRng, pick, type Rng } from './prng'

const CREATED_AT = '2026-01-05T09:00:00.000Z'

export interface SeedData {
  organization: Organization
  users: User[]
  orgMembers: OrgMember[]
  teams: Team[]
  players: Player[]
  teamPlayers: TeamPlayer[]
  matches: Match[]
  matchPlayers: MatchPlayer[]
  innings: Innings[]
  ballEvents: BallEvent[]
  matchEvents: MatchEvent[]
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

function makeName(rng: Rng): string {
  return `${pick(rng, FIRST_NAMES)} ${pick(rng, LAST_NAMES)}`
}

function makeEmail(name: string): string {
  const [first, last] = name.toLowerCase().split(' ')
  return `${first}.${last}@crickethub.demo`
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
}

interface MatchDef {
  id: string
  teamAId: string
  teamBId: string
  venue: string
  startsAt: string
  status: MatchStatus
  tournamentId?: string
  scorerUserId?: string
  tossWinnerTeamId?: string
  tossDecision?: 'bat' | 'bowl'
  /** Tournament stage label, e.g. "League"; absent for friendlies. */
  stage?: string
  hasXI: boolean
  innings: InningsSpec[]
  events?: Array<{ type: MatchEvent['type']; message: string }>
}

const MATCH_DEFS: MatchDef[] = [
  {
    id: 'match-m1',
    teamAId: FALCONS,
    teamBId: TITANS,
    venue: 'Greenfield Stadium',
    startsAt: '2026-12-24T09:30:00.000Z',
    status: 'live',
    tournamentId: 'tournament-winter-cup',
    stage: 'League',
    scorerUserId: 'user-meera',
    tossWinnerTeamId: TITANS,
    tossDecision: 'bat',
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
    venue: 'Riverside Ground',
    startsAt: '2026-12-25T09:30:00.000Z',
    status: 'live',
    scorerUserId: 'user-kabir',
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
    venue: 'Greenfield Stadium',
    startsAt: '2026-12-10T09:30:00.000Z',
    status: 'completed',
    scorerUserId: 'user-ananya',
    tossWinnerTeamId: EAGLES,
    tossDecision: 'bat',
    hasXI: true,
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
    venue: 'Riverside Ground',
    startsAt: '2026-12-12T09:30:00.000Z',
    status: 'no-result',
    scorerUserId: 'user-meera',
    hasXI: true,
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
    venue: 'Greenfield Stadium',
    startsAt: '2026-12-08T09:30:00.000Z',
    status: 'completed',
    tournamentId: 'tournament-winter-cup',
    stage: 'League',
    scorerUserId: 'user-kabir',
    tossWinnerTeamId: LIONS,
    tossDecision: 'bowl',
    hasXI: true,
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
    venue: 'Riverside Ground',
    startsAt: '2026-12-15T09:30:00.000Z',
    status: 'completed',
    scorerUserId: 'user-ananya',
    tossWinnerTeamId: EAGLES,
    tossDecision: 'bat',
    hasXI: true,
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
    venue: 'Greenfield Stadium',
    startsAt: '2026-12-30T09:30:00.000Z',
    status: 'upcoming',
    tournamentId: 'tournament-winter-cup',
    stage: 'League',
    scorerUserId: 'user-meera',
    hasXI: true,
    innings: [],
  },
  {
    id: 'match-u2',
    teamAId: TITANS,
    teamBId: HAWKS,
    venue: 'Riverside Ground',
    startsAt: '2026-12-27T09:30:00.000Z',
    status: 'upcoming',
    hasXI: false,
    innings: [],
  },
  {
    id: 'match-u3',
    teamAId: FALCONS,
    teamBId: EAGLES,
    venue: 'Greenfield Stadium',
    startsAt: '2027-01-06T09:30:00.000Z',
    status: 'upcoming',
    hasXI: true,
    innings: [],
  },
]

/**
 * Player of the match: the top run-scorer from the winning side, derived from
 * the simulated deliveries so the value is computed rather than hard-coded.
 * Returns undefined for ties and matches without two innings.
 */
function computePlayerOfMatch(
  def: MatchDef,
  matchBallEvents: BallEvent[],
  playerIdsByTeam: Map<string, string[]>,
): string | undefined {
  if (def.status !== 'completed' || def.innings.length < 2) return undefined
  const first = def.innings[0]
  const second = def.innings[1]
  if (!first || !second || second.runs === first.runs) return undefined

  const winnerTeamId =
    second.runs > first.runs ? second.battingTeamId : first.battingTeamId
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

  for (const def of MATCH_DEFS) {
    const match: Match = {
      id: def.id,
      orgId: organization.id,
      tournamentId: def.tournamentId,
      teamAId: def.teamAId,
      teamBId: def.teamBId,
      venue: def.venue,
      startsAt: def.startsAt,
      status: def.status,
      format: 'T20',
      oversLimit: 20,
      tossWinnerTeamId: def.tossWinnerTeamId,
      tossDecision: def.tossDecision,
      scorerUserId: def.scorerUserId,
      stage: def.stage,
      createdAt: CREATED_AT,
    }
    matches.push(match)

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
            isStartingXI: true,
            battingOrder: index + 1,
          })
        })
      }
    }

    for (const spec of def.innings) {
      const inningsId = `${def.id}-innings-${spec.order}`
      innings.push({
        id: inningsId,
        matchId: def.id,
        teamId: spec.battingTeamId,
        battingOrder: spec.order,
        createdAt: def.startsAt,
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
          maxOversPerBowler: 4,
          seed: spec.seed,
          recordedAt: def.startsAt,
          recordedByUserId: def.scorerUserId,
        }),
      )
    }

    const matchEventsForMatch = ballEvents.filter((event) =>
      event.inningsId.startsWith(`${def.id}-innings-`),
    )

    const potm = computePlayerOfMatch(def, matchEventsForMatch, playerIdsByTeam)
    if (potm) match.playerOfMatchId = potm

    // Seed a few offline deliveries on the live chase so the dashboard can show
    // an "Offline" scoring state and an unsynced-balls attention item.
    if (def.id === 'match-m1') {
      const chase = matchEventsForMatch.filter((event) =>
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
        createdAt: def.startsAt,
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

  const teamName = (id: string): string =>
    teams.find((team) => team.id === id)?.name ?? id
  const userName = (id: string): string =>
    users.find((user) => user.id === id)?.name ?? id
  const playerName = (id: string): string =>
    players.find((player) => player.id === id)?.name ?? id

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
    matches,
    matchPlayers,
    innings,
    ballEvents,
    matchEvents,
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

  for (const def of MATCH_DEFS) {
    const match = matches.find((m) => m.id === def.id)
    if (!match) continue
    const label = `${teamName(def.teamAId)} v ${teamName(def.teamBId)}`

    addActivity({
      actorUserId: ADMIN_ID,
      action: 'match.created',
      entityType: 'match',
      entityId: def.id,
      entityLabel: label,
      createdAt: CREATED_AT,
    })

    if (def.scorerUserId) {
      const scorerName = userName(def.scorerUserId)
      addActivity({
        actorUserId: ADMIN_ID,
        action: 'scorer.assigned',
        entityType: 'scorer',
        entityId: def.scorerUserId,
        entityLabel: `${scorerName} — ${label}`,
        createdAt: CREATED_AT,
      })
      addNotification({
        type: 'scorer-assigned',
        title: 'Scorer assigned',
        body: `${scorerName} was assigned to ${label}.`,
        entityType: 'match',
        entityId: def.id,
        actorUserId: ADMIN_ID,
        createdAt: CREATED_AT,
      })
    }

    if (def.status === 'live') {
      addActivity({
        actorUserId: def.scorerUserId ?? ADMIN_ID,
        action: 'match.started',
        entityType: 'match',
        entityId: def.id,
        entityLabel: label,
        createdAt: def.startsAt,
      })
      addNotification({
        type: 'match-started',
        title: 'Match started',
        body: `${label} is now live at ${def.venue}.`,
        entityType: 'match',
        entityId: def.id,
        actorUserId: def.scorerUserId ?? ADMIN_ID,
        createdAt: def.startsAt,
      })
    }

    if (def.status === 'completed' && def.innings.length >= 2) {
      const [first, second] = def.innings
      const resultText = seededResultText(first, second, teamName)
      const endedAt = new Date(
        Date.parse(def.startsAt) + 3 * 60 * 60 * 1000,
      ).toISOString()
      addActivity({
        actorUserId: def.scorerUserId ?? ADMIN_ID,
        action: 'match.updated',
        entityType: 'match',
        entityId: def.id,
        entityLabel: `${label} — result published`,
        createdAt: endedAt,
      })
      addNotification({
        type: 'result-published',
        title: 'Result published',
        body: `${label}: ${resultText}.`,
        entityType: 'match',
        entityId: def.id,
        actorUserId: def.scorerUserId ?? ADMIN_ID,
        createdAt: endedAt,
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

function seededResultText(
  first: { battingTeamId: string; runs: number; wickets: number },
  second: { battingTeamId: string; runs: number; wickets: number },
  teamName: (teamId: string) => string,
): string {
  if (second.runs > first.runs) {
    const wicketsInHand = Math.max(0, 10 - second.wickets)
    const unit = wicketsInHand === 1 ? 'wicket' : 'wickets'
    return `${teamName(second.battingTeamId)} won by ${wicketsInHand} ${unit}`
  }
  if (first.runs > second.runs) {
    const margin = first.runs - second.runs
    return `${teamName(first.battingTeamId)} won by ${margin} ${margin === 1 ? 'run' : 'runs'}`
  }
  return 'match tied'
}
