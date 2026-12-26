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
import type { MatchFormat } from '@/types/domain'

import { MatchCalendar } from './match-calendar'

const TABS: Array<{ value: MatchListTab; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'live', label: 'Live' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
  { value: 'drafts', label: 'Drafts' },
  { value: 'archived', label: 'Archived' },
]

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

export function MatchesPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const timeZone = useTimeZone()
  const [searchParams, setSearchParams] = useSearchParams()

  const [teamId, setTeamId] = useState('all')
  const [tournamentId, setTournamentId] = useState('all')
  const [format, setFormat] = useState<'all' | MatchFormat>('all')
  const [includeArchived, setIncludeArchived] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [scorerDialogOpen, setScorerDialogOpen] = useState(false)
  const [scorerIds, setScorerIds] = useState<string[]>([])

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

  const filters = useMemo<MatchFilters>(
    () => ({
      tab,
      teamId: teamId === 'all' ? undefined : teamId,
      tournamentId: tournamentId === 'all' ? undefined : tournamentId,
      format: format === 'all' ? undefined : format,
      includeArchived:
        tab !== 'archived' && tab !== 'drafts' && includeArchived
          ? true
          : undefined,
    }),
    [tab, teamId, tournamentId, format, includeArchived],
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
  const { data: users } = useQuery({
    queryKey: ['users'],
    queryFn: () => getServices().users.list(),
    enabled: scorerDialogOpen,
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

  const list = useMemo(() => rows ?? [], [rows])
  const filtersActive =
    teamId !== 'all' ||
    tournamentId !== 'all' ||
    format !== 'all' ||
    includeArchived ||
    tab !== 'all'

  const clearFilters = useCallback(() => {
    setTeamId('all')
    setTournamentId('all')
    setFormat('all')
    setIncludeArchived(false)
  }, [])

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
          label="Format"
          value={format}
          onValueChange={(value) => setFormat(value as 'all' | MatchFormat)}
          options={formatOptions}
          className="w-36"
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
            const canStart =
              !entry.match.isDraft &&
              !entry.match.isArchived &&
              (entry.match.status === 'scheduled' ||
                entry.match.status === 'toss-done')
            return {
              label: `Row actions for ${entry.teamA.name} vs ${entry.teamB.name}`,
              items: [
                {
                  id: 'view',
                  label: 'View match',
                  onSelect: () => navigate(`/app/matches/${entry.match.id}`),
                },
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
    </div>
  )
}
