import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useForm, type FieldErrors } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router'
import { z } from 'zod'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { RadioGroup } from '@/components/ui/radio-group'
import { Select } from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import { useTimeZone } from '@/features/settings/settings-context'
import { DEFAULT_TIMEZONE, isValidTimeZone, todayInTimeZone } from '@/lib/date'
import { cn } from '@/lib/utils'
import {
  getServices,
  type MatchDetail,
  type MatchDraftInput,
  type VenueInput,
} from '@/services'
import type {
  Match,
  MatchFormat,
  MatchPlayer,
  MatchStage,
  Player,
} from '@/types/domain'

import { SquadPicker } from './squad-picker'
import { emptySquad, toXv, type SquadMap, type TeamSquad } from './squad-utils'

const STEPS = [
  { id: 'fixture', label: 'Fixture' },
  { id: 'venue', label: 'Venue & format' },
  { id: 'rules', label: 'Rules & officials' },
  { id: 'squads', label: 'Squads' },
  { id: 'review', label: 'Review' },
] as const

const STAGES: MatchStage[] = [
  'League',
  'Group',
  'Quarter-final',
  'Semi-final',
  'Final',
  'Friendly',
]

const FORMATS: MatchFormat[] = ['T10', 'T20', 'ODI', 'TEST', 'CUSTOM']

const DEFAULT_OVERS: Record<MatchFormat, string> = {
  T10: '10',
  T20: '20',
  ODI: '50',
  TEST: '',
  CUSTOM: '',
}

const TIMEZONES = [
  DEFAULT_TIMEZONE,
  'UTC',
  'Europe/London',
  'America/New_York',
  'Australia/Sydney',
  'Asia/Dubai',
  'Asia/Singapore',
]

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const TIME_PATTERN = /^\d{2}:\d{2}$/

interface WizardState {
  tournamentId: string
  stage: MatchStage
  round: string
  teamAId: string
  teamBId: string
  date: string
  startTime: string
  timezone: string
  venueId: string
  pitchNotes: string
  format: MatchFormat
  oversPerInnings: string
  ballsPerOver: string
  maxOversPerBowler: string
  powerplayOvers: string
  inningsPerSide: '1' | '2'
  dlsEnabled: boolean
  superOverEnabled: boolean
  freeHitOnNoBall: boolean
  wideBallReBowl: boolean
  notifyFollowers: boolean
  visibility: 'public' | 'private'
  tossWinnerTeamId: string
  tossDecision: 'bat' | 'bowl'
  umpire1Id: string
  umpire2Id: string
  thirdUmpireId: string
  matchRefereeId: string
  scorerUserIds: string[]
  notes: string
  squads: SquadMap
}

type Errors = Record<string, string>

function initialState(timeZone: string): WizardState {
  return {
    tournamentId: '',
    stage: 'Friendly',
    round: '',
    teamAId: '',
    teamBId: '',
    date: todayInTimeZone(timeZone),
    startTime: '09:30',
    timezone: timeZone,
    venueId: '',
    pitchNotes: '',
    format: 'T20',
    oversPerInnings: DEFAULT_OVERS.T20,
    ballsPerOver: '6',
    maxOversPerBowler: '',
    powerplayOvers: '',
    inningsPerSide: '2',
    dlsEnabled: true,
    superOverEnabled: true,
    freeHitOnNoBall: true,
    wideBallReBowl: true,
    notifyFollowers: true,
    visibility: 'private',
    tossWinnerTeamId: '',
    tossDecision: 'bat',
    umpire1Id: '',
    umpire2Id: '',
    thirdUmpireId: '',
    matchRefereeId: '',
    scorerUserIds: [],
    notes: '',
    squads: {},
  }
}

const positiveWholeNumber = (message: string) =>
  z.string().refine((value) => {
    if (value === '') return true
    const parsed = Number(value)
    return Number.isInteger(parsed) && parsed > 0
  }, message)

const teamSquadSchema = z.object({
  xi: z.array(z.string()),
  bench: z.array(z.string()),
  captainId: z.string(),
  keeperId: z.string(),
})

const wizardSchema = z
  .object({
    tournamentId: z.string(),
    stage: z.enum(STAGES as [MatchStage, ...MatchStage[]]),
    round: z.string(),
    teamAId: z.string().min(1, 'Select the first team.'),
    teamBId: z.string().min(1, 'Select the opposing team.'),
    date: z.string().regex(DATE_PATTERN, 'Match date must be YYYY-MM-DD.'),
    startTime: z.string().regex(TIME_PATTERN, 'Start time must be HH:MM.'),
    timezone: z
      .string()
      .refine((value) => isValidTimeZone(value), 'Unknown timezone.'),
    venueId: z.string().min(1, 'Select a venue.'),
    pitchNotes: z.string().max(200, 'Keep pitch notes under 200 characters.'),
    format: z.enum(FORMATS as [MatchFormat, ...MatchFormat[]]),
    oversPerInnings: positiveWholeNumber(
      'Overs must be a positive whole number.',
    ),
    ballsPerOver: z.string().refine((value) => {
      const parsed = Number(value)
      return Number.isInteger(parsed) && parsed >= 4 && parsed <= 10
    }, 'Balls per over must be between 4 and 10.'),
    maxOversPerBowler: positiveWholeNumber('Must be a positive whole number.'),
    powerplayOvers: positiveWholeNumber('Must be a positive whole number.'),
    inningsPerSide: z.enum(['1', '2']),
    dlsEnabled: z.boolean(),
    superOverEnabled: z.boolean(),
    freeHitOnNoBall: z.boolean(),
    wideBallReBowl: z.boolean(),
    notifyFollowers: z.boolean(),
    visibility: z.enum(['public', 'private']),
    tossWinnerTeamId: z.string(),
    tossDecision: z.enum(['bat', 'bowl']),
    umpire1Id: z.string(),
    umpire2Id: z.string(),
    thirdUmpireId: z.string(),
    matchRefereeId: z.string(),
    scorerUserIds: z
      .array(z.string())
      .max(3, 'A match can have at most three scorers.'),
    notes: z.string(),
    squads: z.record(z.string(), teamSquadSchema),
  })
  .superRefine((values, ctx) => {
    if (values.teamAId && values.teamAId === values.teamBId) {
      ctx.addIssue({
        code: 'custom',
        path: ['teamBId'],
        message: 'A match needs two different teams.',
      })
    }
  })

