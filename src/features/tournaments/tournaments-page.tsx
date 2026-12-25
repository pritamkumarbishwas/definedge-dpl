import { useQuery } from '@tanstack/react-query'
import { CalendarDays, MapPin } from 'lucide-react'
import { Link } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Skeleton } from '@/components/ui/skeleton'
import { TeamAvatar } from '@/features/teams/team-avatar'
import { getServices } from '@/services'

function formatDay(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split('-').map(Number)
  const date = new Date(year, (month ?? 1) - 1, day ?? 1)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

function formatDateRange(start?: string, end?: string): string {
  if (!start || !end) return 'Dates TBA'
  return `${formatDay(start)} – ${formatDay(end)}`
}

export function TournamentsPage() {
  const {
    data: tournaments,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ['tournaments'],
    queryFn: () => getServices().tournaments.list(),
  })
  const { data: teams } = useQuery({
    queryKey: ['teams'],
    queryFn: () => getServices().teams.list(),
  })
  const teamById = new Map((teams ?? []).map((team) => [team.id, team]))

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <header>
        <h1 className="text-title font-semibold text-foreground">
          Tournaments
        </h1>
        <p className="mt-1 text-body text-muted">
          Cups and league tables across your clubs, with live standings.
        </p>
      </header>

      {isPending ? (
        <div
          className="grid gap-4 sm:grid-cols-2"
          aria-busy="true"
          aria-label="Loading tournaments"
        >
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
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
      ) : tournaments.length === 0 ? (
        <EmptyState
          title="No tournaments yet"
          description="Tournaments will appear here once they are created for your organization."
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {tournaments.map((tournament) => (
            <li key={tournament.id}>
              <Link
                to={`/app/tournaments/${tournament.id}`}
                className="group block h-full rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Card className="flex h-full flex-col gap-3 p-5 transition-colors group-hover:border-primary">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-body font-semibold text-foreground">
                      {tournament.name}
                    </h2>
                    <Badge variant="neutral">{tournament.format}</Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-muted">
                    {tournament.venue ? (
                      <span className="flex items-center gap-1.5">
                        <MapPin
                          className="size-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        {tournament.venue}
                      </span>
                    ) : null}
                    <span className="flex items-center gap-1.5">
                      <CalendarDays
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      {formatDateRange(
                        tournament.startDate,
                        tournament.endDate,
                      )}
                    </span>
                  </div>

                  <div className="mt-auto flex items-center gap-2 pt-1">
                    <span className="flex items-center gap-1.5">
                      {tournament.teamIds.slice(0, 5).map((teamId) => {
                        const team = teamById.get(teamId)
                        return team ? (
                          <TeamAvatar
                            key={teamId}
                            shortName={team.shortName}
                            color={team.color}
                            className="size-8 text-caption"
                          />
                        ) : null
                      })}
                    </span>
                    <span className="text-caption text-muted">
                      {tournament.teamIds.length} teams
                    </span>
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
