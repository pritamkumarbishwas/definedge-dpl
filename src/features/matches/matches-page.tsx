import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { Link } from 'react-router'
import { useMemo, useState } from 'react'

import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { MatchCard } from '@/features/public/match-card'
import { cn } from '@/lib/utils'
import { getServices } from '@/services'
import type { MatchStatus } from '@/types/domain'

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

export function MatchesPage() {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<MatchStatus | 'all'>('all')

  const {
    data: matches,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ['matches'],
    queryFn: () => getServices().matches.list(),
  })

  const filtered = useMemo(() => {
    if (!matches) return []
    const query = search.trim().toLowerCase()
    return matches.filter((entry) => {
      const matchesStatus =
        statusFilter === 'all' || entry.match.status === statusFilter
      const matchesSearch =
        query === '' ||
        entry.teamA.name.toLowerCase().includes(query) ||
        entry.teamB.name.toLowerCase().includes(query) ||
        entry.match.venue.toLowerCase().includes(query)
      return matchesStatus && matchesSearch
    })
  }, [matches, search, statusFilter])

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header>
        <h1 className="text-title font-semibold text-foreground">Matches</h1>
        <p className="mt-1 text-body text-muted">
          Fixtures, live scores and results across your clubs.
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
            placeholder="Search team or venue"
            aria-label="Search matches by team or venue"
            className="pl-9"
          />
        </div>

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
      </div>

      {isPending ? (
        <div
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          aria-busy="true"
          aria-label="Loading matches"
        >
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-44" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Could not load matches.'
          }
          onRetry={() => refetch()}
        />
      ) : matches.length === 0 ? (
        <EmptyState
          title="No matches yet"
          description="Fixtures will appear here once they are scheduled."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching matches"
          description="No matches fit your search or status filter."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch('')
                setStatusFilter('all')
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((entry) => (
            <li key={entry.match.id}>
              <Link
                to={`/app/matches/${entry.match.id}`}
                className="group block h-full rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <MatchCard
                  summary={entry}
                  className="transition-colors group-hover:border-primary"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
