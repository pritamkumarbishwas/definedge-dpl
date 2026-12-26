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
import { cn } from '@/lib/utils'
import { getServices } from '@/services'
import type { Player, PlayerRole } from '@/types/domain'

import { PlayerAvatar } from './player-avatar'
import { PlayerFormDialog } from './player-form-dialog'

const ROLE_FILTERS: ReadonlyArray<{
  value: PlayerRole | 'all'
  label: string
}> = [
  { value: 'all', label: 'All' },
  { value: 'batter', label: 'Batters' },
  { value: 'bowler', label: 'Bowlers' },
  { value: 'all-rounder', label: 'All-rounders' },
  { value: 'wicket-keeper', label: 'Wicket-keepers' },
]

const ROLE_LABEL: Record<PlayerRole, string> = {
  batter: 'Batter',
  bowler: 'Bowler',
  'all-rounder': 'All-rounder',
  'wicket-keeper': 'Wicket-keeper',
}

function styleSummary(player: Player): string {
  const parts: string[] = []
  if (player.battingStyle) {
    parts.push(
      `${player.battingStyle === 'right-hand' ? 'Right' : 'Left'}-hand bat`,
    )
  }
  if (player.bowlingStyle) {
    parts.push(
      player.bowlingStyle.charAt(0).toUpperCase() +
        player.bowlingStyle.slice(1),
    )
  }
  return parts.join(' · ')
}

