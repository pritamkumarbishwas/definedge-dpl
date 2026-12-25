import { useQuery } from '@tanstack/react-query'
import { MapPin } from 'lucide-react'
import { Link } from 'react-router'

import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Skeleton } from '@/components/ui/skeleton'
import { getServices } from '@/services'

import { TeamAvatar } from './team-avatar'

export function TeamsPage() {
  const {
    data: teams,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ['teams'],
    queryFn: () => getServices().teams.list(),
  })

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header>
        <h1 className="text-title font-semibold text-foreground">Teams</h1>
        <p className="mt-1 text-body text-muted">
          The clubs and squads registered in your organization.
        </p>
      </header>

      {isPending ? (
        <div
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          aria-busy="true"
          aria-label="Loading teams"
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : error ? (
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Could not load teams.'
          }
          onRetry={() => refetch()}
        />
      ) : teams.length === 0 ? (
        <EmptyState
          title="No teams yet"
          description="Teams will appear here once they are added to your organization."
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {teams.map((team) => (
            <li key={team.id}>
              <Link
                to={`/app/teams/${team.id}`}
                className="group block rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Card className="flex h-full items-center gap-4 p-5 transition-colors group-hover:border-primary">
                  <TeamAvatar shortName={team.shortName} color={team.color} />
                  <div className="min-w-0">
                    <p className="truncate text-body font-semibold text-foreground">
                      {team.name}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-caption text-muted">
                      <MapPin
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {team.homeVenue ?? 'No home venue'}
                      </span>
                    </p>
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
