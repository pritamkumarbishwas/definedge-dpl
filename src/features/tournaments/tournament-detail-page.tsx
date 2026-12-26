import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, CalendarDays, MapPin, Trophy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { useChartPalette } from '@/components/charts/chart-colors'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { DataTable, type DataTableColumn } from '@/components/ui/data-table'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Menu } from '@/components/ui/menu'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/components/ui/toast'
import { MatchCard } from '@/features/public/match-card'
import { TeamAvatar } from '@/features/teams/team-avatar'
import { formatDateRange } from '@/lib/date'
import { cn } from '@/lib/utils'
import { getServices, type TournamentStanding } from '@/services'

import { TournamentFormDialog } from './tournament-form-dialog'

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

  const queryClient = useQueryClient()
  const { toast } = useToast()
  const palette = useChartPalette()
  const [formOpen, setFormOpen] = useState(false)

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: ['tournament', tournamentId],
    })
    void queryClient.invalidateQueries({ queryKey: ['tournaments'] })
  }

  const archiveMutation = useMutation({
    mutationFn: () => getServices().tournaments.archive(tournamentId ?? ''),
    onSuccess: () => {
      invalidate()
      toast({
        title: 'Tournament archived',
        description: 'The tournament was archived.',
        duration: 8000,
        action: {
          label: 'Undo',
          onClick: () => {
            void getServices()
              .tournaments.restore(tournamentId ?? '')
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
    mutationFn: () => getServices().tournaments.restore(tournamentId ?? ''),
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

  const pointsRows = useMemo(
    () =>
      (detail?.standings ?? []).map((row) => ({
        name: row.team.shortName,
        points: row.points.points,
      })),
    [detail],
  )

  const standingColumns = useMemo<
    Array<DataTableColumn<TournamentStanding>>
  >(() => {
    const rankById = new Map(
      (detail?.standings ?? []).map((row, index) => [row.team.id, index + 1]),
    )
    return [
      {
        key: 'rank',
        header: '#',
        className: 'w-10',
        cell: (row) => (
          <span className="text-muted tabular-nums">
            {rankById.get(row.team.id) ?? '—'}
          </span>
        ),
      },
      {
        key: 'team',
        header: 'Team',
        sortable: true,
        sortValue: (row) => row.team.name,
        cell: (row) => (
          <span className="flex items-center gap-2">
            <TeamAvatar
              shortName={row.team.shortName}
              color={row.team.color}
              photoUrl={row.team.photoUrl}
              className="size-7 text-caption"
            />
            <span className="font-medium text-foreground">{row.team.name}</span>
          </span>
        ),
      },
      {
        key: 'played',
        header: 'P',
        align: 'right',
        sortable: true,
        sortValue: (row) => row.points.played,
        cell: (row) => (
          <span className="tabular-nums">{row.points.played}</span>
        ),
      },
      {
        key: 'won',
        header: 'W',
        align: 'right',
        sortable: true,
        sortValue: (row) => row.points.won,
        cell: (row) => <span className="tabular-nums">{row.points.won}</span>,
      },
      {
        key: 'lost',
        header: 'L',
        align: 'right',
        sortable: true,
        sortValue: (row) => row.points.lost,
        cell: (row) => <span className="tabular-nums">{row.points.lost}</span>,
      },
      {
        key: 'tied',
        header: 'T',
        align: 'right',
        sortable: true,
        sortValue: (row) => row.points.tied,
        cell: (row) => <span className="tabular-nums">{row.points.tied}</span>,
      },
      {
        key: 'nrr',
        header: 'NRR',
        align: 'right',
        sortable: true,
        sortValue: (row) => row.points.netRunRate,
        cell: (row) => (
          <span className="tabular-nums">
            {formatNrr(row.points.netRunRate)}
          </span>
        ),
      },
      {
        key: 'points',
        header: 'Pts',
        align: 'right',
        sortable: true,
        sortValue: (row) => row.points.points,
        cell: (row) => (
          <span className="font-semibold tabular-nums text-foreground">
            {row.points.points}
          </span>
        ),
      },
    ]
  }, [detail])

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
                <div className="flex shrink-0 items-center gap-2">
                  <Badge variant="neutral">{detail.tournament.format}</Badge>
                  {detail.tournament.isArchived ? (
                    <Badge variant="outline">Archived</Badge>
                  ) : null}
                  <Menu
                    label="Tournament actions"
                    items={[
                      {
                        id: 'edit',
                        label: 'Edit tournament',
                        onSelect: () => setFormOpen(true),
                      },
                      ...(detail.tournament.isArchived
                        ? [
                            {
                              id: 'restore',
                              label: 'Restore',
                              onSelect: () => restoreMutation.mutate(),
                            },
                          ]
                        : [
                            {
                              id: 'archive',
                              label: 'Archive',
                              variant: 'danger' as const,
                              onSelect: () => archiveMutation.mutate(),
                            },
                          ]),
                    ]}
                  />
                </div>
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
                        photoUrl={row.team.photoUrl}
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
              <DataTable
                label="Tournament standings"
                rows={detail.standings}
                columns={standingColumns}
                getRowId={(row) => row.team.id}
                initialSort={{ key: 'points', direction: 'desc' }}
              />
            )}
          </section>

          {pointsRows.length > 0 ? (
            <section
              aria-labelledby="points-chart-heading"
              className="flex flex-col gap-3"
            >
              <h2
                id="points-chart-heading"
                className="text-section-title font-semibold text-foreground"
              >
                Points by team
              </h2>
              <Card>
                <CardContent className="p-4">
                  <div
                    className="w-full"
                    style={{
                      height: Math.max(160, pointsRows.length * 44),
                    }}
                    role="img"
                    aria-label="Bar chart of tournament points per team."
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={pointsRows}
                        layout="vertical"
                        margin={{ top: 4, right: 16, bottom: 0, left: 8 }}
                      >
                        <CartesianGrid
                          stroke={palette.grid}
                          horizontal={false}
                        />
                        <XAxis
                          type="number"
                          allowDecimals={false}
                          tick={{ fill: palette.axis, fontSize: 11 }}
                          stroke={palette.grid}
                        />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={44}
                          tick={{ fill: palette.axis, fontSize: 11 }}
                          stroke={palette.grid}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: palette.surface,
                            border: `1px solid ${palette.border}`,
                            borderRadius: 8,
                            color: palette.foreground,
                            fontSize: 12,
                          }}
                          cursor={{ fill: palette.grid, opacity: 0.4 }}
                        />
                        <Bar
                          dataKey="points"
                          name="Points"
                          fill={palette.primary}
                          radius={[0, 2, 2, 0]}
                          maxBarSize={24}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  {pointsRows.length > 0 ? (
                    <p className="mt-2 text-caption text-muted">
                      {(() => {
                        const leader = pointsRows.reduce((max, row) =>
                          row.points > max.points ? row : max,
                        )
                        return `Leader: ${leader.name} with ${leader.points} point${leader.points === 1 ? '' : 's'} across ${pointsRows.length} team${pointsRows.length === 1 ? '' : 's'}.`
                      })()}
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            </section>
          ) : null}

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
                          entry={entry}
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

      {detail ? (
        <TournamentFormDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          tournament={detail.tournament}
          onSaved={invalidate}
        />
      ) : null}
    </div>
  )
}
