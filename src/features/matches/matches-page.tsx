import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Plus } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/toast'
import { StatusBadge } from '@/features/public/match-card'
import { useTimeZone } from '@/features/settings/settings-context'
import { formatMatchStart } from '@/lib/date'
import { downloadCsv, toCsv } from '@/lib/csv'
import { cn } from '@/lib/utils'
import { getServices, type MatchSummary } from '@/services'
import type { Match, MatchStatus } from '@/types/domain'

import { MatchFormDialog } from './match-form-dialog'

const STATUS_FILTERS: ReadonlyArray<{
  value: MatchStatus | 'all'
  label: string
}> = [
  { value: 'all', label: 'All' },
  { value: 'live', label: 'Live' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
  { value: 'no-result', label: 'No result' },
]

function scoreLine(entry: MatchSummary): string {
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
  const statusFilter = useMemo<MatchStatus | 'all'>(() => {
    const value = searchParams.get('status')
    return STATUS_FILTERS.some((filter) => filter.value === value)
      ? (value as MatchStatus | 'all')
      : 'all'
  }, [searchParams])
  const setStatusFilter = useCallback(
    (value: MatchStatus | 'all') => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (value === 'all') {
            next.delete('status')
          } else {
            next.set('status', value)
          }
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )
  const [includeArchived, setIncludeArchived] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [editingMatch, setEditingMatch] = useState<Match | undefined>(undefined)

  const {
    data: matches,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ['matches', { includeArchived }],
    queryFn: () => getServices().matches.list({ includeArchived }),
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

  const filtered = useMemo(() => {
    if (!matches) return []
    return matches.filter(
      (entry) => statusFilter === 'all' || entry.match.status === statusFilter,
    )
  }, [matches, statusFilter])

  const columns = useMemo<Array<DataTableColumn<MatchSummary>>>(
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
              {entry.match.format}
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
        sortValue: (entry) => entry.match.venue,
        cell: (entry) => (
          <span className="text-caption text-muted">
            {entry.match.city
              ? `${entry.match.venue}, ${entry.match.city}`
              : entry.match.venue}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        sortable: true,
        sortValue: (entry) => entry.match.status,
        cell: (entry) => (
          <div className="flex items-center gap-1.5">
            <StatusBadge status={entry.match.status} />
            {entry.match.isArchived ? (
              <Badge variant="outline">Archived</Badge>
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
                  className={cn(
                    'text-caption',
                    entry.result?.isTie
                      ? 'text-muted'
                      : 'font-semibold text-foreground',
                  )}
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
    if (!filtered.length) return
    const csv = toCsv<MatchSummary>(
      [
        {
          header: 'Starts',
          value: (e) => formatMatchStart(e.match.startsAt, timeZone),
        },
        { header: 'Team A', value: (e) => e.teamA.name },
        { header: 'Team B', value: (e) => e.teamB.name },
        { header: 'Venue', value: (e) => e.match.venue },
        { header: 'City', value: (e) => e.match.city },
        { header: 'Format', value: (e) => e.match.format },
        { header: 'Status', value: (e) => e.match.status },
        { header: 'Scores', value: (e) => scoreLine(e) },
        { header: 'Result', value: (e) => e.result?.description },
      ],
      filtered,
    )
    downloadCsv('crickethub-matches', csv)
  }, [filtered, timeZone])

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-title font-semibold text-foreground">Matches</h1>
          <p className="mt-1 text-body text-muted">
            Fixtures, live scores and results across your clubs.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingMatch(undefined)
            setFormOpen(true)
          }}
        >
          <Plus className="size-4" aria-hidden="true" />
          New match
        </Button>
      </header>

      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Filter matches by status"
      >
        {STATUS_FILTERS.map((filter) => {
          const active = statusFilter === filter.value
          return (
            <button
              key={filter.value}
              type="button"
              onClick={() => setStatusFilter(filter.value)}
              aria-pressed={active}
              className={cn(
                'rounded-full px-3 py-1.5 text-caption font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-divider text-muted hover:text-foreground',
              )}
            >
              {filter.label}
            </button>
          )
        })}
      </div>

      {isPending ? (
        <div
          className="flex flex-col gap-2"
          aria-busy="true"
          aria-label="Loading matches"
        >
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Could not load matches.'
          }
          onRetry={() => refetch()}
        />
      ) : (
        <DataTable
          label="Matches"
          rows={filtered}
          columns={columns}
          getRowId={(entry) => entry.match.id}
          searchAccessors={[
            (entry) => entry.teamA.name,
            (entry) => entry.teamB.name,
            (entry) => entry.match.venue,
            (entry) => entry.match.city ?? '',
          ]}
          searchPlaceholder="Search team or venue"
          toolbar={
            <>
              <Checkbox
                label="Show archived"
                checked={includeArchived}
                onCheckedChange={(checked) =>
                  setIncludeArchived(checked === true)
                }
              />
              <Button
                variant="outline"
                size="sm"
                onClick={exportCsv}
                disabled={filtered.length === 0}
              >
                <Download className="size-4" aria-hidden="true" />
                Export CSV
              </Button>
            </>
          }
          emptyState={
            <EmptyState
              title="No matches yet"
              description="Fixtures will appear here once they are scheduled."
            />
          }
          noMatchesState={
            <EmptyState
              title="No matching matches"
              description="No matches fit your search or status filter."
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setStatusFilter('all')}
                >
                  Clear filters
                </Button>
              }
            />
          }
          actions={(entry) => ({
            label: `Row actions for ${entry.teamA.name} vs ${entry.teamB.name}`,
            items: [
              {
                id: 'view',
                label: 'View match',
                onSelect: () => navigate(`/app/matches/${entry.match.id}`),
              },
              {
                id: 'edit',
                label: 'Edit match',
                onSelect: () => {
                  setEditingMatch(entry.match)
                  setFormOpen(true)
                },
              },
              ...(entry.match.status === 'upcoming' && !entry.match.isArchived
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
          })}
        />
      )}

      <MatchFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        match={editingMatch}
        onSaved={() => invalidate()}
      />
    </div>
  )
}
