import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, CalendarDays, MapPin, Trophy } from 'lucide-react'
import { Link, useParams } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { MatchCard } from '@/features/public/match-card'
import { TeamAvatar } from '@/features/teams/team-avatar'
import { cn } from '@/lib/utils'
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

function formatNrr(nrr: number): string {
  return `${nrr > 0 ? '+' : ''}${nrr.toFixed(2)}`
}

export function TournamentDetailPage() {
  const { tournamentId } = useParams<{ tournamentId: string }>()
  const {
    data: detail,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ['tournament', tournamentId],
    queryFn: () => getServices().tournaments.get(tournamentId ?? ''),
    enabled: Boolean(tournamentId),
  })
  const { data: matches } = useQuery({
    queryKey: ['matches'],
    queryFn: () => getServices().matches.list(),
  })
  const tournamentMatches = (matches ?? []).filter(
    (entry) => entry.match.tournamentId === tournamentId,
  )

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <Link
        to="/app/tournaments"
        className={cn(
          buttonVariants({ variant: 'ghost', size: 'sm' }),
          '-ml-2 self-start',
        )}
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to tournaments
      </Link>

      {isPending ? (
        <div
          className="flex flex-col gap-4"
          aria-busy="true"
          aria-label="Loading tournament"
        >
          <Skeleton className="h-32" />
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-48" />
        </div>
      ) : error ? (
        <ErrorState
          message={
            error instanceof Error
              ? error.message
              : 'Could not load tournament.'
          }
          onRetry={() => refetch()}
        />
      ) : detail ? (
        <>
          <Card>
            <CardContent className="flex flex-col gap-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-primary-tint text-primary">
                    <Trophy className="size-5" aria-hidden="true" />
                  </span>
                  <h1 className="truncate text-title font-semibold text-foreground">
                    {detail.tournament.name}
                  </h1>
                </div>
                <Badge variant="neutral">{detail.tournament.format}</Badge>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-muted">
                {detail.tournament.venue ? (
                  <span className="flex items-center gap-1.5">
                    <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                    {detail.tournament.venue}
                  </span>
                ) : null}
                <span className="flex items-center gap-1.5">
                  <CalendarDays
                    className="size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  {formatDateRange(
                    detail.tournament.startDate,
                    detail.tournament.endDate,
                  )}
                </span>
                <span>
                  Win {detail.tournament.pointsPerWin} pts · Tie{' '}
                  {detail.tournament.pointsPerTie}{' '}
                  {detail.tournament.pointsPerTie === 1 ? 'pt' : 'pts'}
                </span>
              </div>

              {detail.standings.length > 0 ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {detail.standings.map((row) => (
                    <span
                      key={row.team.id}
                      className="flex items-center gap-1.5"
                    >
                      <TeamAvatar
                        shortName={row.team.shortName}
                        color={row.team.color}
                        className="size-7 text-caption"
                      />
                      <span className="text-caption text-foreground">
                        {row.team.name}
                      </span>
                    </span>
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <section
            aria-labelledby="standings-heading"
            className="flex flex-col gap-3"
          >
            <h2
              id="standings-heading"
              className="text-section-title font-semibold text-foreground"
            >
              Standings
            </h2>
            {detail.standings.length === 0 ? (
              <EmptyState
                title="No standings yet"
                description="Points will appear here once matches in this tournament are played."
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">#</TableHead>
                    <TableHead>Team</TableHead>
                    <TableHead className="text-right">P</TableHead>
                    <TableHead className="text-right">W</TableHead>
                    <TableHead className="text-right">L</TableHead>
                    <TableHead className="text-right">T</TableHead>
                    <TableHead className="text-right">NRR</TableHead>
                    <TableHead className="text-right">Pts</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {detail.standings.map((row, index) => (
                    <TableRow key={row.team.id}>
                      <TableCell className="text-muted tabular-nums">
                        {index + 1}
                      </TableCell>
                      <TableCell>
                        <span className="flex items-center gap-2">
                          <TeamAvatar
                            shortName={row.team.shortName}
                            color={row.team.color}
                            className="size-7 text-caption"
                          />
                          <span className="font-medium text-foreground">
                            {row.team.name}
                          </span>
                        </span>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.points.played}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.points.won}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.points.lost}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.points.tied}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatNrr(row.points.netRunRate)}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums text-foreground">
                        {row.points.points}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </section>

          <section
            aria-labelledby="fixtures-heading"
            className="flex flex-col gap-3"
          >
            <h2
              id="fixtures-heading"
              className="text-section-title font-semibold text-foreground"
            >
              Fixtures
            </h2>
            {matches ? (
              tournamentMatches.length === 0 ? (
                <EmptyState
                  title="No fixtures yet"
                  description="Matches assigned to this tournament will appear here."
                />
              ) : (
                <ul className="grid gap-4 sm:grid-cols-2">
                  {tournamentMatches.map((entry) => (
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
              )
            ) : (
              <Skeleton className="h-32" />
            )}
          </section>
        </>
      ) : null}
    </div>
  )
}