const FIXTURE_FIELDS: Array<keyof WizardState> = [
  'teamAId',
  'teamBId',
  'date',
  'startTime',
  'timezone',
]
const VENUE_FIELDS: Array<keyof WizardState> = [
  'venueId',
  'oversPerInnings',
  'ballsPerOver',
  'maxOversPerBowler',
  'powerplayOvers',
  'pitchNotes',
]
const RULES_FIELDS: Array<keyof WizardState> = ['scorerUserIds']

function flattenFieldErrors(fieldErrors: FieldErrors<WizardState>): Errors {
  const flat: Errors = {}
  const visit = (node: unknown, path: string): void => {
    if (!node || typeof node !== 'object') return
    for (const [key, value] of Object.entries(node)) {
      if (!value || typeof value !== 'object') continue
      const entry = value as { message?: unknown }
      if (typeof entry.message === 'string') {
        flat[path ? `${path}.${key}` : key] = entry.message
        continue
      }
      visit(value, path ? `${path}.${key}` : key)
    }
  }
  visit(fieldErrors, '')
  return flat
}

function validateSquads(
  squads: SquadMap,
  teamAId: string,
  teamBId: string,
): Errors {
  const errors: Errors = {}
  for (const teamId of [teamAId, teamBId]) {
    const squad = squads[teamId]
    if (!squad || squad.xi.length !== 11) {
      errors[`xi-${teamId}`] = 'Select exactly 11 players in batting order.'
    }
  }
  return errors
}

function buildInput(state: WizardState, squads: SquadMap): MatchDraftInput {
  const input: MatchDraftInput = {
    tournamentId: state.tournamentId || undefined,
    stage: state.stage,
    round: state.round.trim() || undefined,
    teamAId: state.teamAId,
    teamBId: state.teamBId,
    venueId: state.venueId,
    pitchNotes: state.pitchNotes.trim() || undefined,
    date: state.date,
    startTime: state.startTime,
    timezone: state.timezone,
    format: state.format,
    oversPerInnings:
      state.oversPerInnings === '' ? null : Number(state.oversPerInnings),
    ballsPerOver: Number(state.ballsPerOver),
    maxOversPerBowler:
      state.maxOversPerBowler === ''
        ? undefined
        : Number(state.maxOversPerBowler),
    powerplayOvers:
      state.powerplayOvers === '' ? undefined : Number(state.powerplayOvers),
    inningsPerSide: state.inningsPerSide === '1' ? 1 : 2,
    dlsEnabled: state.dlsEnabled,
    superOverEnabled: state.superOverEnabled,
    freeHitOnNoBall: state.freeHitOnNoBall,
    wideBallReBowl: state.wideBallReBowl,
    tossWinnerTeamId: state.tossWinnerTeamId || undefined,
    tossDecision: state.tossWinnerTeamId ? state.tossDecision : undefined,
    umpire1Id: state.umpire1Id || undefined,
    umpire2Id: state.umpire2Id || undefined,
    thirdUmpireId: state.thirdUmpireId || undefined,
    matchRefereeId: state.matchRefereeId || undefined,
    scorerUserIds: state.scorerUserIds,
    visibility: state.visibility,
    notifyFollowers: state.notifyFollowers,
    notes: state.notes.trim() || undefined,
  }
  const squadA = squads[state.teamAId]
  const squadB = squads[state.teamBId]
  if (squadA && squadB && squadA.xi.length === 11 && squadB.xi.length === 11) {
    input.xis = [toXv(state.teamAId, squadA), toXv(state.teamBId, squadB)]
  }
  return input
}

