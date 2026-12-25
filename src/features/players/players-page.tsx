import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { Link } from 'react-router'
import { useMemo, useState } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { getServices } from '@/services'
import type { Player, PlayerRole } from '@/types/domain'

import { PlayerAvatar } from './player-avatar'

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
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<PlayerRole | 'all'>('all')

  const {
    data: players,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ['players'],
    queryFn: () => getServices().players.list(),
  })

  const filtered = useMemo(() => {
    if (!players) return []
    const query = search.trim().toLowerCase()
    return players.filter((player) => {
      const matchesRole = roleFilter === 'all' || player.role === roleFilter
      const matchesSearch =
        query === '' || player.name.toLowerCase().includes(query)
      return matchesRole && matchesSearch
    })
  }, [players, search, roleFilter])

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header>
        <h1 className="text-title font-semibold text-foreground">Players</h1>
        <p className="mt-1 text-body text-muted">
          Everyone registered across your clubs.
        </p>
      </header>

      <div className="flex flex-col gap-3">
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name"
            aria-label="Search players by name"
            className="pl-9"
          />
        </div>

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
      </div>

      {isPending ? (
        <div
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
          aria-busy="true"
          aria-label="Loading players"
        >
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Could not load players.'
          }
          onRetry={() => refetch()}
        />
      ) : players.length === 0 ? (
        <EmptyState
          title="No players yet"
          description="Players will appear here once they are added to your clubs."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching players"
          description="No players match your search or role filter."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch('')
                setRoleFilter('all')
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((player) => (
            <li key={player.id}>
              <Link
                to={`/app/players/${player.id}`}
                className="group block h-full rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Card className="flex h-full items-center gap-3 p-4 transition-colors group-hover:border-primary">
                  <PlayerAvatar name={player.name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-body font-medium text-foreground">
                      {player.name}
                    </p>
                    <p className="mt-0.5 truncate text-caption text-muted">
                      {styleSummary(player) || 'No style on file'}
                    </p>
                  </div>
                  <Badge variant="neutral">{ROLE_LABEL[player.role]}</Badge>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
