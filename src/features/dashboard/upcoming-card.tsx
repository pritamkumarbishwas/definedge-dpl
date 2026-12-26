import { useQuery } from '@tanstack/react-query'
import { CalendarDays, Check, CircleAlert, MapPin } from 'lucide-react'
import { useNavigate } from 'react-router'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useTimeZone } from '@/features/settings/settings-context'
import { formatMatchStart } from '@/lib/date'
import { getServices, type UpcomingMatchRow } from '@/services'

import { DashboardSection } from './dashboard-section'

function UpcomingMatchItem({ row }: { row: UpcomingMatchRow }) {
  const navigate = useNavigate()
  const timeZone = useTimeZone()
  const detailPath = `/app/matches/${row.match.id}`
  const xiComplete = row.xiReadyA && row.xiReadyB

  return (
    <li className="flex flex-col gap-2.5 py-3.5 first:pt-1 last:pb-1">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => navigate(detailPath)}
            className="truncate text-left font-semibold text-foreground underline-offset-2 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {row.teamA.name} <span className="font-normal text-muted">vs</span>{' '}
            {row.teamB.name}
          </button>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-caption text-muted">
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="size-3" aria-hidden="true" />
              {formatMatchStart(row.match.startsAt, timeZone)}
            </span>
            {row.venueName ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3" aria-hidden="true" />
                {row.venueName}
              </span>
            ) : null}
          </div>
        </div>
        {row.tournamentName ? (
          <Badge variant="info">
            {row.tournamentName}
            {row.stage ? ` · ${row.stage}` : ''}
          </Badge>
        ) : (
          <Badge variant="neutral">Friendly</Badge>
        )}
      </div>

      <div className="grid gap-1.5 text-caption sm:grid-cols-2">
        <span
          className={
            xiComplete
              ? 'inline-flex items-center gap-1.5 font-medium text-success'
              : 'inline-flex items-center gap-1.5 font-medium text-warning'
          }
        >
          {xiComplete ? (
            <Check className="size-3.5" aria-hidden="true" />
          ) : (
            <CircleAlert className="size-3.5" aria-hidden="true" />
          )}
          {xiComplete ? 'Playing XIs set' : 'Playing XIs not set'}
        </span>
        <span className="text-muted">
          {row.tossConducted
            ? `Toss: ${row.tossWinnerName} won`
            : 'Toss pending'}
        </span>
        <span className="text-muted">
          {row.scorerName ? `Scorer: ${row.scorerName}` : 'No scorer assigned'}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!xiComplete ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate(detailPath)}
          >
            Set XI
          </Button>
        ) : null}
        {!row.scorerName ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate(detailPath)}
          >
            Assign scorer
          </Button>
        ) : null}
        <Button size="sm" variant="ghost" onClick={() => navigate(detailPath)}>
          Open
        </Button>
      </div>
    </li>
  )
}

export function UpcomingCard() {
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['dashboard', 'upcoming'],
    queryFn: () => getServices().dashboard.getUpcomingMatches(),
  })
  const rows = data ?? []

  return (
    <DashboardSection
      title="Upcoming fixtures"
      icon={<CalendarDays className="size-4" />}
      isLoading={isPending}
      error={error}
      onRetry={() => refetch()}
      isEmpty={rows.length === 0}
      emptyTitle="No upcoming fixtures"
      emptyDescription="Scheduled matches will show up here."
      action={
        rows.length > 0 ? (
          <Badge variant="neutral">{rows.length}</Badge>
        ) : undefined
      }
      skeletonCount={3}
    >
      <ul className="flex flex-col divide-y divide-border">
        {rows.map((row) => (
          <UpcomingMatchItem key={row.match.id} row={row} />
        ))}
      </ul>
    </DashboardSection>
  )
}