function stateFromMatch(match: Match, timeZone: string): WizardState {
  return {
    tournamentId: match.tournamentId ?? '',
    stage: match.stage ?? 'Friendly',
    round: match.round ?? '',
    teamAId: match.teamAId,
    teamBId: match.teamBId,
    date: match.date,
    startTime: match.startTime,
    timezone: match.timezone || timeZone,
    venueId: match.venueId,
    pitchNotes: match.pitchNotes ?? '',
    format: match.format,
    oversPerInnings:
      match.oversPerInnings == null ? '' : String(match.oversPerInnings),
    ballsPerOver: String(match.ballsPerOver),
    maxOversPerBowler:
      match.maxOversPerBowler == null ? '' : String(match.maxOversPerBowler),
    powerplayOvers:
      match.powerplayOvers == null ? '' : String(match.powerplayOvers),
    inningsPerSide: match.inningsPerSide === 1 ? '1' : '2',
    dlsEnabled: match.dlsEnabled,
    superOverEnabled: match.superOverEnabled,
    freeHitOnNoBall: match.freeHitOnNoBall,
    wideBallReBowl: match.wideBallReBowl,
    notifyFollowers: match.notifyFollowers,
    visibility: match.visibility,
    tossWinnerTeamId: match.tossWinnerTeamId ?? '',
    tossDecision: match.tossDecision ?? 'bat',
    umpire1Id: match.umpire1Id ?? '',
    umpire2Id: match.umpire2Id ?? '',
    thirdUmpireId: match.thirdUmpireId ?? '',
    matchRefereeId: match.matchRefereeId ?? '',
    scorerUserIds: [...match.scorerUserIds],
    notes: match.notes ?? '',
    squads: {},
  }
}

function squadsFromDetail(detail: MatchDetail): SquadMap {
  const map: SquadMap = {}
  for (const teamId of [detail.match.teamAId, detail.match.teamBId]) {
    const rows: MatchPlayer[] = detail.squad.filter(
      (row) => row.teamId === teamId,
    )
    map[teamId] = {
      xi: rows
        .filter((row) => row.role === 'xi')
        .sort((a, b) => (a.battingOrder ?? 99) - (b.battingOrder ?? 99))
        .map((row) => row.playerId),
      bench: rows
        .filter((row) => row.role === 'substitute')
        .map((row) => row.playerId),
      captainId: rows.find((row) => row.isCaptain)?.playerId ?? '',
      keeperId: rows.find((row) => row.isKeeper)?.playerId ?? '',
    }
  }
  return map
}

/**
 * Edit-mode shell: resolves the match behind `:matchId` and hands it to the
 * wizard, which remounts (via key) whenever the route changes so the draft
 * state always starts from the stored match.
 */
export function MatchWizardPage() {
  const { matchId } = useParams<{ matchId: string }>()
  const { data: editing, isPending } = useQuery({
    queryKey: ['match', matchId],
    queryFn: () => getServices().matches.get(matchId ?? ''),
    enabled: Boolean(matchId),
  })
  if (matchId && (isPending || !editing)) {
    return (
      <p role="status" className="text-body text-muted">
        Loading match…
      </p>
    )
  }
  return (
    <WizardFlow key={matchId ?? 'new'} matchId={matchId} editing={editing} />
  )
}

/**
 * Five-step wizard for scheduling a new match: fixture, venue & format,
 * rules & officials, squads, and a review summary. Saves a draft at any
 * step or creates and finalises the fixture in one go. With `editing` it
 * prefills from the stored match and saves through the update service.
 */
