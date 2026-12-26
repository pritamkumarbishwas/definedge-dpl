import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Plus, UserRound, X } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Input } from '@/components/ui/input'
import { SegmentedTabs } from '@/components/ui/segmented-tabs'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/toast'
import { StatusBadge } from '@/features/public/match-card'
import { useTimeZone } from '@/features/settings/settings-context'
import { downloadCsv, toCsv } from '@/lib/csv'
import { formatMatchStart, todayInTimeZone } from '@/lib/date'
import {
  getServices,
  type MatchFilters,
  type MatchListItem,
  type MatchListTab,
} from '@/services'
import type { MatchFormat, MatchStatus } from '@/types/domain'

import { MatchCalendar } from './match-calendar'

const TABS: Array<{ value: MatchListTab; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'live', label: 'Live' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'completed', label: 'Results' },
  { value: 'drafts', label: 'Drafts' },
  { value: 'archived', label: 'Archived' },
]

const STATUSES: MatchStatus[] = [
  'scheduled',
  'toss-done',
  'live',
  'innings-break',
  'completed',
  'abandoned',
  'cancelled',
]

function statusLabel(status: MatchStatus): string {
  return status
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

const VIEWS: Array<{ value: 'list' | 'calendar'; label: string }> = [
  { value: 'list', label: 'List' },
  { value: 'calendar', label: 'Calendar' },
]

const FORMATS: MatchFormat[] = ['T10', 'T20', 'ODI', 'TEST', 'CUSTOM']

const MONTH_PATTERN = /^\d{4}-\d{2}$/

function scoreLine(entry: MatchListItem): string {
  if (!entry.scores?.length) return ''
  return entry.scores
    .map((score) => {
      const team = score.teamId === entry.teamA.id ? entry.teamA : entry.teamB
      return `${team.shortName} ${score.runs}/${score.wickets} (${score.overs})`
    })
    .join(' · ')
}

function canStartMatch(entry: MatchListItem): boolean {
  return (
    !entry.match.isDraft &&
    !entry.match.isArchived &&
    (entry.match.status === 'scheduled' || entry.match.status === 'toss-done')
  )
}

function canScoreMatch(entry: MatchListItem): boolean {
  return (
    !entry.match.isDraft &&
    !entry.match.isArchived &&
    (entry.match.status === 'live' ||
      entry.match.status === 'innings-break' ||
      entry.match.status === 'completed')
  )
}

function canCancelMatch(entry: MatchListItem): boolean {
  return (
    !entry.match.isDraft &&
    !entry.match.isArchived &&
    (entry.match.status === 'scheduled' || entry.match.status === 'toss-done')
  )
}

/** Mirrors the update service: finished matches cannot be edited. */
function canEditMatch(entry: MatchListItem): boolean {
  return (
    !entry.match.isArchived &&
    entry.match.status !== 'completed' &&
    entry.match.status !== 'abandoned' &&
    entry.match.status !== 'cancelled'
  )
}

export function MatchesPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const timeZone = useTimeZone()
  const [searchParams, setSearchParams] = useSearchParams()

  const teamId = searchParams.get('team') ?? 'all'
  const tournamentId = searchParams.get('tournament') ?? 'all'
  const venueId = searchParams.get('venue') ?? 'all'
  const statusFilter = (searchParams.get('status') ?? 'all') as
    'all' | MatchStatus
  const scorerUserId = searchParams.get('scorer') ?? 'all'
  const dateFrom = searchParams.get('from') ?? ''
  const dateTo = searchParams.get('to') ?? ''
  const format = (searchParams.get('format') ?? 'all') as 'all' | MatchFormat
  const includeArchived = searchParams.get('archived') === '1'
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [scorerDialogOpen, setScorerDialogOpen] = useState(false)
  const [scorerIds, setScorerIds] = useState<string[]>([])
  const [cancelIds, setCancelIds] = useState<string[] | null>(null)
  const [cancelReason, setCancelReason] = useState('')

  const tab = useMemo<MatchListTab>(() => {
    const value = searchParams.get('tab')
    return TABS.some((entry) => entry.value === value)
      ? (value as MatchListTab)
      : 'all'
  }, [searchParams])

  const view = searchParams.get('view') === 'calendar' ? 'calendar' : 'list'

  const currentMonth = todayInTimeZone(timeZone).slice(0, 7)
  const month = useMemo(() => {
    const value = searchParams.get('month')
    return value && MONTH_PATTERN.test(value) ? value : currentMonth
  }, [searchParams, currentMonth])

  const patchParams = useCallback(
    (patch: Record<string, string | null>) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          for (const [key, value] of Object.entries(patch)) {
            if (value == null || value === '') next.delete(key)
            else next.set(key, value)
          }
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const setTab = useCallback(
    (value: MatchListTab) => {
      patchParams({ tab: value === 'all' ? null : value })
      setSelectedIds([])
    },
    [patchParams],
  )
  const setView = useCallback(
    (value: 'list' | 'calendar') =>
      patchParams({ view: value === 'list' ? null : value }),
    [patchParams],
  )
  const setMonth = useCallback(
    (value: string) => patchParams({ month: value }),
    [patchParams],
  )
  const setTeamId = useCallback(
    (value: string) => patchParams({ team: value === 'all' ? null : value }),
    [patchParams],
  )
  const setTournamentId = useCallback(
    (value: string) =>
      patchParams({ tournament: value === 'all' ? null : value }),
    [patchParams],
  )
  const setVenueId = useCallback(
    (value: string) => patchParams({ venue: value === 'all' ? null : value }),
    [patchParams],
  )
  const setStatusFilter = useCallback(
    (value: 'all' | MatchStatus) =>
      patchParams({ status: value === 'all' ? null : value }),
    [patchParams],
  )
  const setScorerUserId = useCallback(
    (value: string) => patchParams({ scorer: value === 'all' ? null : value }),
    [patchParams],
  )
  const setDateFrom = useCallback(
    (value: string) => patchParams({ from: value === '' ? null : value }),
    [patchParams],
  )
  const setDateTo = useCallback(
    (value: string) => patchParams({ to: value === '' ? null : value }),
    [patchParams],
  )
  const setFormat = useCallback(
    (value: 'all' | MatchFormat) =>
      patchParams({ format: value === 'all' ? null : value }),
    [patchParams],
  )
  const setIncludeArchived = useCallback(
    (checked: boolean) => patchParams({ archived: checked ? '1' : null }),
    [patchParams],
  )

  const filters = useMemo<MatchFilters>(
    () => ({
      tab,
      teamId: teamId === 'all' ? undefined : teamId,
      tournamentId: tournamentId === 'all' ? undefined : tournamentId,
      venueId: venueId === 'all' ? undefined : venueId,
      status: statusFilter === 'all' ? undefined : statusFilter,
      scorerUserId: scorerUserId === 'all' ? undefined : scorerUserId,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      format: format === 'all' ? undefined : format,
      includeArchived:
        tab !== 'archived' && tab !== 'drafts' && includeArchived
          ? true
          : undefined,
    }),
    [
      tab,
      teamId,
      tournamentId,
      venueId,
      statusFilter,
      scorerUserId,
      dateFrom,
      dateTo,
      format,
      includeArchived,
    ],
  )

  const {
    data: rows,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ['matches', filters],
    queryFn: () => getServices().matches.list(filters),
  })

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

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['matches'] })
  }, [queryClient])

  const startMutation = useMutation({
    mutationFn: (matchId: string) => getServices().matches.start(matchId),
    onSuccess: () => {
      invalidate()
      toast({
        title: 'Match started',
        description: 'The match is now live.',
        variant: 'success',
      })
    },
    onError: (err) => {
      toast({
        title: 'Could not start match',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      })
    },
  })

  const archiveMutation = useMutation({
    mutationFn: (matchId: string) => getServices().matches.archive(matchId),
    onSuccess: (match) => {
      invalidate()
      toast({
        title: 'Match archived',
        description: 'The match was archived.',
        variant: 'default',
        duration: 8000,
        action: {
          label: 'Undo',
          onClick: () => {
            void getServices()
              .matches.restore(match.id)
              .then(invalidate)
              .catch(() => undefined)
          },
        },
      })
    },
    onError: (err) => {
      toast({
        title: 'Could not archive match',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      })
    },
  })

  const restoreMutation = useMutation({
    mutationFn: (matchId: string) => getServices().matches.restore(matchId),
    onSuccess: () => {
      invalidate()
      toast({ title: 'Match restored', variant: 'success' })
    },
    onError: (err) => {
      toast({
        title: 'Could not restore match',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      })
    },
  })

  const bulkScorerMutation = useMutation({
    mutationFn: (input: { matchIds: string[]; scorerUserIds: string[] }) =>
      getServices().matches.bulkAssignScorers(input),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['matches'] })
      void queryClient.invalidateQueries({ queryKey: ['notifications'] })
      void queryClient.invalidateQueries({ queryKey: ['activity'] })
      setScorerDialogOpen(false)
      setScorerIds([])
      setSelectedIds([])
      toast({
        title: 'Scorers assigned',
        description: `Updated ${updated.length} match${
          updated.length === 1 ? '' : 'es'
        }.`,
        variant: 'success',
      })
    },
    onError: (err) => {
      toast({
        title: 'Could not assign scorers',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      })
    },
  })

  const duplicateMutation = useMutation({
    mutationFn: (matchId: string) => getServices().matches.duplicate(matchId),
    onSuccess: (match) => {
      invalidate()
      toast({
        title: 'Match duplicated',
        description: 'A new draft copy was created.',
        variant: 'success',
      })
      navigate(`/app/matches/${match.id}`)
    },
    onError: (err) => {
      toast({
        title: 'Could not duplicate match',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      })
    },
  })

  const cancelMutation = useMutation({
    mutationFn: async ({
      matchIds,
      reason,
    }: {
      matchIds: string[]
      reason: string
    }) => {
      const updated = []
      for (const matchId of matchIds) {
        updated.push(await getServices().matches.cancel(matchId, reason))
      }
      return updated
    },
    onSuccess: (updated) => {
      invalidate()
      setCancelIds(null)
      setCancelReason('')
      setSelectedIds([])
      toast({
        title: updated.length === 1 ? 'Match cancelled' : 'Matches cancelled',
        description: `${updated.length} match${
          updated.length === 1 ? '' : 'es'
        } cancelled.`,
        variant: 'success',
      })
    },
    onError: (err) => {
      toast({
        title: 'Could not cancel match',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      })
    },
  })

  const teamOptions = useMemo(
    () => [
      { value: 'all', label: 'All teams' },
      ...(teams ?? []).map((team) => ({ value: team.id, label: team.name })),
    ],
    [teams],
  )
  const tournamentOptions = useMemo(
    () => [
      { value: 'all', label: 'All tournaments' },
      ...(tournaments ?? []).map((tournament) => ({
        value: tournament.id,
        label: tournament.name,
      })),
    ],
    [tournaments],
  )
  const formatOptions = useMemo(
    () => [
      { value: 'all', label: 'All formats' },
      ...FORMATS.map((entry) => ({ value: entry, label: entry })),
    ],
    [],
  )
  const venueFilterOptions = useMemo(
    () => [
      { value: 'all', label: 'All venues' },
      ...(venues ?? []).map((venue) => ({
        value: venue.id,
        label: venue.city ? `${venue.name}, ${venue.city}` : venue.name,
      })),
    ],
    [venues],
  )
  const statusOptions = useMemo(
    () => [
      { value: 'all', label: 'All statuses' },
      ...STATUSES.map((status) => ({
        value: status,
        label: statusLabel(status),
      })),
    ],
    [],
  )
  const scorerOptions = useMemo(
    () => [
      { value: 'all', label: 'All scorers' },
      ...(users ?? []).map((user) => ({ value: user.id, label: user.name })),
    ],
    [users],
  )

  const list = useMemo(() => rows ?? [], [rows])
  const cancellableSelectedCount = useMemo(
    () =>
      list.filter(
        (entry) =>
          selectedIds.includes(entry.match.id) && canCancelMatch(entry),
      ).length,
    [list, selectedIds],
  )
  const filtersActive =
    teamId !== 'all' ||
    tournamentId !== 'all' ||
    venueId !== 'all' ||
    statusFilter !== 'all' ||
    scorerUserId !== 'all' ||
    dateFrom !== '' ||
    dateTo !== '' ||
    format !== 'all' ||
    includeArchived ||
    tab !== 'all'

  const clearFilters = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const key of [
          'team',
          'tournament',
          'venue',
          'status',
          'scorer',
          'from',
          'to',
          'format',
          'archived',
        ]) {
          next.delete(key)
        }
        return next
      },
      { replace: true },
    )
  }, [setSearchParams])

  const columns = useMemo<Array<DataTableColumn<MatchListItem>>>(
    () => [
      {
        key: 'match',
        header: 'Match',
        sortable: true,
        sortValue: (entry) => entry.teamA.name,
        cell: (entry) => (
          <div className="flex flex-col gap-0.5">
            <button
              type="button"
              onClick={() => navigate(`/app/matches/${entry.match.id}`)}
              className="text-left font-medium text-foreground underline-offset-2 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {entry.teamA.name}{' '}
              <span className="font-normal text-muted">vs</span>{' '}
              {entry.teamB.name}
            </button>
            <span className="text-caption text-muted">
              {entry.match.matchNumber != null
                ? `#${entry.match.matchNumber} · `
                : ''}
              {entry.match.format}
              {entry.tournamentName
                ? ` · ${entry.tournamentName}`
                : entry.match.stage
                  ? ` · ${entry.match.stage}`
                  : ''}
            </span>
          </div>
        ),
      },
      {
        key: 'starts',
        header: 'Starts',
        sortable: true,
        sortValue: (entry) => entry.match.startsAt,
        cell: (entry) => (
          <span className="whitespace-nowrap text-caption text-muted">
            {formatMatchStart(entry.match.startsAt, timeZone)}
          </span>
        ),
      },
      {
        key: 'venue',
        header: 'Venue',
        sortable: true,
        sortValue: (entry) => entry.venue?.name ?? '',
        cell: (entry) => (
          <span className="text-caption text-muted">
            {entry.venue
              ? entry.venue.city
                ? `${entry.venue.name}, ${entry.venue.city}`
                : entry.venue.name
              : 'Venue TBC'}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        sortable: true,
        sortValue: (entry) => entry.match.status,
        cell: (entry) => (
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={entry.match.status} />
            {entry.match.isDraft ? (
              <Badge variant="outline">Draft</Badge>
            ) : null}
            {entry.match.isArchived ? (
              <Badge variant="outline">Archived</Badge>
            ) : null}
            {entry.unsyncedBalls > 0 ? (
              <Badge variant="warning">{entry.unsyncedBalls} unsynced</Badge>
            ) : null}
          </div>
        ),
      },
      {
        key: 'scorers',
        header: 'Scorers',
        cell: (entry) => (
          <span className="text-caption text-muted">
            {entry.scorerNames.length > 0 ? entry.scorerNames.join(', ') : '—'}
          </span>
        ),
      },
      {
        key: 'score',
        header: 'Score / Result',
        cell: (entry) => {
          const line = scoreLine(entry)
          const result = entry.result?.description
          if (!line && !result) {
            return <span className="text-caption text-muted">—</span>
          }
          return (
            <div className="flex flex-col gap-0.5">
              {line ? (
                <span className="whitespace-nowrap text-body font-semibold tabular-nums text-foreground">
                  {line}
                </span>
              ) : null}
              {result ? (
                <span
                  className={
                    entry.result?.isTie
                      ? 'text-caption text-muted'
                      : 'text-caption font-semibold text-foreground'
                  }
                >
                  {result}
                </span>
              ) : null}
            </div>
          )
        },
      },
    ],
    [navigate, timeZone],
  )

  const exportCsv = useCallback(() => {
    if (!list.length) return
    const csv = toCsv<MatchListItem>(
      [
        {
          header: 'Starts',
          value: (entry) => formatMatchStart(entry.match.startsAt, timeZone),
        },
        { header: 'Team A', value: (entry) => entry.teamA.name },
        { header: 'Team B', value: (entry) => entry.teamB.name },
        { header: 'Venue', value: (entry) => entry.venue?.name },
        { header: 'City', value: (entry) => entry.venue?.city },
        { header: 'Tournament', value: (entry) => entry.tournamentName },
        { header: 'Format', value: (entry) => entry.match.format },
        { header: 'Status', value: (entry) => entry.match.status },
        {
          header: 'Scorers',
          value: (entry) => entry.scorerNames.join('; '),
        },
        { header: 'Scores', value: (entry) => scoreLine(entry) },
        { header: 'Result', value: (entry) => entry.result?.description },
      ],
      list,
    )
    downloadCsv('crickethub-matches', csv)
  }, [list, timeZone])

  const emptyState = filtersActive ? (
    <EmptyState
      title="No matches found"
      description="No matches fit the current tab and filters."
      action={
        <Button variant="outline" size="sm" onClick={clearFilters}>
          Clear filters
        </Button>
      }
    />
  ) : (
    <EmptyState
      title="No matches yet"
      description="Fixtures will appear here once they are scheduled."
    />
  )

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-title font-semibold text-foreground">Matches</h1>
          <p className="mt-1 text-body text-muted">
            Fixtures, live scores and results across your clubs.
          </p>
        </div>
        <Button onClick={() => navigate('/app/matches/new')}>
          <Plus className="size-4" aria-hidden="true" />
          New match
        </Button>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          value={tab}
          onValueChange={(value) => setTab(value as MatchListTab)}
          tabs={TABS}
          ariaLabel="Match tabs"
        />
        <SegmentedTabs
          value={view}
          onValueChange={(value) => setView(value as 'list' | 'calendar')}
          tabs={VIEWS}
          ariaLabel="Match views"
        />
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <Select
          label="Team"
          value={teamId}
          onValueChange={setTeamId}
          options={teamOptions}
          className="w-44"
        />
        <Select
          label="Tournament"
          value={tournamentId}
          onValueChange={setTournamentId}
          options={tournamentOptions}
          className="w-52"
        />
        <Select
          label="Venue"
          value={venueId}
          onValueChange={setVenueId}
          options={venueFilterOptions}
          className="w-44"
        />
        <Select
          label="Format"
          value={format}
          onValueChange={(value) => setFormat(value as 'all' | MatchFormat)}
          options={formatOptions}
          className="w-36"
        />
        <Select
          label="Status"
          value={statusFilter}
          onValueChange={(value) =>
            setStatusFilter(value as 'all' | MatchStatus)
          }
          options={statusOptions}
          className="w-40"
        />
        <Select
          label="Scorer"
          value={scorerUserId}
          onValueChange={setScorerUserId}
          options={scorerOptions}
          className="w-44"
        />
        <Input
          label="Date from"
          type="date"
          value={dateFrom}
          onChange={(event) => setDateFrom(event.target.value)}
          className="w-40"
        />
        <Input
          label="Date to"
          type="date"
          value={dateTo}
          onChange={(event) => setDateTo(event.target.value)}
          className="w-40"
        />
        {tab !== 'archived' && tab !== 'drafts' ? (
          <Checkbox
            label="Show archived"
            checked={includeArchived}
            onCheckedChange={(checked) => setIncludeArchived(checked === true)}
          />
        ) : null}
        {view === 'list' ? (
          <Button
            variant="outline"
            size="sm"
            className="ml-auto"
            onClick={exportCsv}
            disabled={list.length === 0}
          >
            <Download className="size-4" aria-hidden="true" />
            Export CSV
          </Button>
        ) : null}
      </div>

      {view === 'list' && selectedIds.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3 rounded-control border border-border bg-surface px-4 py-2.5">
          <span className="text-body font-medium text-foreground">
            {selectedIds.length} selected
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setScorerDialogOpen(true)}
          >
            <UserRound className="size-4" aria-hidden="true" />
            Assign scorers
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={cancellableSelectedCount === 0}
            onClick={() => {
              setCancelReason('')
              setCancelIds(
                list
                  .filter(
                    (entry) =>
                      selectedIds.includes(entry.match.id) &&
                      canCancelMatch(entry),
                  )
                  .map((entry) => entry.match.id),
              )
            }}
          >
            Cancel matches
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setSelectedIds([])}>
            <X className="size-4" aria-hidden="true" />
            Clear selection
          </Button>
        </div>
      ) : null}

      {isPending ? (
        <div
          className="flex flex-col gap-2"
          aria-busy="true"
          aria-label="Loading matches"
        >
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <Skeleton key={index} className="h-14 w-full" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Could not load matches.'
          }
          onRetry={() => refetch()}
        />
      ) : view === 'calendar' ? (
        <MatchCalendar
          rows={list}
          month={month}
          onMonthChange={setMonth}
          timeZone={timeZone}
        />
      ) : (
        <DataTable
          label="Matches"
          rows={list}
          columns={columns}
          getRowId={(entry) => entry.match.id}
          urlState
          selection={{
            selectedIds,
            onChange: setSelectedIds,
            rowLabel: (entry) =>
              `Select ${entry.teamA.name} versus ${entry.teamB.name}`,
          }}
          searchAccessors={[
            (entry) => entry.teamA.name,
            (entry) => entry.teamB.name,
            (entry) => entry.teamA.shortName,
            (entry) => entry.teamB.shortName,
            (entry) => entry.venue?.name ?? '',
            (entry) => entry.venue?.city ?? '',
            (entry) => entry.tournamentName ?? '',
            (entry) =>
              entry.match.matchNumber != null
                ? `#${entry.match.matchNumber}`
                : '',
          ]}
          searchPlaceholder="Search team, venue or tournament"
          emptyState={emptyState}
          noMatchesState={emptyState}
          actions={(entry) => {
            const canStart = canStartMatch(entry)
            return {
              label: `Row actions for ${entry.teamA.name} vs ${entry.teamB.name}`,
              items: [
                ...(canScoreMatch(entry)
                  ? [
                      {
                        id: 'score',
                        label: 'Score',
                        onSelect: () =>
                          navigate(`/app/matches/${entry.match.id}/score`),
                      },
                    ]
                  : []),
                {
                  id: 'view',
                  label: 'View match',
                  onSelect: () => navigate(`/app/matches/${entry.match.id}`),
                },
                ...(canEditMatch(entry)
                  ? [
                      {
                        id: 'edit',
                        label: 'Edit',
                        onSelect: () =>
                          navigate(`/app/matches/${entry.match.id}/edit`),
                      },
                    ]
                  : []),
                ...(entry.match.isArchived
                  ? []
                  : [
                      {
                        id: 'duplicate',
                        label: 'Duplicate',
                        onSelect: () =>
                          duplicateMutation.mutate(entry.match.id),
                      },
                    ]),
                ...(canStart
                  ? [
                      {
                        id: 'cancel',
                        label: 'Cancel',
                        variant: 'danger' as const,
                        onSelect: () => {
                          setCancelReason('')
                          setCancelIds([entry.match.id])
                        },
                      },
                    ]
                  : []),
                ...(canStart
                  ? [
                      {
                        id: 'start',
                        label: 'Start match',
                        onSelect: () => startMutation.mutate(entry.match.id),
                      },
                    ]
                  : []),
                ...(entry.match.isArchived
                  ? [
                      {
                        id: 'restore',
                        label: 'Restore',
                        onSelect: () => restoreMutation.mutate(entry.match.id),
                      },
                    ]
                  : [
                      {
                        id: 'archive',
                        label: 'Archive',
                        variant: 'danger' as const,
                        onSelect: () => archiveMutation.mutate(entry.match.id),
                      },
                    ]),
              ],
            }
          }}
        />
      )}

      <Dialog
        open={scorerDialogOpen}
        onOpenChange={(open) => {
          setScorerDialogOpen(open)
          if (!open) setScorerIds([])
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign scorers</DialogTitle>
            <DialogDescription>
              Pick one to three users to score the {selectedIds.length} selected
              match
              {selectedIds.length === 1 ? '' : 'es'}. Matches that already
              finished are skipped.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex max-h-72 flex-col gap-3 overflow-y-auto pr-1">
            {(users ?? []).map((user) => (
              <Checkbox
                key={user.id}
                label={user.name}
                description={user.email}
                checked={scorerIds.includes(user.id)}
                onCheckedChange={(checked) =>
                  setScorerIds((prev) =>
                    checked === true
                      ? [...prev, user.id]
                      : prev.filter((id) => id !== user.id),
                  )
                }
              />
            ))}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setScorerDialogOpen(false)
                setScorerIds([])
              }}
            >
              Cancel
            </Button>
            <Button
              disabled={scorerIds.length === 0 || bulkScorerMutation.isPending}
              onClick={() =>
                bulkScorerMutation.mutate({
                  matchIds: selectedIds,
                  scorerUserIds: scorerIds,
                })
              }
            >
              Assign to {selectedIds.length}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={cancelIds !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCancelIds(null)
            setCancelReason('')
          }
        }}
      >
        <DialogContent role="alertdialog">
          <DialogHeader>
            <DialogTitle>
              Cancel {cancelIds?.length === 1 ? 'match' : 'matches'}
            </DialogTitle>
            <DialogDescription>
              {cancelIds?.length === 1
                ? 'The match is marked cancelled with the reason below.'
                : 'The selected scheduled matches are marked cancelled with the reason below.'}
            </DialogDescription>
          </DialogHeader>
          <form
            className="mt-4 flex flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              const reason = cancelReason.trim()
              if (!reason || cancelIds == null) return
              cancelMutation.mutate({ matchIds: cancelIds, reason })
            }}
          >
            <label
              htmlFor="cancel-reason"
              className="block text-caption font-medium text-foreground"
            >
              Reason
              <span className="ml-0.5 text-danger" aria-hidden="true">
                *
              </span>
            </label>
            <textarea
              id="cancel-reason"
              rows={3}
              value={cancelReason}
              onChange={(event) => setCancelReason(event.target.value)}
              aria-required="true"
              className="w-full rounded-control border border-input-border bg-surface px-3 py-2 text-body text-foreground transition-colors placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              placeholder="e.g. Flooded outfield — no realistic start window"
            />
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setCancelIds(null)
                  setCancelReason('')
                }}
              >
                Back
              </Button>
              <Button
                type="submit"
                variant="danger"
                disabled={
                  cancelReason.trim() === '' || cancelMutation.isPending
                }
              >
                Cancel {cancelIds?.length === 1 ? 'match' : 'matches'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
