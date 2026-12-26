import { useQuery } from '@tanstack/react-query'
import { useMemo, type ReactNode } from 'react'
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
import { Card, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Stat } from '@/components/ui/stat'
import { useAuth } from '@/features/auth/auth-context'
import { MatchCard } from '@/features/public/match-card'
import { getServices, type MatchSummary } from '@/services'

export function DashboardPage() {
  const { session } = useAuth()
  const {
    data: matches,
    isPending,
    error,
    refetch,
  } = useQuery({
    queryKey: ['matches'],
    queryFn: () => getServices().matches.list(),
  })

  const all = matches ?? []
  const live = all.filter((entry) => entry.match.status === 'live')
  const upcoming = all
    .filter((entry) => entry.match.status === 'upcoming')
    .sort((a, b) => a.match.startsAt.localeCompare(b.match.startsAt))
  const results = all
    .filter((entry) => entry.match.status === 'completed')
    .sort((a, b) => b.match.startsAt.localeCompare(a.match.startsAt))

  const firstName = session?.user.name.split(' ')[0] ?? 'there'

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
      <header>
        <h1 className="text-title font-semibold text-foreground">
          Welcome back, {firstName}
        </h1>
        <p className="mt-1 text-body text-muted">
          Here&apos;s what&apos;s happening across your clubs right now.
        </p>
      </header>

      {isPending ? (
        <DashboardSkeleton />
      ) : error ? (
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Could not load matches.'
          }
          onRetry={() => refetch()}
        />
      ) : (
        <>
          <section
            aria-label="Club overview"
            className="grid gap-3 sm:grid-cols-3"
          >
            <Stat label="Live" value={live.length} hint="In play now" />
            <Stat
              label="Upcoming"
              value={upcoming.length}
              hint="Scheduled fixtures"
            />
            <Stat
              label="Completed"
              value={results.length}
              hint="Finished matches"
            />
          </section>

          <DashboardMatchSection
            title="Live now"
            matches={live}
            liveBadge
            emptyTitle="No matches are live"
            emptyDescription="Live scores appear here as soon as play begins."
          />
          <DashboardMatchSection
            title="Upcoming fixtures"
            matches={upcoming}
            emptyTitle="No upcoming fixtures"
            emptyDescription="Scheduled fixtures will show up here."
          />
          <DashboardMatchSection
            title="Recent results"
            matches={results}
            chart={<RecentResultsChart matches={results} />}
            emptyTitle="No recent results"
            emptyDescription="Completed match scores will appear here."
          />
        </>
      )}
    </div>
  )
}

function DashboardMatchSection({
  title,
  matches,
  liveBadge = false,
  chart,
  emptyTitle,
  emptyDescription,
}: {
  title: string
  matches: MatchSummary[]
  liveBadge?: boolean
  chart?: ReactNode
  emptyTitle: string
  emptyDescription?: string
}) {
  const headingId = `dashboard-${title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')}`

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2
          id={headingId}
          className="text-section-title font-semibold text-foreground"
        >
          {title}
        </h2>
        {liveBadge && matches.length > 0 ? (
          <Badge variant="live">{matches.length}</Badge>
        ) : null}
      </div>

      {chart}

      {matches.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {matches.map((summary) => (
            <MatchCard key={summary.match.id} summary={summary} />
          ))}
        </div>
      )}
    </section>
  )
}

/** Wins per team across the recent completed results. */
function RecentResultsChart({ matches }: { matches: MatchSummary[] }) {
  const palette = useChartPalette()

  const rows = useMemo(() => {
    const wins = new Map<string, number>()
    for (const entry of matches) {
      const winnerId = entry.result?.winnerTeamId
      if (!winnerId) continue
      const team = winnerId === entry.teamA.id ? entry.teamA : entry.teamB
      wins.set(team.shortName, (wins.get(team.shortName) ?? 0) + 1)
    }
    return [...wins.entries()]
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
  }, [matches])

  if (rows.length === 0) return null

  return (
    <Card>
      <CardContent className="p-4">
        <h3 className="mb-2 text-body font-semibold text-foreground">
          Wins in recent results
        </h3>
        <div
          className="h-48 w-full"
          role="img"
          aria-label="Bar chart of wins per team across recent completed matches."
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={rows}
              layout="vertical"
              margin={{ top: 4, right: 16, bottom: 0, left: 8 }}
            >
              <CartesianGrid stroke={palette.grid} horizontal={false} />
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
                dataKey="value"
                name="Wins"
                fill={palette.primary}
                radius={[0, 2, 2, 0]}
                maxBarSize={20}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  )
}

function DashboardSkeleton() {
  return (
    <div
      className="flex flex-col gap-8"
      aria-busy="true"
      aria-label="Loading dashboard"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
      {[0, 1].map((section) => (
        <div key={section} className="flex flex-col gap-3">
          <Skeleton className="h-5 w-40" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        </div>
      ))}
    </div>
  )
}