function WizardFlow({
  matchId,
  editing,
}: {
  matchId?: string
  editing?: MatchDetail
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const orgTimeZone = useTimeZone()

  const [step, setStep] = useState(0)
  const [submitErrors, setSubmitErrors] = useState<Errors>({})
  const {
    trigger,
    setValue,
    getValues,
    watch,
    clearErrors,
    formState: { errors: formErrors },
  } = useForm<WizardState>({
    resolver: zodResolver(wizardSchema),
    mode: 'onTouched',
    defaultValues: editing
      ? {
          ...stateFromMatch(editing.match, orgTimeZone),
          squads: squadsFromDetail(editing),
        }
      : initialState(orgTimeZone),
  })
  const state = watch()
  const errors = useMemo(
    () => ({ ...flattenFieldErrors(formErrors), ...submitErrors }),
    [formErrors, submitErrors],
  )
  const squads = state.squads
  const [venueDialogOpen, setVenueDialogOpen] = useState(false)
  const [venueName, setVenueName] = useState('')
  const [venueCity, setVenueCity] = useState('')
  const [venueError, setVenueError] = useState<string>()

  const patch = (partial: Partial<WizardState>) => {
    for (const [key, value] of Object.entries(partial) as Array<
      [keyof WizardState, WizardState[keyof WizardState]]
    >) {
      setValue(key, value, { shouldDirty: true })
    }
  }

  const goToStep = (index: number) => {
    clearErrors()
    setSubmitErrors({})
    setStep(index)
  }

  const { data: teams } = useQuery({
    queryKey: ['teams'],
    queryFn: () => getServices().teams.list(),
  })
  const { data: tournaments } = useQuery({
    queryKey: ['tournaments'],
    queryFn: () => getServices().tournaments.list(),
  })
  const { data: venues } = useQuery({
    queryKey: ['venues'],
    queryFn: () => getServices().venues.list(),
  })
  const { data: users } = useQuery({
    queryKey: ['users'],
    queryFn: () => getServices().users.list(),
  })
  const { data: rosterA } = useQuery({
    queryKey: ['team-players', state.teamAId],
    queryFn: () => getServices().players.listByTeam(state.teamAId),
    enabled: step === 3 && Boolean(state.teamAId),
  })
  const { data: rosterB } = useQuery({
    queryKey: ['team-players', state.teamBId],
    queryFn: () => getServices().players.listByTeam(state.teamBId),
    enabled: step === 3 && Boolean(state.teamBId),
  })

  const teamName = (teamId: string) =>
    teams?.find((team) => team.id === teamId)?.name ?? 'Team'

  const tournamentLabel = (tournamentId: string) =>
    tournamentId
      ? (tournaments?.find((t) => t.id === tournamentId)?.name ?? '—')
      : 'Not part of a tournament'

  const venueLabel = (venueId: string) => {
    const venue = venues?.find((entry) => entry.id === venueId)
    if (!venue) return '—'
    return venue.city ? `${venue.name}, ${venue.city}` : venue.name
  }

  const userLabel = (userId: string) =>
    userId ? (users?.find((user) => user.id === userId)?.name ?? '—') : '—'

  const squadSummary = (
    squad: TeamSquad,
    roster: Player[] | undefined,
  ): string => {
    if (squad.xi.length !== 11) {
      return `Incomplete — ${squad.xi.length}/11 selected.`
    }
    const nameOf = (playerId: string) =>
      roster?.find((player) => player.id === playerId)?.name ?? playerId
    const parts = [
      `Bench ${squad.bench.length}`,
      squad.captainId ? `Captain: ${nameOf(squad.captainId)}` : null,
      squad.keeperId ? `Keeper: ${nameOf(squad.keeperId)}` : null,
    ].filter(Boolean)
    return `XI 11/11 · ${parts.join(' · ')}`
  }

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['matches'] })
    void queryClient.invalidateQueries({ queryKey: ['notifications'] })
    void queryClient.invalidateQueries({ queryKey: ['activity'] })
  }

  const saveDraftMutation = useMutation({
    mutationFn: (input: MatchDraftInput) =>
      matchId
        ? getServices().matches.update(matchId, input)
        : getServices().matches.create(input),
    onSuccess: (match) => {
      invalidateAll()
      toast({
        title: matchId ? 'Match updated' : 'Draft saved',
        description: matchId
          ? 'The match changes were saved.'
          : 'The match is saved as a draft.',
        variant: 'success',
      })
      navigate(`/app/matches/${match.id}`)
    },
    onError: (err) => {
      toast({
        title: matchId ? 'Could not update match' : 'Could not save draft',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      })
    },
  })

  const createFinalMutation = useMutation({
    mutationFn: async (input: MatchDraftInput) => {
      const match = await getServices().matches.create(input)
      await getServices().matches.finalize(match.id)
      return match
    },
    onSuccess: (match) => {
      invalidateAll()
      toast({
        title: 'Match created',
        description: 'The fixture is scheduled.',
        variant: 'success',
      })
      navigate(`/app/matches/${match.id}`)
    },
    onError: (err) => {
      toast({
        title: 'Could not create match',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      })
    },
  })

  const createVenueMutation = useMutation({
    mutationFn: (input: VenueInput) => getServices().venues.create(input),
    onSuccess: (venue) => {
      void queryClient.invalidateQueries({ queryKey: ['venues'] })
      patch({ venueId: venue.id })
      setVenueError(undefined)
      setVenueDialogOpen(false)
      setVenueName('')
      setVenueCity('')
    },
    onError: (err) => {
      setVenueError(err instanceof Error ? err.message : 'Could not add venue.')
    },
  })

  const handleCreateVenue = () => {
    const name = venueName.trim()
    if (!name) {
      setVenueError('Give the venue a name.')
      return
    }
    createVenueMutation.mutate({
      name,
      city: venueCity.trim() || undefined,
    })
  }

  const busy =
    saveDraftMutation.isPending ||
    createFinalMutation.isPending ||
    createVenueMutation.isPending

  const handleNext = async () => {
    setSubmitErrors({})
    if (step === 3) {
      const values = getValues()
      const squadErrors = validateSquads(squads, values.teamAId, values.teamBId)
      if (Object.keys(squadErrors).length > 0) {
        setSubmitErrors(squadErrors)
        return
      }
    } else if (step < 3) {
      const fields = [FIXTURE_FIELDS, VENUE_FIELDS, RULES_FIELDS][step]
      const valid = await trigger(fields)
      if (!valid) return
    }
    setStep((prev) => Math.min(prev + 1, STEPS.length - 1))
  }

  const submitWizard = async (mode: 'draft' | 'finalize') => {
    setSubmitErrors({})
    const gates: Array<[number, Array<keyof WizardState>]> = [
      [0, FIXTURE_FIELDS],
      [1, VENUE_FIELDS],
      [2, RULES_FIELDS],
    ]
    for (const [gateStep, fields] of gates) {
      const valid = await trigger(fields)
      if (!valid) {
        setStep(gateStep)
        return
      }
    }
    const values = getValues()
    if (mode === 'finalize') {
      if (values.scorerUserIds.length === 0) {
        setSubmitErrors({
          scorerUserIds:
            'Assign at least one scorer before creating the match.',
        })
        setStep(2)
        return
      }
      const squadErrors = validateSquads(squads, values.teamAId, values.teamBId)
      if (Object.keys(squadErrors).length > 0) {
        setSubmitErrors(squadErrors)
        setStep(3)
        return
      }
    }
    const input = buildInput(values, squads)
    if (mode === 'finalize') createFinalMutation.mutate(input)
    else saveDraftMutation.mutate(input)
  }

  const changeTeam = (side: 'teamAId' | 'teamBId', teamId: string) => {
    const previousTeamId = state[side]
    if (previousTeamId && previousTeamId !== teamId) {
      const nextSquads = { ...getValues('squads') }
      delete nextSquads[previousTeamId]
      setValue('squads', nextSquads, { shouldDirty: true })
    }
    patch({ [side]: teamId } as Partial<WizardState>)
  }

  const togglePlayer = (teamId: string, playerId: string) => {
    const prev = getValues('squads')
    const squad = prev[teamId] ?? emptySquad()
    const next: TeamSquad = {
      ...squad,
      xi: [...squad.xi],
      bench: [...squad.bench],
    }
    if (next.xi.includes(playerId)) {
      next.xi = next.xi.filter((id) => id !== playerId)
      if (next.captainId === playerId) next.captainId = ''
      if (next.keeperId === playerId) next.keeperId = ''
    } else if (next.bench.includes(playerId)) {
      next.bench = next.bench.filter((id) => id !== playerId)
    } else if (next.xi.length < 11) {
      next.xi.push(playerId)
    } else if (next.bench.length < 4) {
      next.bench.push(playerId)
    } else {
      return
    }
    setValue('squads', { ...prev, [teamId]: next }, { shouldDirty: true })
  }

  const toggleCaptain = (teamId: string, playerId: string) => {
    const prev = getValues('squads')
    const squad = prev[teamId] ?? emptySquad()
    setValue(
      'squads',
      {
        ...prev,
        [teamId]: {
          ...squad,
          captainId: squad.captainId === playerId ? '' : playerId,
        },
      },
      { shouldDirty: true },
    )
  }

  const toggleKeeper = (teamId: string, playerId: string) => {
    const prev = getValues('squads')
    const squad = prev[teamId] ?? emptySquad()
    setValue(
      'squads',
      {
        ...prev,
        [teamId]: {
          ...squad,
          keeperId: squad.keeperId === playerId ? '' : playerId,
        },
      },
      { shouldDirty: true },
    )
  }

  const teamOptions = useMemo(
    () => [
      { value: '', label: 'Select a team' },
      ...(teams ?? []).map((team) => ({ value: team.id, label: team.name })),
    ],
    [teams],
  )
  const tournamentOptions = useMemo(
    () => [
      { value: '', label: 'Not part of a tournament' },
      ...(tournaments ?? []).map((tournament) => ({
        value: tournament.id,
        label: tournament.name,
      })),
    ],
    [tournaments],
  )
  const venueOptions = useMemo(
    () => [
      { value: '', label: 'Select a venue' },
      ...(venues ?? []).map((venue) => ({
        value: venue.id,
        label: venue.city ? `${venue.name}, ${venue.city}` : venue.name,
      })),
    ],
    [venues],
  )
  const officialOptions = useMemo(
    () => [
      { value: '', label: 'Not assigned' },
      ...(users ?? []).map((user) => ({
        value: user.id,
        label: `${user.name} (${user.role})`,
      })),
    ],
    [users],
  )

  const squadA = squads[state.teamAId] ?? emptySquad()
  const squadB = squads[state.teamBId] ?? emptySquad()

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
      <header>
        <h1 className="text-title font-semibold text-foreground">
          {editing ? 'Edit match' : 'New match'}
        </h1>
        <p className="mt-1 text-body text-muted">
          {editing
            ? 'Update the fixture details, then save the changes.'
            : 'Schedule a fixture in five steps.'}
        </p>
      </header>

      <ol className="flex flex-wrap gap-2" aria-label="Wizard steps">
        {STEPS.map((entry, index) => {
          const isCurrent = index === step
          const isDone = index < step
          return (
            <li key={entry.id}>
              <button
                type="button"
                disabled={index > step || busy}
                onClick={() => goToStep(index)}
                aria-current={isCurrent ? 'step' : undefined}
                className={cn(
                  'flex items-center gap-2 rounded-control px-3 py-2 text-caption font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                  isCurrent
                    ? 'bg-primary text-primary-foreground'
                    : isDone
                      ? 'bg-primary-tint text-foreground hover:bg-primary-tint/70'
                      : 'bg-divider text-muted',
                )}
              >
                <span
                  className={cn(
                    'flex size-5 items-center justify-center rounded-full text-caption tabular-nums',
                    isCurrent
                      ? 'bg-primary-foreground/20'
                      : 'bg-surface text-muted',
                  )}
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                {entry.label}
              </button>
            </li>
          )
        })}
      </ol>

      <Card>
        <CardContent className="flex flex-col gap-5 p-6">
          {STEPS[step].id === 'fixture' ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Tournament"
                value={state.tournamentId}
                onValueChange={(value) => patch({ tournamentId: value })}
                options={tournamentOptions}
              />
              <Select
                label="Stage"
                value={state.stage}
                onValueChange={(value) => patch({ stage: value as MatchStage })}
                options={STAGES.map((stage) => ({
                  value: stage,
                  label: stage,
                }))}
              />
              <Input
                label="Round"
                placeholder="e.g. Round 2 or Qualifier"
                value={state.round}
                onChange={(event) => patch({ round: event.target.value })}
              />
              <Select
                label="Team A"
                isRequired
                value={state.teamAId}
                onValueChange={(value) => changeTeam('teamAId', value)}
                options={teamOptions}
                error={errors.teamAId}
              />
              <Select
                label="Team B"
                isRequired
                value={state.teamBId}
                onValueChange={(value) => changeTeam('teamBId', value)}
                options={teamOptions}
                error={errors.teamBId}
              />
              <Input
                label="Date"
                isRequired
                type="date"
                value={state.date}
                onChange={(event) => patch({ date: event.target.value })}
                error={errors.date}
              />
              <Input
                label="Start time"
                isRequired
                type="time"
                value={state.startTime}
                onChange={(event) => patch({ startTime: event.target.value })}
                error={errors.startTime}
              />
              <Select
                label="Timezone"
                isRequired
                value={state.timezone}
                onValueChange={(value) => patch({ timezone: value })}
                options={TIMEZONES.map((zone) => ({
                  value: zone,
                  label: zone,
                }))}
                error={errors.timezone}
              />
            </div>
          ) : null}

          {STEPS[step].id === 'venue' ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Select
                  label="Venue"
                  isRequired
                  value={state.venueId}
                  onValueChange={(value) => patch({ venueId: value })}
                  options={venueOptions}
                  error={errors.venueId}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="self-start"
                  onClick={() => {
                    setVenueError(undefined)
                    setVenueDialogOpen(true)
                  }}
                >
                  + Add venue
                </Button>
              </div>
              <Select
                label="Format"
                value={state.format}
                onValueChange={(value) => {
                  const format = value as MatchFormat
                  patch({
                    format,
                    oversPerInnings:
                      format === 'CUSTOM'
                        ? state.oversPerInnings
                        : DEFAULT_OVERS[format],
                  })
                }}
                options={FORMATS.map((format) => ({
                  value: format,
                  label: format,
                }))}
              />
              <Input
                label="Overs per innings"
                type="number"
                min={1}
                value={state.oversPerInnings}
                disabled={state.format === 'TEST'}
                hint={
                  state.format === 'TEST'
                    ? 'Test matches use unlimited overs.'
                    : 'Leave empty for unlimited overs.'
                }
                onChange={(event) =>
                  patch({ oversPerInnings: event.target.value })
                }
                error={errors.oversPerInnings}
              />
              <Input
                label="Balls per over"
                type="number"
                min={4}
                max={10}
                value={state.ballsPerOver}
                onChange={(event) =>
                  patch({ ballsPerOver: event.target.value })
                }
                error={errors.ballsPerOver}
              />
              <Input
                label="Max overs per bowler"
                type="number"
                min={1}
                value={state.maxOversPerBowler}
                hint="Defaults to one fifth of the innings when empty."
                onChange={(event) =>
                  patch({ maxOversPerBowler: event.target.value })
                }
                error={errors.maxOversPerBowler}
              />
              <Input
                label="Powerplay overs"
                type="number"
                min={1}
                value={state.powerplayOvers}
                hint="Optional fielding-restriction window."
                onChange={(event) =>
                  patch({ powerplayOvers: event.target.value })
                }
                error={errors.powerplayOvers}
              />
              <RadioGroup
                label="Innings per side"
                value={state.inningsPerSide}
                onValueChange={(value) =>
                  patch({ inningsPerSide: value === '1' ? '1' : '2' })
                }
                options={[
                  { value: '2', label: 'Two innings (chase)' },
                  { value: '1', label: 'One innings' },
                ]}
              />
              <div className="w-full sm:col-span-2">
                <label
                  htmlFor="pitch-notes"
                  className="mb-1.5 block text-caption font-medium text-foreground"
                >
                  Pitch notes
                </label>
                <textarea
                  id="pitch-notes"
                  value={state.pitchNotes}
                  maxLength={200}
                  rows={3}
                  onChange={(event) =>
                    patch({ pitchNotes: event.target.value })
                  }
                  aria-invalid={errors.pitchNotes ? true : undefined}
                  className={cn(
                    'w-full rounded-control border bg-surface px-3 py-2 text-body text-foreground transition-colors placeholder:text-muted',
                    errors.pitchNotes ? 'border-danger' : 'border-input-border',
                  )}
                  placeholder="e.g. Fresh outfield, expected to favour seamers"
                />
                <p className="mt-1 text-caption text-muted">
                  {errors.pitchNotes ? (
                    <span role="alert" className="text-danger">
                      {errors.pitchNotes}
                    </span>
                  ) : (
                    `${state.pitchNotes.length}/200 characters`
                  )}
                </p>
              </div>
            </div>
          ) : null}

          {STEPS[step].id === 'rules' ? (
            <div className="flex flex-col gap-5">
              <fieldset>
                <legend className="mb-1.5 block text-caption font-medium text-foreground">
                  Toss
                </legend>
                <p className="mb-2 text-caption text-muted">
                  Optional at draft time — it can also be recorded from the
                  match page before play starts.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select
                    label="Toss winner"
                    value={state.tossWinnerTeamId}
                    onValueChange={(value) =>
                      patch(
                        value
                          ? { tossWinnerTeamId: value }
                          : { tossWinnerTeamId: '', tossDecision: 'bat' },
                      )
                    }
                    options={[
                      { value: '', label: 'Not recorded yet' },
                      ...(state.teamAId
                        ? [
                            {
                              value: state.teamAId,
                              label: teamName(state.teamAId),
                            },
                          ]
                        : []),
                      ...(state.teamBId
                        ? [
                            {
                              value: state.teamBId,
                              label: teamName(state.teamBId),
                            },
                          ]
                        : []),
                    ]}
                  />
                  {state.tossWinnerTeamId ? (
                    <RadioGroup
                      label="Elected to"
                      value={state.tossDecision}
                      onValueChange={(value) =>
                        patch({
                          tossDecision: value === 'bowl' ? 'bowl' : 'bat',
                        })
                      }
                      options={[
                        { value: 'bat', label: 'Bat first' },
                        { value: 'bowl', label: 'Bowl first' },
                      ]}
                    />
                  ) : null}
                </div>
              </fieldset>

              <div className="grid gap-3 sm:grid-cols-2">
                <Checkbox
                  label="DLS available"
                  description="Allow interruptions with revised targets."
                  checked={state.dlsEnabled}
                  onCheckedChange={(checked) =>
                    patch({ dlsEnabled: checked === true })
                  }
                />
                <Checkbox
                  label="Super over"
                  description="Allow a shootout when the match is tied."
                  checked={state.superOverEnabled}
                  onCheckedChange={(checked) =>
                    patch({ superOverEnabled: checked === true })
                  }
                />
                <Checkbox
                  label="Free hit on no-ball"
                  checked={state.freeHitOnNoBall}
                  onCheckedChange={(checked) =>
                    patch({ freeHitOnNoBall: checked === true })
                  }
                />
                <Checkbox
                  label="Wide is re-bowled"
                  checked={state.wideBallReBowl}
                  onCheckedChange={(checked) =>
                    patch({ wideBallReBowl: checked === true })
                  }
                />
                <Checkbox
                  label="Notify followers on result"
                  checked={state.notifyFollowers}
                  onCheckedChange={(checked) =>
                    patch({ notifyFollowers: checked === true })
                  }
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Select
                  label="Visibility"
                  value={state.visibility}
                  onValueChange={(value) =>
                    patch({
                      visibility: value === 'public' ? 'public' : 'private',
                    })
                  }
                  options={[
                    { value: 'private', label: 'Private' },
                    { value: 'public', label: 'Public' },
                  ]}
                />
                <Select
                  label="Umpire 1"
                  value={state.umpire1Id}
                  onValueChange={(value) => patch({ umpire1Id: value })}
                  options={officialOptions}
                />
                <Select
                  label="Umpire 2"
                  value={state.umpire2Id}
                  onValueChange={(value) => patch({ umpire2Id: value })}
                  options={officialOptions}
                />
                <Select
                  label="Third umpire"
                  value={state.thirdUmpireId}
                  onValueChange={(value) => patch({ thirdUmpireId: value })}
                  options={officialOptions}
                />
                <Select
                  label="Match referee"
                  value={state.matchRefereeId}
                  onValueChange={(value) => patch({ matchRefereeId: value })}
                  options={officialOptions}
                />
              </div>

              <fieldset>
                <legend className="mb-1.5 block text-caption font-medium text-foreground">
                  Scorers
                </legend>
                {errors.scorerUserIds ? (
                  <p role="alert" className="mb-2 text-caption text-danger">
                    {errors.scorerUserIds}
                  </p>
                ) : (
                  <p className="mb-2 text-caption text-muted">
                    Pick one to three users. Required when the match is created,
                    optional for drafts.
                  </p>
                )}
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {(users ?? []).map((user) => {
                    const checked = state.scorerUserIds.includes(user.id)
                    return (
                      <Checkbox
                        key={user.id}
                        label={user.name}
                        description={user.email}
                        checked={checked}
                        disabled={!checked && state.scorerUserIds.length >= 3}
                        onCheckedChange={(isChecked) =>
                          patch({
                            scorerUserIds:
                              isChecked === true
                                ? [...state.scorerUserIds, user.id]
                                : state.scorerUserIds.filter(
                                    (id) => id !== user.id,
                                  ),
                          })
                        }
                      />
                    )
                  })}
                </div>
              </fieldset>

              <div className="w-full">
                <label
                  htmlFor="match-notes"
                  className="mb-1.5 block text-caption font-medium text-foreground"
                >
                  Notes
                </label>
                <textarea
                  id="match-notes"
                  value={state.notes}
                  rows={3}
                  onChange={(event) => patch({ notes: event.target.value })}
                  className="w-full rounded-control border border-input-border bg-surface px-3 py-2 text-body text-foreground transition-colors placeholder:text-muted"
                  placeholder="Anything else worth recording"
                />
              </div>
            </div>
          ) : null}

          {STEPS[step].id === 'squads' ? (
            <div className="flex flex-col gap-4">
              <p className="text-caption text-muted">
                Build both XIs in batting order, then add up to four bench
                players per side. Drafts can be saved before squads are
                complete.
              </p>
              <div className="grid gap-4 lg:grid-cols-2">
                <SquadPicker
                  teamId={state.teamAId}
                  teamName={teamName(state.teamAId)}
                  roster={rosterA}
                  squad={squadA}
                  error={errors[`xi-${state.teamAId}`]}
                  onToggle={togglePlayer}
                  onCaptain={toggleCaptain}
                  onKeeper={toggleKeeper}
                />
                <SquadPicker
                  teamId={state.teamBId}
                  teamName={teamName(state.teamBId)}
                  roster={rosterB}
                  squad={squadB}
                  error={errors[`xi-${state.teamBId}`]}
                  onToggle={togglePlayer}
                  onCaptain={toggleCaptain}
                  onKeeper={toggleKeeper}
                />
              </div>
            </div>
          ) : null}
          {STEPS[step].id === 'review' ? (
            <div className="flex flex-col gap-5">
              <p className="text-caption text-muted">
                Check the details below, then create the match or save it as a
                draft.
              </p>
              <ReviewSection title="Fixture">
                <ReviewItem
                  label="Tournament"
                  value={tournamentLabel(state.tournamentId)}
                />
                <ReviewItem label="Stage" value={state.stage} />
                <ReviewItem label="Round" value={state.round || '—'} />
                <ReviewItem
                  label="Teams"
                  value={`${teamName(state.teamAId)} vs ${teamName(state.teamBId)}`}
                />
                <ReviewItem
                  label="Date & start"
                  value={`${state.date} · ${state.startTime}`}
                />
                <ReviewItem label="Timezone" value={state.timezone} />
              </ReviewSection>
              <ReviewSection title="Venue & format">
                <ReviewItem label="Venue" value={venueLabel(state.venueId)} />
                <ReviewItem label="Format" value={state.format} />
                <ReviewItem
                  label="Overs per innings"
                  value={
                    state.oversPerInnings === ''
                      ? 'Unlimited'
                      : state.oversPerInnings
                  }
                />
                <ReviewItem label="Balls per over" value={state.ballsPerOver} />
                <ReviewItem
                  label="Max overs per bowler"
                  value={
                    state.maxOversPerBowler === ''
                      ? 'Default (one fifth)'
                      : state.maxOversPerBowler
                  }
                />
                <ReviewItem
                  label="Powerplay"
                  value={
                    state.powerplayOvers === ''
                      ? 'None'
                      : `${state.powerplayOvers} overs`
                  }
                />
                <ReviewItem
                  label="Innings per side"
                  value={state.inningsPerSide === '2' ? 'Two (chase)' : 'One'}
                />
                {state.pitchNotes ? (
                  <ReviewItem label="Pitch notes" value={state.pitchNotes} />
                ) : null}
              </ReviewSection>
              <ReviewSection title="Rules & officials">
                <ReviewItem
                  label="Toss"
                  value={
                    state.tossWinnerTeamId
                      ? `${teamName(state.tossWinnerTeamId)} won the toss and elected to ${state.tossDecision === 'bat' ? 'bat' : 'bowl'}`
                      : 'Not recorded yet'
                  }
                />
                <ReviewItem
                  label="Rules"
                  value={
                    [
                      state.dlsEnabled ? 'DLS' : null,
                      state.superOverEnabled ? 'Super over' : null,
                      state.freeHitOnNoBall ? 'Free hit' : null,
                      state.wideBallReBowl ? 'Wide re-bowl' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'None'
                  }
                />
                <ReviewItem
                  label="Umpire 1"
                  value={userLabel(state.umpire1Id)}
                />
                <ReviewItem
                  label="Umpire 2"
                  value={userLabel(state.umpire2Id)}
                />
                <ReviewItem
                  label="Third umpire"
                  value={userLabel(state.thirdUmpireId)}
                />
                <ReviewItem
                  label="Match referee"
                  value={userLabel(state.matchRefereeId)}
                />
                <ReviewItem
                  label="Scorers"
                  value={
                    state.scorerUserIds.length > 0
                      ? state.scorerUserIds.map(userLabel).join(', ')
                      : '—'
                  }
                />
                <ReviewItem
                  label="Visibility"
                  value={state.visibility === 'public' ? 'Public' : 'Private'}
                />
                <ReviewItem
                  label="Notify followers"
                  value={state.notifyFollowers ? 'Yes' : 'No'}
                />
              </ReviewSection>
              <ReviewSection title="Squads">
                <ReviewItem
                  label={teamName(state.teamAId)}
                  value={squadSummary(squadA, rosterA)}
                />
                <ReviewItem
                  label={teamName(state.teamBId)}
                  value={squadSummary(squadB, rosterB)}
                />
              </ReviewSection>
              {state.notes ? (
                <ReviewSection title="Notes">
                  <ReviewItem label="Notes" value={state.notes} />
                </ReviewSection>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Dialog open={venueDialogOpen} onOpenChange={setVenueDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add venue</DialogTitle>
            <DialogDescription>
              Create a new venue and select it for this match.
            </DialogDescription>
          </DialogHeader>
          <form
            className="mt-4 flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              handleCreateVenue()
            }}
          >
            <Input
              label="Venue name"
              isRequired
              placeholder="e.g. North Oval"
              value={venueName}
              onChange={(event) => setVenueName(event.target.value)}
              error={venueError}
            />
            <Input
              label="City"
              placeholder="e.g. Metro City"
              value={venueCity}
              onChange={(event) => setVenueCity(event.target.value)}
            />
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setVenueDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                Add venue
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" onClick={() => navigate('/app/matches')}>
          Cancel
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={() => goToStep(Math.max(step - 1, 0))}
            disabled={step === 0 || busy}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            Back
          </Button>
          {!editing ? (
            <Button
              variant="outline"
              onClick={() => void submitWizard('draft')}
              disabled={busy}
            >
              Save as draft
            </Button>
          ) : null}
          {step < STEPS.length - 1 ? (
            <Button onClick={() => void handleNext()} disabled={busy}>
              Next
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
          {editing ? (
            <Button onClick={() => void submitWizard('draft')} disabled={busy}>
              Save changes
            </Button>
          ) : step === STEPS.length - 1 ? (
            <Button
              onClick={() => void submitWizard('finalize')}
              disabled={busy}
            >
              Create match
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function ReviewSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="text-section-title font-semibold text-foreground">
        {title}
      </h2>
      <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">{children}</dl>
    </section>
  )
}

function ReviewItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-caption text-muted">{label}</dt>
      <dd className="truncate text-body text-foreground" title={value}>
        {value}
      </dd>
    </div>
  )
}