export function PlayersPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const roleParam = searchParams.get('role')
  const roleFilter = ROLE_FILTERS.some((entry) => entry.value === roleParam)
    ? (roleParam as PlayerRole | 'all')
    : 'all'
  const includeArchived = searchParams.get('archived') === '1'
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
  const setRoleFilter = useCallback(
    (value: PlayerRole | 'all') =>
      patchParams({ role: value === 'all' ? null : value }),
    [patchParams],
  )
  const setIncludeArchived = useCallback(
    (checked: boolean) => patchParams({ archived: checked ? '1' : null }),
    [patchParams],
  )
  const [formOpen, setFormOpen] = useState(false)
  const [editingPlayer, setEditingPlayer] = useState<Player | undefined>(
    undefined,
  )

  const {
    data: players,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ['players', { includeArchived }],
    queryFn: () => getServices().players.list({ includeArchived }),
  })

  const invalidate = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['players'] })
  }, [queryClient])

  const archiveMutation = useMutation({
    mutationFn: (playerId: string) => getServices().players.archive(playerId),
    onSuccess: (player) => {
      invalidate()
      toast({
        title: 'Player archived',
        description: `${player.name} was archived.`,
        duration: 8000,
        action: {
          label: 'Undo',
          onClick: () => {
            void getServices()
              .players.restore(player.id)
              .then(invalidate)
              .catch(() => undefined)
          },
        },
      })
    },
    onError: (err) => {
      toast({
        title: 'Could not archive player',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      })
    },
  })

  const restoreMutation = useMutation({
    mutationFn: (playerId: string) => getServices().players.restore(playerId),
    onSuccess: () => {
      invalidate()
      toast({ title: 'Player restored', variant: 'success' })
    },
    onError: (err) => {
      toast({
        title: 'Could not restore player',
        description: err instanceof Error ? err.message : undefined,
        variant: 'danger',
      })
    },
  })

  const filtered = useMemo(() => {
    if (!players) return []
    return players.filter(
      (player) => roleFilter === 'all' || player.role === roleFilter,
    )
  }, [players, roleFilter])

  const columns = useMemo<Array<DataTableColumn<Player>>>(
    () => [
      {
        key: 'name',
        header: 'Player',
        sortable: true,
        sortValue: (player) => player.name,
        cell: (player) => (
          <div className="flex items-center gap-3">
            <PlayerAvatar name={player.name} photoUrl={player.photoUrl} />
            <div className="flex min-w-0 flex-col">
              <button
                type="button"
                onClick={() => navigate(`/app/players/${player.id}`)}
                className="truncate text-left font-medium text-foreground underline-offset-2 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {player.name}
              </button>
              <span className="truncate text-caption text-muted">
                {styleSummary(player) || 'No style on file'}
              </span>
            </div>
          </div>
        ),
      },
      {
        key: 'role',
        header: 'Role',
        sortable: true,
        sortValue: (player) => ROLE_LABEL[player.role],
        cell: (player) => (
          <Badge variant="neutral">{ROLE_LABEL[player.role]}</Badge>
        ),
      },
      {
        key: 'style',
        header: 'Style',
        cell: (player) => (
          <span className="text-caption text-muted">
            {styleSummary(player) || '—'}
          </span>
        ),
      },
      {
        key: 'flags',
        header: 'Flags',
        cell: (player) => (
          <div className="flex flex-wrap items-center gap-1.5">
            {player.isMinor ? <Badge variant="info">Minor</Badge> : null}
            {player.profilePrivate ? (
              <Badge variant="outline">Private</Badge>
            ) : null}
            {player.isArchived ? (
              <Badge variant="outline">Archived</Badge>
            ) : null}
            {!player.isMinor && !player.profilePrivate && !player.isArchived ? (
              <span className="text-caption text-muted">—</span>
            ) : null}
          </div>
        ),
      },
    ],
    [navigate],
  )

  const exportCsv = useCallback(() => {
    if (!filtered.length) return
    const csv = toCsv<Player>(
      [
        { header: 'Name', value: (p) => p.name },
        { header: 'Role', value: (p) => ROLE_LABEL[p.role] },
        { header: 'Batting style', value: (p) => p.battingStyle },
        { header: 'Bowling style', value: (p) => p.bowlingStyle },
        { header: 'Minor', value: (p) => (p.isMinor ? 'yes' : 'no') },
        {
          header: 'Private profile',
          value: (p) => (p.profilePrivate ? 'yes' : 'no'),
        },
        {
          header: 'Status',
          value: (p) => (p.isArchived ? 'archived' : 'active'),
        },
      ],
      filtered,
    )
    downloadCsv('crickethub-players', csv)
  }, [filtered])

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-title font-semibold text-foreground">Players</h1>
          <p className="mt-1 text-body text-muted">
            Everyone registered across your clubs.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingPlayer(undefined)
            setFormOpen(true)
          }}
        >
          <Plus className="size-4" aria-hidden="true" />
          Add player
        </Button>
      </header>

      <div
        className="flex flex-wrap gap-2"
        role="group"
        aria-label="Filter players by role"
      >
        {ROLE_FILTERS.map((filter) => {
          const active = roleFilter === filter.value
          return (
            <button
              key={filter.value}
              type="button"
              onClick={() => setRoleFilter(filter.value)}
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
          aria-label="Loading players"
        >
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Could not load players.'
          }
          onRetry={() => refetch()}
        />
      ) : (
        <DataTable
          label="Players"
          rows={filtered}
          columns={columns}
          getRowId={(player) => player.id}
          urlState
          searchAccessors={[
            (player) => player.name,
            (player) => player.bowlingStyle ?? '',
          ]}
          searchPlaceholder="Search by name"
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
              title="No players yet"
              description="Players will appear here once they are added to your clubs."
            />
          }
          noMatchesState={
            <EmptyState
              title="No matching players"
              description="No players match your search or role filter."
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setRoleFilter('all')}
                >
                  Clear filters
                </Button>
              }
            />
          }
          actions={(player) => ({
            label: `Row actions for ${player.name}`,
            items: [
              {
                id: 'view',
                label: 'View player',
                onSelect: () => navigate(`/app/players/${player.id}`),
              },
              {
                id: 'edit',
                label: 'Edit player',
                onSelect: () => {
                  setEditingPlayer(player)
                  setFormOpen(true)
                },
              },
              ...(player.isArchived
                ? [
                    {
                      id: 'restore',
                      label: 'Restore',
                      onSelect: () => restoreMutation.mutate(player.id),
                    },
                  ]
                : [
                    {
                      id: 'archive',
                      label: 'Archive',
                      variant: 'danger' as const,
                      onSelect: () => archiveMutation.mutate(player.id),
                    },
                  ]),
            ],
          })}
        />
      )}

      <PlayerFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        player={editingPlayer}
        onSaved={() => invalidate()}
      />
    </div>
  )
}
