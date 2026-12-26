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
import { TeamAvatar } from '@/features/teams/team-avatar'
import { formatDateRange } from '@/lib/date'
import { downloadCsv, toCsv } from '@/lib/csv'
import { getServices } from '@/services'
import type { Tournament } from '@/types/domain'

import { TournamentFormDialog } from './tournament-form-dialog'

export function TournamentsPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const includeArchived = searchParams.get('archived') === '1'
  const setIncludeArchived = useCallback(
    (checked: boolean) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (checked) next.set('archived', '1')
          else next.delete('archived')
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )
  const [formOpen, setFormOpen] = useState(false)
  const [editingTournament, setEditingTournament] = useState<
    Tournament | undefined
  >(undefined)

  const {
    data: tournaments,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ['tournaments', { includeArchived }],
    queryFn: () => getServices().tournaments.list({ includeArchived }),
  })
  const { data: teams } = useQuery({
    queryKey: ['teams'],
    queryFn: () => getServices().teams.list(),
  })
  const teamById = useMemo(
    () => new Map((teams ?? []).map((team) => [team.id, team])),
    [teams],
  )

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['tournaments'] })
  }, [queryClient])

  const archiveMutation = useMutation({
    mutationFn: (tournamentId: string) =>
      getServices().tournaments.archive(tournamentId),
    onSuccess: (tournament) => {
      invalidate()
      toast({
        title: 'Tournament archived',
        description: `${tournament.name} was archived.`,
        duration: 8000,
        action: {
          label: 'Undo',
          onClick: () => {
            void getServices()
              .tournaments.restore(tournament.id)
              .then(invalidate)
              .catch(() => undefined)
          },
        },
      })
    },
    onError: (err) => {
      toast({
        title: 'Could not archive tournament',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      })
    },
  })

  const restoreMutation = useMutation({
    mutationFn: (tournamentId: string) =>
      getServices().tournaments.restore(tournamentId),
    onSuccess: () => {
      invalidate()
      toast({ title: 'Tournament restored', variant: 'success' })
    },
    onError: (err) => {
      toast({
        title: 'Could not restore tournament',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      })
    },
  })

  const columns = useMemo<Array<DataTableColumn<Tournament>>>(
    () => [
      {
        key: 'name',
        header: 'Tournament',
        sortable: true,
        sortValue: (tournament) => tournament.name,
        cell: (tournament) => (
          <button
            type="button"
            onClick={() => navigate(`/app/tournaments/${tournament.id}`)}
            className="text-left font-medium text-foreground underline-offset-2 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {tournament.name}
          </button>
        ),
      },
      {
        key: 'format',
        header: 'Format',
        sortable: true,
        sortValue: (tournament) => tournament.format,
        cell: (tournament) => (
          <Badge variant="neutral">{tournament.format}</Badge>
        ),
      },
      {
        key: 'venue',
        header: 'Venue',
        sortable: true,
        sortValue: (tournament) => tournament.venue ?? '',
        cell: (tournament) => (
          <span className="text-caption text-muted">
            {tournament.venue ?? '—'}
          </span>
        ),
      },
      {
        key: 'dates',
        header: 'Dates',
        sortable: true,
        sortValue: (tournament) => tournament.startDate ?? '',
        cell: (tournament) => (
          <span className="whitespace-nowrap text-caption text-muted">
            {formatDateRange(tournament.startDate, tournament.endDate)}
          </span>
        ),
      },
      {
        key: 'teams',
        header: 'Teams',
        sortable: true,
        sortValue: (tournament) => tournament.teamIds.length,
        cell: (tournament) => (
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1">
              {tournament.teamIds.slice(0, 5).map((teamId) => {
                const team = teamById.get(teamId)
                return team ? (
                  <TeamAvatar
                    key={teamId}
                    shortName={team.shortName}
                    color={team.color}
                    photoUrl={team.photoUrl}
                    className="size-7 text-caption"
                  />
                ) : null
              })}
            </span>
            <span className="text-caption text-muted">
              {tournament.teamIds.length}
            </span>
          </div>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        sortable: true,
        sortValue: (tournament) =>
          tournament.isArchived ? 'archived' : 'active',
        cell: (tournament) =>
          tournament.isArchived ? (
            <Badge variant="outline">Archived</Badge>
          ) : (
            <Badge variant="success">Active</Badge>
          ),
      },
    ],
    [navigate, teamById],
  )

  const exportCsv = useCallback(() => {
    if (!tournaments?.length) return
    const csv = toCsv<Tournament>(
      [
        { header: 'Name', value: (t) => t.name },
        { header: 'Format', value: (t) => t.format },
        { header: 'Venue', value: (t) => t.venue },
        { header: 'Start', value: (t) => t.startDate },
        { header: 'End', value: (t) => t.endDate },
        { header: 'Teams', value: (t) => t.teamIds.length },
        {
          header: 'Status',
          value: (t) => (t.isArchived ? 'archived' : 'active'),
        },
      ],
      tournaments,
    )
    downloadCsv('crickethub-tournaments', csv)
  }, [tournaments])

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-title font-semibold text-foreground">
            Tournaments
          </h1>
          <p className="mt-1 text-body text-muted">
            Cups and league tables across your clubs, with live standings.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingTournament(undefined)
            setFormOpen(true)
          }}
        >
          <Plus className="size-4" aria-hidden="true" />
          New tournament
        </Button>
      </header>

      {isPending ? (
        <div
          className="flex flex-col gap-2"
          aria-busy="true"
          aria-label="Loading tournaments"
        >
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          message={
            error instanceof Error
              ? error.message
              : 'Could not load tournaments.'
          }
          onRetry={() => refetch()}
        />
      ) : (
        <DataTable
          label="Tournaments"
          rows={tournaments ?? []}
          columns={columns}
          getRowId={(tournament) => tournament.id}
          urlState
          searchAccessors={[
            (tournament) => tournament.name,
            (tournament) => tournament.venue ?? '',
          ]}
          searchPlaceholder="Search tournaments"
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
                disabled={!tournaments?.length}
              >
                <Download className="size-4" aria-hidden="true" />
                Export CSV
              </Button>
            </>
          }
          emptyState={
            <EmptyState
              title="No tournaments yet"
              description="Tournaments will appear here once they are created for your organization."
            />
          }
          noMatchesState={
            <EmptyState
              title="No matching tournaments"
              description="No tournaments match your search."
              action={
                includeArchived ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIncludeArchived(false)}
                  >
                    Hide archived tournaments
                  </Button>
                ) : undefined
              }
            />
          }
          actions={(tournament) => ({
            label: `Row actions for ${tournament.name}`,
            items: [
              {
                id: 'view',
                label: 'View standings',
                onSelect: () => navigate(`/app/tournaments/${tournament.id}`),
              },
              {
                id: 'edit',
                label: 'Edit tournament',
                onSelect: () => {
                  setEditingTournament(tournament)
                  setFormOpen(true)
                },
              },
              ...(tournament.isArchived
                ? [
                    {
                      id: 'restore',
                      label: 'Restore',
                      onSelect: () => restoreMutation.mutate(tournament.id),
                    },
                  ]
                : [
                    {
                      id: 'archive',
                      label: 'Archive',
                      variant: 'danger' as const,
                      onSelect: () => archiveMutation.mutate(tournament.id),
                    },
                  ]),
            ],
          })}
        />
      )}

      <TournamentFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        tournament={editingTournament}
        onSaved={() => invalidate()}
      />
    </div>
  )
}
