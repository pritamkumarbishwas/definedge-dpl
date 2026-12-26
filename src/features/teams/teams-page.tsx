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
import { downloadCsv, toCsv } from '@/lib/csv'
import { getServices } from '@/services'
import type { Team } from '@/types/domain'

import { TeamAvatar } from './team-avatar'
import { TeamFormDialog } from './team-form-dialog'

export function TeamsPage() {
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
  const [editingTeam, setEditingTeam] = useState<Team | undefined>(undefined)

  const {
    data: teams,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ['teams', { includeArchived }],
    queryFn: () => getServices().teams.list({ includeArchived }),
  })

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['teams'] })
  }, [queryClient])

  const archiveMutation = useMutation({
    mutationFn: (teamId: string) => getServices().teams.archive(teamId),
    onSuccess: (team) => {
      invalidate()
      toast({
        title: 'Team archived',
        description: `${team.name} was archived.`,
        duration: 8000,
        action: {
          label: 'Undo',
          onClick: () => {
            void getServices()
              .teams.restore(team.id)
              .then(invalidate)
              .catch(() => undefined)
          },
        },
      })
    },
    onError: (err) => {
      toast({
        title: 'Could not archive team',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      })
    },
  })

  const restoreMutation = useMutation({
    mutationFn: (teamId: string) => getServices().teams.restore(teamId),
    onSuccess: () => {
      invalidate()
      toast({ title: 'Team restored', variant: 'success' })
    },
    onError: (err) => {
      toast({
        title: 'Could not restore team',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      })
    },
  })

  const columns = useMemo<Array<DataTableColumn<Team>>>(
    () => [
      {
        key: 'name',
        header: 'Team',
        sortable: true,
        sortValue: (team) => team.name,
        cell: (team) => (
          <div className="flex items-center gap-3">
            <TeamAvatar
              shortName={team.shortName}
              color={team.color}
              photoUrl={team.photoUrl}
            />
            <button
              type="button"
              onClick={() => navigate(`/app/teams/${team.id}`)}
              className="truncate text-left font-medium text-foreground underline-offset-2 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {team.name}
            </button>
          </div>
        ),
      },
      {
        key: 'shortName',
        header: 'Short name',
        sortable: true,
        sortValue: (team) => team.shortName,
        cell: (team) => (
          <span className="font-mono text-caption text-muted">
            {team.shortName}
          </span>
        ),
      },
      {
        key: 'venue',
        header: 'Home venue',
        sortable: true,
        sortValue: (team) => team.homeVenue ?? '',
        cell: (team) => (
          <span className="text-caption text-muted">
            {team.homeVenue ?? '—'}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        sortable: true,
        sortValue: (team) => (team.isArchived ? 'archived' : 'active'),
        cell: (team) =>
          team.isArchived ? (
            <Badge variant="outline">Archived</Badge>
          ) : (
            <Badge variant="success">Active</Badge>
          ),
      },
    ],
    [navigate],
  )

  const exportCsv = useCallback(() => {
    if (!teams?.length) return
    const csv = toCsv<Team>(
      [
        { header: 'Name', value: (t) => t.name },
        { header: 'Short name', value: (t) => t.shortName },
        { header: 'Home venue', value: (t) => t.homeVenue },
        {
          header: 'Status',
          value: (t) => (t.isArchived ? 'archived' : 'active'),
        },
      ],
      teams,
    )
    downloadCsv('crickethub-teams', csv)
  }, [teams])

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-title font-semibold text-foreground">Teams</h1>
          <p className="mt-1 text-body text-muted">
            The clubs and squads registered in your organization.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingTeam(undefined)
            setFormOpen(true)
          }}
        >
          <Plus className="size-4" aria-hidden="true" />
          New team
        </Button>
      </header>

      {isPending ? (
        <div
          className="flex flex-col gap-2"
          aria-busy="true"
          aria-label="Loading teams"
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Could not load teams.'
          }
          onRetry={() => refetch()}
        />
      ) : (
        <DataTable
          label="Teams"
          rows={teams ?? []}
          columns={columns}
          getRowId={(team) => team.id}
          urlState
          searchAccessors={[
            (team) => team.name,
            (team) => team.shortName,
            (team) => team.homeVenue ?? '',
          ]}
          searchPlaceholder="Search teams"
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
                disabled={!teams?.length}
              >
                <Download className="size-4" aria-hidden="true" />
                Export CSV
              </Button>
            </>
          }
          emptyState={
            <EmptyState
              title="No teams yet"
              description="Teams will appear here once they are added to your organization."
            />
          }
          noMatchesState={
            <EmptyState
              title="No matching teams"
              description="No teams match your search."
              action={
                includeArchived ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIncludeArchived(false)}
                  >
                    Hide archived teams
                  </Button>
                ) : undefined
              }
            />
          }
          actions={(team) => ({
            label: `Row actions for ${team.name}`,
            items: [
              {
                id: 'view',
                label: 'View team',
                onSelect: () => navigate(`/app/teams/${team.id}`),
              },
              {
                id: 'edit',
                label: 'Edit team',
                onSelect: () => {
                  setEditingTeam(team)
                  setFormOpen(true)
                },
              },
              ...(team.isArchived
                ? [
                    {
                      id: 'restore',
                      label: 'Restore',
                      onSelect: () => restoreMutation.mutate(team.id),
                    },
                  ]
                : [
                    {
                      id: 'archive',
                      label: 'Archive',
                      variant: 'danger' as const,
                      onSelect: () => archiveMutation.mutate(team.id),
                    },
                  ]),
            ],
          })}
        />
      )}

      <TeamFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        team={editingTeam}
        onSaved={() => invalidate()}
      />
    </div>
  )
}
